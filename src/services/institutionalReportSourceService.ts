import {materializeWorkflowReferences} from './perfiladorWorkflowMinimum';
import {buildReportDocumentaryInventory} from '@/utils/reportDocumentaryInventory';
import {isSharedIncidenceReportSchema,SHARED_INCIDENCE_REPORT_SCHEMA,sharedIncidenceScopeMatches} from '@/utils/sharedIncidenceReportSnapshot';
import {readPersistedAnalysisObjective} from '@/services/institutionalAnalysisObjective';
import {filterCurrentOrderedAnalyses} from '@/services/perfiladorOrderedContext';
import {resolvePerfiladorPandillasReportBindings} from './perfiladorPandillasCrossService';
import "server-only";
import { createHash } from "crypto";
import { authorizeInstitutionalProjectAccess } from "@/services/institutionalProjectAccessService";
import { getInstitutionalAdminDb } from "@/lib/firebaseAdmin";
import { deserializeCanonicalGeographyFromFirestore, getCanonicalGeographyCoordinates, type CanonicalProjectGeography } from "@/utils/canonicalProjectGeography";
import { projectPersistedInstitutionalInputs } from "@/utils/institutionalReportInputProjection";
import { normalizeInstitutionalBaseEvidence } from "@/utils/institutionalBaseEvidenceNormalizer";
import { mergeAdditionalPhotoEvidence } from "@/utils/institutionalProductsUi";
import { projectApprovedTemporalComparisons } from "@/utils/projectApprovedTemporalComparisons";
import {evidenceReviewLocatorId} from '@/utils/institutionalEvidenceReview';
import {readPerfiladorDenueContext} from './perfiladorDenueContextService';
import {decodeScinceAnalysisFromStorage} from '@/utils/scinceSnapshotStorage';
import {perfiladorGeographyFingerprint} from '@/utils/perfiladorSweepCoverage';
import {perfiladorInterestRadius} from '@/utils/perfiladorAnalysisArea';
import {materializePerfiladorContextObservations} from './perfiladorContextObservation';

export interface NativeReviewSourceProjection {tacticalStreetViews:Array<{locatorId:string;record:Record<string,any>}>;streetviewFindings:Array<{locatorId:string;record:Record<string,any>}>}

export interface AuthorizedInstitutionalReportSource {
  projectId: string;
  project: Record<string, any>;
  actor: { uid: string; displayName: string };
  sourceFingerprint: string;
  action: "GENERATE_REPORT";
  /** Server-derived scope; never read from persisted project/client fields. */
  reportScope?:{kind:'SELECTED_EXISTING_FINAL_INPUTS_ONLY';draftVersion:number;contentFingerprint:string;originalSourceFingerprint:string};
  nativeReviewSources?:NativeReviewSourceProjection;
}
type Dependencies = {
  diagnosticStage?: (stage: 'REPORT_SOURCE_AUTHORIZATION'|'REPORT_SOURCE_PROJECT_READ'|'REPORT_SOURCE_PROJECT_AVAILABILITY'|'REPORT_SOURCE_GEOGRAPHY_RECONCILIATION'|'REPORT_SOURCE_INPUT_PROJECTION'|'REPORT_SOURCE_EVIDENCE_NORMALIZATION'|'REPORT_SOURCE_SERIALIZATION'|'REPORT_SOURCE_AUTOMATIC_PRODUCT')=>void;
  authorize: typeof authorizeInstitutionalProjectAccess;
  readCycle?:(id:string,session:unknown)=>Promise<unknown>;
  readAutomaticProduct?:(id:string,session:unknown,project:any)=>Promise<unknown>;
  readProject: (id: string) => Promise<Record<string, any> | null>;
  readNativeReviewSources:(id:string)=>Promise<NativeReviewSourceProjection>;
};
const defaults: Dependencies = {
  authorize: authorizeInstitutionalProjectAccess,
  async readNativeReviewSources(id){
    const ref=getInstitutionalAdminDb().collection('projects').doc(id);
    const [parent,findings]=await Promise.all([ref.get(),ref.collection('streetview_findings').get()]);
    const project=parent.data();if(!parent.exists||!project||project.deleted||project.status==='ARCHIVADO'||project.estado==='ARCHIVADO')throw Error('INSTITUTIONAL_REPORT_SOURCE_UNAVAILABLE');
    const active=(r:any)=>r&&!r.deleted&&!r.lifecycleDeletionPending&&r.estado!=='ARCHIVADO'&&r.status!=='ARCHIVADO';
    if(project.tacticalStreetViews!==undefined&&!Array.isArray(project.tacticalStreetViews))throw Error('INSTITUTIONAL_REPORT_SOURCE_UNAVAILABLE');
    return {tacticalStreetViews:(project.tacticalStreetViews??[]).filter(active).flatMap((record:any)=>{const locatorId=evidenceReviewLocatorId(record);return typeof locatorId==='string'&&locatorId.trim()?[{locatorId,record}]:[];}),
      streetviewFindings:findings.docs.map(doc=>({locatorId:doc.id,record:doc.data()})).filter(row=>active(row.record))};
  },
  async readProject(id) {
    const reference = getInstitutionalAdminDb().collection("projects").doc(id);
    const snapshot = await reference.get();
    if (!snapshot.exists) return null;
    const [photos, documents, geographicEntities, temporal, assistant,analysisObjective,cycleEvidence] = await Promise.all([reference.collection("photos").get(), reference.collection("documents").get(), reference.collection("geographicEntities").get(), reference.collection("geoint_temporal_comparisons").get(), reference.collection('assistantAnalyses').where('reviewed','==',true).get(),readPersistedAnalysisObjective(id),reference.collection('intelligence_cycle_evidence').get()]);
    const sourceProject={...snapshot.data()};delete sourceProject.analysisObjective;delete sourceProject.analysisObjectiveStatus;
    const rawSources=new Map<string,any>([...photos.docs.map(doc=>['photos/'+doc.id,doc.data()] as [string,any]),...documents.docs.map(doc=>['documents/'+doc.id,doc.data()] as [string,any])]);
    const observations=await materializePerfiladorContextObservations(id,sourceProject,getInstitutionalAdminDb(),rawSources);
    const admitted=await materializeWorkflowReferences(id,observations,getInstitutionalAdminDb());
    return { ...admitted, id: snapshot.id,...(analysisObjective?{analysisObjective}:{}), institutionalGeographicEntityIds: geographicEntities.docs.map(doc => doc.id).sort(),
      reviewedAssistantAnalyses: assistant.docs.map(doc=>({...doc.data(),id:doc.id})),
      storedTemporalComparisons: temporal.docs.map(doc => ({ ...doc.data(), id: doc.id })),
      institutionalCycleEvidence:cycleEvidence.docs.map(doc=>({...doc.data(),id:doc.id})),
      album: photos.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter((item: Record<string, unknown>) => item.deleted !== true),
      documents: documents.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter((item: Record<string, unknown>) => item.deleted !== true) };
  },
};
function serialized(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}

/** Client identity, roles and client-side analytical content are not inputs to this boundary. */
export async function resolveAuthorizedInstitutionalReportSource(input: { projectId: unknown; sessionToken: unknown;includeNativeReviewSources?:boolean;prepareAutomaticProduct?:boolean },
  overrides: Partial<Dependencies> = {}): Promise<AuthorizedInstitutionalReportSource> {
  const deps = { ...defaults, ...overrides };
  const stage=(value:Parameters<NonNullable<Dependencies['diagnosticStage']>>[0])=>{try{deps.diagnosticStage?.(value);}catch{/* Diagnostics cannot affect source resolution. */}};
  stage('REPORT_SOURCE_AUTHORIZATION');
  const access = await deps.authorize({ projectId: input.projectId, sessionToken: input.sessionToken, action: "GENERATE_REPORT" });
  if (!access.allowed) throw new Error(`INSTITUTIONAL_REPORT_ACCESS_DENIED:${access.code}`);
  stage('REPORT_SOURCE_PROJECT_READ');
  const stored = await deps.readProject(access.projectId);
  stage('REPORT_SOURCE_PROJECT_AVAILABILITY');
  if (!stored || stored.id !== access.projectId || (stored.deleted !== undefined && stored.deleted !== false) ||
    stored.status === "ARCHIVADO" || stored.estado === "ARCHIVADO") throw new Error("INSTITUTIONAL_REPORT_SOURCE_UNAVAILABLE");
  stage('REPORT_SOURCE_GEOGRAPHY_RECONCILIATION');
  if (Array.isArray(stored.institutionalGeographicEntityIds)) {
    const geography = stored.canonicalGeography?.geometry
      ? deserializeCanonicalGeographyFromFirestore(stored.canonicalGeography)
      : null;
    const coordinates = getCanonicalGeographyCoordinates(geography);
    const photos = Array.isArray(stored.album) ? stored.album : [];
    const entityIds = new Set(stored.institutionalGeographicEntityIds);
    const unresolved = (stored.canonicalGeography?.sourceRefs as CanonicalProjectGeography["sourceRefs"])?.some(reference => {
      if (entityIds.has(reference.id)) return false;
      const point = coordinates[reference.order - 1];
      const origin = photos.find(photo => photo.id === reference.id && photo.isGeometry === true &&
        photo.territorialRef?.nodeId === reference.id && /^[a-f0-9]{64}$/i.test(photo.initialCaptureSha256 ?? ""));
      return !point || !origin || !photos.some(photo => photo.isGeometry === true && !photo.deleted &&
        !photo.lifecycleDeletionPending && !photo.replacedByInitialPhotoId && photo.territorialRef?.nodeId === reference.id &&
        photo.territorialRef.order === reference.order && photo.lat === point.lat && photo.lng === point.lng);
    });
    if (unresolved) throw new Error("INSTITUTIONAL_GEOGRAPHY_RECONFIRMATION_REQUIRED");
  }
  stage('REPORT_SOURCE_INPUT_PROJECTION');
  if(stored.iaAnalysis)stored.iaAnalysis=await decodeScinceAnalysisFromStorage(stored.iaAnalysis);
  if(stored.denueContextRef){const context=await readPerfiladorDenueContext(access.projectId,stored);stored.denuePois=context.pois;stored.denueContextStatus=context.stale?'STALE':'CURRENT';}
  const project = await resolvePerfiladorPandillasReportBindings(projectPersistedInstitutionalInputs(stored).project, input.sessionToken,stored.documentGovernance?.module==='Per'?{sourcePolicy:'RECEIPT_AS_CAPTURED'}:{});
  // Never accept a persisted/client assertion of completeness. Retain active
  // historical captures as documentary records, without promoting their facts.
  delete project.serverDocumentaryInventory;
  if(stored.documentGovernance?.module==='Per')project.serverDocumentaryInventory=buildReportDocumentaryInventory(stored,access.projectId);
  // Consumers receive the full sealed documentary observation, not just its
  // compact readiness reference. No root write or legacy promotion occurs.
  const contextObservations=(stored.approvedFindingRefs??[]).filter((v:any)=>v.schemaVersion==='PERFILADOR_CONTEXT_OBSERVATION_V1'&&v.usedInReport!==false);
  if(contextObservations.length){const ids=new Set(contextObservations.map((v:any)=>v.findingId));project.findings=[...(project.findings??[]).filter((v:any)=>!ids.has(v.findingId??v.id)),...contextObservations];}
  if(stored.documentGovernance){project.documentGovernance=structuredClone(stored.documentGovernance);project.numeroExpediente=stored.documentGovernance.folio;project.classification=stored.documentGovernance.classification;project.clasificacion=stored.documentGovernance.classification;}
  if (project.canonicalGeography) project.canonicalGeography = deserializeCanonicalGeographyFromFirestore(project.canonicalGeography);
  project.reviewedAssistantAnalyses=(stored.reviewedAssistantAnalyses || []).filter((row:any)=>project.canonicalGeography && row.geographyFingerprint===perfiladorGeographyFingerprint(project.canonicalGeography) && row.radiusMeters===perfiladorInterestRadius(project));
  project.reportAnalyticalExclusions=[];
  if(project.reviewedAssistantAnalyses.some((row:any)=>row.orderedFlowBinding||['PERFILADOR_MULTIMODAL_SWEEP','PERFILADOR_CIFA_SWEEP'].includes(row.origin)))project.reviewedAssistantAnalyses=await filterCurrentOrderedAnalyses(access.projectId,project.reviewedAssistantAnalyses,undefined,item=>project.reportAnalyticalExclusions.push(item));
  for(const holder of [project,project.iaAnalysis]){const snapshot=holder?.crimeIncidenceExportContract;if(isSharedIncidenceReportSchema(snapshot?.schemaVersion)&&!sharedIncidenceScopeMatches(snapshot.sharedInstitutionalSources,project.canonicalGeography)){holder.crimeIncidenceContextStatus='STALE_AREA';delete holder.crimeIncidenceExportContract;}}
  stage('REPORT_SOURCE_EVIDENCE_NORMALIZATION');
  const historical = new Set((project.album || []).filter((photo: any) => photo.replacedByInitialPhotoId).flatMap((photo: any) => [photo.id, photo.evidenceId, photo.sourceEvidenceId].filter(Boolean)));
  const album = (project.album || []).filter((photo: any) => !photo.replacedByInitialPhotoId).map((photo: any) => {
    const normalized = normalizeInstitutionalBaseEvidence({ ...photo,
      expedienteId: photo.expedienteId || photo.projectId || access.projectId,
      geographyId: photo.geographyId ?? project.canonicalGeography?.geographyId ?? null,
      geographyType: photo.geographyType ?? project.canonicalGeography?.type ?? null,
      lat: photo.lat ?? photo.gpsLat ?? null, lng: photo.lng ?? photo.gpsLng ?? null,
      legacy: !photo.traceabilityId || !photo.sourceEvidenceId });
    return { ...photo, ...normalized.fields, previewUrl: photo.previewUrl || photo.url || "",
      evidenceClass: normalized.evidenceClass };
  });
  const removed=new Set(Array.isArray(stored.deletedEvidenceIds)?stored.deletedEvidenceIds:[]);
  project.photoEvidence=(project.photoEvidence || []).filter((photo:any)=>![photo.id,photo.evidenceId,photo.sourceEvidenceId].some(id=>removed.has(id)||historical.has(id)));
  project.photoEvidence = mergeAdditionalPhotoEvidence([...project.photoEvidence || [], ...album], project.documents || [], {
    projectId: access.projectId, geographyId: project.canonicalGeography?.geographyId,
    geographyType: project.canonicalGeography?.type });
  project.album = project.photoEvidence;
  projectApprovedTemporalComparisons(project, stored);
  delete project.storedTemporalComparisons;
  project.reportAnalyticalExclusions.sort((a:any,b:any)=>a.stage.localeCompare(b.stage)||a.id.localeCompare(b.id)||a.reason.localeCompare(b.reason));
  // Return only JSON-serializable persisted data; no cache or client state is consulted.
  stage('REPORT_SOURCE_SERIALIZATION');
  const nativeReviewSources=input.includeNativeReviewSources===true?await deps.readNativeReviewSources(access.projectId):undefined;
  if(nativeReviewSources){const fresh=await deps.authorize({projectId:access.projectId,sessionToken:input.sessionToken,action:'GENERATE_REPORT'});if(!fresh.allowed||fresh.projectId!==access.projectId||fresh.actor.institutionalUserId!==access.actor.institutionalUserId)throw Error('INSTITUTIONAL_REPORT_SOURCE_UNAVAILABLE');}
  const hasPandillasCross=Array.isArray(stored.evidence)&&stored.evidence.some((item:any)=>item?.source==='INSTITUTIONAL_PANDILLAS');
  let boundStored=hasPandillasCross?{stored,pandillasCrossReportEvidence:(project.evidence||[]).filter((item:any)=>item?.source==='INSTITUTIONAL_PANDILLAS'),currentPandillasCross:project.perfiladorPandillasCross?.fingerprint??null,...(project.perfiladorPandillasCrossReportState?{pandillasCrossReportSourceState:project.perfiladorPandillasCrossReportState}:{})}:stored;
  if((stored.reviewedAssistantAnalyses??[]).some((row:any)=>row.orderedFlowBinding||['PERFILADOR_MULTIMODAL_SWEEP','PERFILADOR_CIFA_SWEEP'].includes(row.origin)))boundStored={stored:boundStored,orderedAssistantProjection:{version:'ORDERED_ASSISTANT_SOURCE_SCOPE_V3',excluded:project.reportAnalyticalExclusions,eligible:(project.reviewedAssistantAnalyses??[]).filter((row:any)=>row.orderedFlowBinding).map((row:any)=>({id:row.id,inputFingerprint:row.orderedFlowBinding.inputFingerprint,reviewedAt:row.reviewedAt})).sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id)))}};
  delete project.serverCanonicalCycle;
  delete project.serverAutomaticProduct;
  const automaticReader=deps.readAutomaticProduct??(overrides.readProject?undefined:async(id:string,session:unknown,p:any)=>(await import('./perfiladorAutomaticProductService')).prepareAutomaticPerfiladorProduct(id,session,p,{allowGenerate:input.prepareAutomaticProduct===true}));
  if(automaticReader&&project.documentGovernance?.module==='Per'){stage('REPORT_SOURCE_AUTOMATIC_PRODUCT');const product=await automaticReader(access.projectId,input.sessionToken,project);if(product){project.serverAutomaticProduct=product;boundStored={stored:boundStored,serverAutomaticProduct:product};}}
  const sourceFingerprint = `sha256:${createHash("sha256").update(serialized(nativeReviewSources?{stored:boundStored,nativeReviewSources}:boundStored)).digest("hex")}`;
  return { projectId: access.projectId, project: JSON.parse(serialized(project)),
    actor: { uid: `user:${access.actor.institutionalUserId}`, displayName: access.actor.username },
    sourceFingerprint, action: "GENERATE_REPORT",...(nativeReviewSources?{nativeReviewSources:JSON.parse(serialized(nativeReviewSources))}:{}) };
}
