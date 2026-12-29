import {materializePerfiladorContextObservations} from './perfiladorContextObservation';
import {DOCUMENT_CLASSIFICATION_CONTRACT_SHA256} from '@/utils/documentClassificationContract';
import {cumulativeSourceReview,hasCumulativeHumanReview,completeCumulativePredecessor,isPrecedingMultimodalAnalysis} from '@/utils/perfiladorCumulativeGovernance';
import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {readPersistedAnalysisObjective} from './institutionalAnalysisObjective';
import {readInstitutionalTaskingState} from './institutionalIntelligenceTasking';
import {readPerfiladorDenueContext} from './perfiladorDenueContextService';
import {decodeScinceAnalysisFromStorage} from '@/utils/scinceSnapshotStorage';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {orderedInputRecords,permittedInputStep,denueActivityCategory,caseFindingFlowStep,type OrderedInput} from '@/utils/perfiladorOrderedInputs';
import {isPandillasEvidence} from '@/utils/perfiladorEvidenceScope';
import type {PerfiladorFlowStep} from '@/utils/perfiladorWorkflow';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {perfiladorAnalysisArea,perfiladorInterestRadius,rectorDistance} from '@/utils/perfiladorAnalysisArea';
import {getScinceContextFreshness} from '@/lib/scinceHumanContextActions';
import {PERFILADOR_FLOW_STEPS} from '@/utils/perfiladorWorkflow';
import {getInstitutionalAnalysisPurpose} from '@/utils/hypothesisGovernance';
import {isScinceCompactSnapshotV2,buildScinceReviewView} from '@/utils/scinceCompactSnapshot';
import type {ScinceCompactSnapshotV2,ScinceReviewView} from '@/types/scinceCompactSnapshot';
import {normalizeGeointGovernanceStatus} from '@/types/geointGovernance';
import {cookies} from 'next/headers';
import {readCurrentRssInputs} from './perfiladorRssCapture';
import {readCurrentCifaSourceInputs} from './perfiladorCifaSourceInputs';
import {readNativeWaProductSource} from './perfiladorNativeWaSource';
import {resolveGdeltStudyWindow} from '@/lib/gdeltStudyWindow';
import {cifaRequestedScope} from '@/utils/cifaSearchScope';
import {assertSharedIncidenceReportSnapshot,isSharedIncidenceReportSchema,SHARED_INCIDENCE_REPORT_SCHEMA,sharedIncidenceScopeMatches} from '@/utils/sharedIncidenceReportSnapshot';
import {resolvePerfiladorPandillasReportBindings,perfiladorCrossHash,perfiladorCrossProjectScope} from './perfiladorPandillasCrossService';
export const flowHash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
export interface OrderedFlowContext {cifaScopeFingerprint?:string;cifaRequiresScopeBinding?:boolean;incidenceSourceView?:unknown;denueSourceView?:any[];schema:'ORDERED_FLOW_CONTEXT_V1';projectId:string;stage:PerfiladorFlowStep;purpose:ReturnType<typeof getInstitutionalAnalysisPurpose>;records:OrderedInput[];statuses:{scince:string;denue:string;[stage:string]:string};fingerprint:string;businesses:Array<{id:string;name:string;lat:number;lng:number;activityCode:string}>;spatialPairs:any[];scinceSourceView?:{review:ScinceReviewView;unitReferences:Array<[string,string,string]>;humanReview:ScinceCompactSnapshotV2['ppcReview']}}
export type FlowReadState={projectId:string;source?:Promise<any>;denue?:Promise<Awaited<ReturnType<typeof readPerfiladorDenueContext>>>;scinceFreshness?:Promise<Awaited<ReturnType<typeof getScinceContextFreshness>>>;gangs?:Promise<{status:string;cross:any}>;contexts:Map<PerfiladorFlowStep,Promise<OrderedFlowContext>>;runs:Map<string,Promise<any>>};
const active=(r:any)=>r&&!r.deleted&&!r.lifecycleDeletionPending&&!r.replacedByInitialPhotoId&&!isPandillasEvidence(r);
const analyticalPhoto=(r:any)=>{const sourceReview=cumulativeSourceReview(r),fields=['id','evidenceId','sourceEvidenceId','sourceDocumentId','geographyId','territorialRef','lat','lng','timestamp','createdAt','captureDate','capturedAt','gpsLat','gpsLng','gpsSource','gpsAccuracy','exifLat','exifLng','comentario','contextoUsuario','context','contextualization','tipo','evidenceReview','humanValidationStatus','validationStatus','validatedBy','validatedAt','validationSource','validationComment'];const value:any=Object.fromEntries(fields.filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));if(sourceReview.excludedFromAnalyticalUse)for(const key of ['comentario','contextoUsuario','context','contextualization'])delete value[key];return {...value,sourceReview,...(sourceReview.excludedFromAnalyticalUse?{excludedFromAnalyticalUse:true}:{})};};
/** Caller must authorize READ. No client project snapshot or root objective is accepted. */
export async function readOrderedFlowContext(projectId:string,stage:PerfiladorFlowStep,state?:FlowReadState):Promise<OrderedFlowContext>{
 const scope=state??{projectId,contexts:new Map(),runs:new Map()};if(scope.projectId!==projectId)throw Error('FLOW_CONTEXT_SCOPE_INVALID');
 let pending=scope.contexts.get(stage);if(!pending){pending=collectOrderedFlowContext(projectId,stage,scope);scope.contexts.set(stage,pending);}return pending;
}
async function collectOrderedFlowContext(projectId:string,stage:PerfiladorFlowStep,state:FlowReadState):Promise<OrderedFlowContext>{
 if(!state.source)state.source=(async()=>{const db=getInstitutionalAdminDb(),ref=db.doc('projects/'+projectId),parent=await ref.get(),project=parent.data();if(!project||project.deleted||project.lifecycleDeletionPending||project.estado==='ARCHIVADO'||project.status==='ARCHIVADO')throw Error('FLOW_PROJECT_UNAVAILABLE');const [objective,photos,documents,temporal]=await Promise.all([readPersistedAnalysisObjective(projectId,db),ref.collection('photos').get(),ref.collection('documents').get(),ref.collection('geoint_temporal_comparisons').get()]);const rawSources=new Map<string,any>([...photos.docs.map((d:any)=>['photos/'+d.id,d.data()] as [string,any]),...documents.docs.map((d:any)=>['documents/'+d.id,d.data()] as [string,any])]);const currentProject=await materializePerfiladorContextObservations(projectId,project,db,rawSources);return{db,ref,project:currentProject,objective,photos,documents,temporal,analysis:await decodeScinceAnalysisFromStorage(project.iaAnalysis??{})};})();
 const {db,ref,project,objective,photos,documents,temporal,analysis}=await state.source;
 const beforeQuery=stage==='clock'||stage==='multimodal'||stage==='cifa';
 const records:OrderedInput[]=[],add=(step:PerfiladorFlowStep,path:string,value:unknown,kind:OrderedInput['kind']='PERSISTED_SOURCE')=>{if(permittedInputStep(stage,step)&&(!beforeQuery||step!==stage))records.push(...orderedInputRecords(step,path,value).map(row=>({...row,kind})));};
 const geography=deserializeCanonicalGeographyFromFirestore(project.canonicalGeography as any),area=perfiladorAnalysisArea({...project,canonicalGeography:geography});
 add('geography','canonicalGeography',geography);add('geography','analysisArea',area?{center:area.center,radiusMeters:area.radiusMeters,coverageRadiusMeters:area.coverageRadiusMeters,policy:area.policy,centerMethod:area.centerMethod,radiusRule:area.radiusRule}:null);
 const photoRows:any[]=photos.docs.map((d:any)=>({...d.data(),id:d.id})).filter(active);
 for(const r of photoRows)add(r.territorialRef?'geography':'capture','photos/'+r.id,analyticalPhoto(r));
 for(const d of documents.docs){const r:any={...d.data(),id:d.id};if(!active(r))continue;const projected=analyticalPhoto(r);add('capture','documents/'+d.id,{...projected,name:r.name,type:r.type,referenceLocation:r.referenceLocation,...(!projected.excludedFromAnalyticalUse?{analysis:r.analysis,multimodalEvidence:r.multimodalEvidence,extractedText:r.extractedText,transcription:r.transcription}:{})});}
 for(const d of temporal.docs){const r:any=d.data();if(r.deleted||r.lifecycleDeletionPending||r.expedienteId&&r.expedienteId!==projectId)continue;const status=normalizeGeointGovernanceStatus(r.analystValidation?.status),usable=status==='PENDING_REVIEW'||status==='APPROVED_EVIDENCE';
  add('clock','temporal/'+d.id,{id:d.id,analystValidation:r.analystValidation,evidenceA:r.evidenceA,evidenceB:r.evidenceB,spatialValidation:r.spatialValidation,temporalValidation:r.temporalValidation,analysisSnapshot:usable?r.analysisSnapshot:undefined,excludedFromAnalyticalUse:!usable});}
 for(const r of photoRows)add('album','context/'+r.id,analyticalPhoto(r));
 for(const field of ['approvedFindingRefs','findings','approvedFindings','inferences','analysisOutputs','aiAnalyticalOutputs','evidence','evidences'])for(const [origin,container]of [['root',project],['iaAnalysis',analysis]] as const){const rows=container?.[field];if(!Array.isArray(rows))continue;for(let i=0;i<rows.length;i++){const r=rows[i];if(!r||r.deleted||r.lifecycleDeletionPending||isPandillasEvidence(r)||r.source==='INSTITUTIONAL_PANDILLAS'||r.projectId&&r.projectId!==projectId||r.expedienteId&&r.expedienteId!==projectId)continue;const sourceReview=cumulativeSourceReview(r),path=origin+'/'+field+'/'+(r.id||r.evidenceId||i),kind=['inferences','analysisOutputs','aiAnalyticalOutputs'].includes(field)?'MODEL_PROPOSAL':'PERSISTED_SOURCE';add(caseFindingFlowStep(r),path,sourceReview.excludedFromAnalyticalUse?{id:r.id??r.evidenceId??String(i),sourceReview,excludedFromAnalyticalUse:true}:{...r,sourceReview},kind);}}
 add('scince','scinceSnapshot',analysis.scinceCanonicalSnapshot);add('scince','scinceIncorporation',analysis.scinceCanonicalIncorporation);
 if(isScinceCompactSnapshotV2(analysis.scinceCanonicalSnapshot))add('scince','scinceNamedReview',buildScinceReviewView(analysis.scinceCanonicalSnapshot));
 const denue=permittedInputStep(stage,'denue')?await(state.denue??=readPerfiladorDenueContext(projectId,project)):{pois:[],contextRef:null,stale:false};
 const businesses=denue.stale?[]:denue.pois;
 for(const r of businesses){const value={id:r.sourceEvidenceId,name:r.name,activityCode:r.activityCode,address:r.address,lat:r.lat,lng:r.lng,sourceReference:r.sourceReference,observedAt:r.observedAt,acquiredAt:r.acquiredAt,isCriminalEvidence:false};
  if(stage==='denue'){const content=JSON.stringify(value);if(content.length>12000)throw Error('FLOW_DENUE_RECORD_CAPACITY');records.push({id:'denue:business:'+r.sourceEvidenceId,step:'denue',path:'denue/'+r.sourceEvidenceId,content,kind:'PERSISTED_SOURCE',businessId:r.sourceEvidenceId});}
  else add('denue','denue/'+r.sourceEvidenceId,value);
 }
 for(const s of (Array.isArray(project.sweeps)?project.sweeps:[])){if(!s||s.deleted)continue;const engine=String(s.engine??'').toLowerCase();if(engine.includes('multimodal'))add('multimodal','sweeps/'+s.id,s);}
 let multimodalStatus='NOT_EXECUTED';
 if(stage!=='multimodal'&&permittedInputStep(stage,'multimodal')){const basis=await readOrderedFlowContext(projectId,'multimodal',state),stored=await ref.collection('assistantAnalyses').get();for(const d of stored.docs){const r=d.data();if(!isPrecedingMultimodalAnalysis(r,projectId,basis.fingerprint))continue;multimodalStatus=hasCumulativeHumanReview(r)?'PERSISTED_REVIEWED':multimodalStatus==='PERSISTED_REVIEWED'?multimodalStatus:'PERSISTED_PROPOSALS';add('multimodal','assistantAnalyses/'+d.id,{generatedAt:r.generatedAt,model:r.model,provider:r.provider,reviewStatus:hasCumulativeHumanReview(r)?'HUMAN_REVIEWED':'PENDING_HUMAN_REVIEW',reviewedBy:r.reviewedBy,reviewedAt:r.reviewedAt,results:r.results,sourceReferences:r.sourceReferences,imageBindings:r.imageBindings});}}
 let incidenceStatus='NOT_EXECUTED';const incidence=project.crimeIncidenceExportContract??analysis.crimeIncidenceExportContract;
 if(permittedInputStep(stage,'incidence')&&incidence){incidenceStatus='LEGACY_REFERENCE';if(isSharedIncidenceReportSchema(incidence?.schemaVersion)){try{assertSharedIncidenceReportSnapshot(incidence,geography);incidenceStatus=incidence.sharedInstitutionalSources.projectId===projectId&&sharedIncidenceScopeMatches(incidence.sharedInstitutionalSources,geography)?'PERSISTED':'STALE';}catch{incidenceStatus='STALE';}}add('incidence','crimeIncidenceExportContract',incidenceStatus==='STALE'?{sourceStatus:'STALE',excludedFromAnalyticalUse:true}:incidence);}
 let gangsStatus='NOT_EXECUTED';
 if(permittedInputStep(stage,'gangs')&&project.perfiladorPandillasCross){
  const readGang=async()=>{try{
   const cross=project.perfiladorPandillasCross,hash=cross.fingerprint;
   if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||!(project.evidence??[]).some((e:any)=>e?.source==='INSTITUTIONAL_PANDILLAS'&&e.evidenceId==='pandillas-cross-'+hash))return{status:'UNVERIFIED',cross:null};
   const receipt=(await db.doc('projects/'+projectId+'/perfiladorPandillasCrosses/'+hash).get()).data();
   if(receipt?.schema!=='PERFILADOR_PANDILLAS_RECEIPT_V1'||receipt.cross?.projectId!==projectId||perfiladorCrossHash(receipt.cross)!==perfiladorCrossHash(cross)||receipt.scopeHash!==perfiladorCrossHash(perfiladorCrossProjectScope({...project,id:projectId})))return{status:'STALE',cross:null};
   const resolved=await resolvePerfiladorPandillasReportBindings({...project,id:projectId},(await cookies()).get('ceipol_session')?.value,stage==='report'?{sourcePolicy:'RECEIPT_AS_CAPTURED'}:{});
   return resolved.perfiladorPandillasCross?{status:resolved.perfiladorPandillasCrossReportState?.status==='AS_CAPTURED'?'PERSISTED_CAPTURE_SNAPSHOT':'PERSISTED',cross:receipt.cross,reportState:resolved.perfiladorPandillasCrossReportState}:{status:'STALE',cross:null};
  }catch{return{status:'UNAVAILABLE',cross:null};}};
  // A final report's dated snapshot must not change the acquisition basis of
  // CIFA or other preceding modules sharing this request-local read cache.
  const bound=await(stage==='report'?readGang():(state.gangs??=readGang()));gangsStatus=bound.status;
  add('gangs','perfiladorPandillasCross',bound.cross??{sourceStatus:gangsStatus,excludedFromAnalyticalUse:true});
  if('reportState' in bound&&bound.reportState)add('gangs','metadata/pandillasCapturedSourceState',bound.reportState);
 }
 add('cifa','osintFindings',project.osintFindings);
 // Spatial co-occurrence only, using official activity codes. No causal or legal claim.
 const schools=businesses.filter((p:any)=>denueActivityCategory(p.activityCode)==='SCHOOL'),bars=businesses.filter((p:any)=>denueActivityCategory(p.activityCode)==='BAR'),spatialPairs:any[]=[];
 for(const bar of bars)for(const school of schools)spatialPairs.push({barId:bar.sourceEvidenceId,barName:bar.name,schoolId:school.sourceEvidenceId,schoolName:school.name,distanceMeters:Math.round(rectorDistance(bar,school)),relation:'CO_OCCURRENCE_IN_RECTOR_CIRCLE',isCriminalEvidence:false});
 add('denue','catalogSpatialCooccurrence',spatialPairs);
  const tasking = await readInstitutionalTaskingState(projectId, db);
  let waNativeStatus:string|undefined;
  if(stage==='report'){
   try{let token:string|undefined;try{token=(await cookies()).get('ceipol_session')?.value;}catch{}const native=await readNativeWaProductSource(projectId,token,db);records.push(...native.records);if(native.status!=='NOT_EXECUTED')waNativeStatus=native.status;}
   catch{waNativeStatus='UNAVAILABLE';add('cifa','nativeWaSourceStatus',{sourceStatus:'UNAVAILABLE',excludedFromAnalyticalUse:true});}
  }
  let rssStatus:string|undefined,cifaCaptureStatus:string|undefined;
  if(stage!=='cifa'&&permittedInputStep(stage,'cifa')){
    const rss=await readCurrentRssInputs(projectId,project,resolveGdeltStudyWindow(tasking),db);
    records.push(...rss.records);if(rss.status!=='NOT_EXECUTED')rssStatus=stage==='report'&&rss.status==='PENDING_HUMAN_EVALUATION'?'SAVED_DOCUMENTARY_SOURCES':rss.status;
    const basis=await readOrderedFlowContext(projectId,'cifa',state),native=await readCurrentCifaSourceInputs(ref,projectId,basis.fingerprint,flowHash(cifaRequestedScope(project)));records.push(...native.records);if(native.status!=='NOT_EXECUTED')cifaCaptureStatus=native.status;
    if(rss.exclusions.length)add('cifa','rssCaptureExclusions',{sourceStatus:'STALE',excludedFromAnalyticalUse:true,exclusions:rss.exclusions});
  }
  // No legacy rewrite. Formal tasking participates in freshness, including when stale.
  if(tasking.current)add('objective','intelligenceTasking',{schema:tasking.current.schema,taskingId:tasking.current.tasking_id,version:tasking.current.version,status:tasking.status,...(tasking.status==='CURRENT'?{question:tasking.current.payload.question,decision:tasking.current.payload.decision_to_support,period:tasking.current.payload.observation_period,criticalWindow:tasking.current.payload.critical_window,audience:tasking.current.payload.audience_destination}:{excludedFromAnalyticalUse:true})});
  const purpose=getInstitutionalAnalysisPurpose({...project,id:projectId,analysisObjective:objective,analysisObjectiveStatus:'LOADED'});
 const statuses:OrderedFlowContext['statuses']={scince:permittedInputStep(stage,'scince')?(analysis.scinceCanonicalSnapshot?'PERSISTED':'NOT_EXECUTED'):'NOT_IN_PRECEDING_FLOW',denue:permittedInputStep(stage,'denue')?(denue.stale?'STALE':denue.contextRef?'PERSISTED':'NOT_EXECUTED'):'NOT_IN_PRECEDING_FLOW'};
 if(rssStatus)statuses.rss=rssStatus;
  if(waNativeStatus)statuses.wa5=waNativeStatus;
  if(cifaCaptureStatus)statuses.cifa=cifaCaptureStatus;
 if(permittedInputStep(stage,'incidence'))statuses.incidence=incidenceStatus;if(permittedInputStep(stage,'gangs'))statuses.gangs=gangsStatus;
 if(stage!=='multimodal'&&permittedInputStep(stage,'multimodal'))statuses.multimodal=multimodalStatus;
 if(permittedInputStep(stage,'scince')&&analysis.scinceCanonicalSnapshot){const fresh=await(state.scinceFreshness??=getScinceContextFreshness(projectId,analysis.scinceCanonicalSnapshot));statuses.scince=fresh.success?fresh.freshness.territorialFreshness:'UNAVAILABLE';}
 // A previous census scope remains in the audit history, never as current inputs.
 if(permittedInputStep(stage,'scince')&&analysis.scinceCanonicalSnapshot&&statuses.scince!=='CURRENT'){
  for(let index=records.length-1;index>=0;index--)if(records[index].step==='scince'&&['scinceSnapshot','scinceIncorporation','scinceNamedReview'].some(path=>records[index].path===path||records[index].path.startsWith(path+'/')))records.splice(index,1);
  const fresh=await state.scinceFreshness!;
  add('scince','scopeFreshness',{sourceStatus:statuses.scince,excludedFromAnalyticalUse:true,
   reason:fresh.success?fresh.freshness.reason:fresh.code==='ACCESS_DENIED'?'SCINCE_ACCESS_DENIED':'SCINCE_FRESHNESS_UNAVAILABLE',analysisAreaPolicy:area?.policy??null});
 }
 // The context for a later step includes the actual preceding model result only
 // when its complete source basis still matches. It stays an unapproved proposal.
 for(const prior of (['scince','denue','multimodal','incidence','gangs'] as const).filter(prior=>prior!==stage&&permittedInputStep(stage,prior))){
  const previous=await readOrderedFlowContext(projectId,prior,state),key=prior+'-'+previous.fingerprint;if(!state.runs.has(key))state.runs.set(key,ref.collection('perfilador_flow_runs').doc(key).get().then((d:any)=>d.data()));const run=await state.runs.get(key);
  if(completeCumulativePredecessor(run,projectId,prior,previous.fingerprint,previous.records,flowHash(previous.records.map(r=>r.id)))){const reviewed=hasCumulativeHumanReview(run);statuses[prior+'Analysis']=reviewed?'HUMAN_REVIEWED':'PENDING_HUMAN_REVIEW';const rows=orderedInputRecords(prior,'orderedAnalysis/'+previous.fingerprint,{summary:run.summary,limitations:run.limitations,model:run.model,reviewStatus:reviewed?'HUMAN_REVIEWED':'PENDING_HUMAN_REVIEW',reviewedBy:reviewed?run.reviewedBy:null,reviewedAt:reviewed?run.reviewedAt:null,inputFingerprint:previous.fingerprint,processedRecords:run.processedRecords,totalRecords:run.totalRecords});records.push(...rows.map(r=>({...r,kind:'MODEL_PROPOSAL' as const})));}else{statuses[prior+'Analysis']=run?'INCOMPLETE_OR_UNVERIFIED':'NOT_EXECUTED';}
 }
 records.sort((a,b)=>PERFILADOR_FLOW_STEPS.findIndex(s=>s.id===a.step)-PERFILADOR_FLOW_STEPS.findIndex(s=>s.id===b.step)||Number(Boolean(a.businessId))-Number(Boolean(b.businessId))||a.id.localeCompare(b.id));
  const fingerprint=flowHash({schema:'ORDERED_FLOW_CONTEXT_V1',projectId,stage,purpose,records,statuses,...(tasking.current?{taskingBinding:{version:tasking.current.version,hash:tasking.current.content_sha256,status:tasking.status}}:{})});
 const s=analysis.scinceCanonicalSnapshot,scinceSourceView=statuses.scince==='CURRENT'&&isScinceCompactSnapshotV2(s)?{review:buildScinceReviewView(s),unitReferences:s.territorialUnits.map(u=>[u.geographicLevel,u.geographicCode,u.coverageRelation] as [string,string,string]),humanReview:s.ppcReview}:undefined;
 return {...(stage==='cifa'?{cifaScopeFingerprint:flowHash(cifaRequestedScope(project)),cifaRequiresScopeBinding:project.osintSearchWindow!=null}:{}),...(incidenceStatus==='PERSISTED'?{incidenceSourceView:incidence}:{}),schema:'ORDERED_FLOW_CONTEXT_V1' as const,projectId,stage,purpose,records,statuses,fingerprint,denueSourceView:businesses,businesses:businesses.map((p:any)=>({id:p.sourceEvidenceId,name:p.name,lat:p.lat,lng:p.lng,activityCode:p.activityCode})),spatialPairs,...(scinceSourceView?{scinceSourceView}:{})};
}
/** Optional derived proposals expire independently of the underlying source facts. */
export type OrderedAnalysisExclusion={id:string;stage:string;reason:'SUPERSEDED'|'BINDING_INVALID'|'BASIS_UNAVAILABLE'|'INPUTS_CHANGED'|'SCOPE_CHANGED'|'CAPTURE_CHANGED'};
export async function filterCurrentOrderedAnalyses(projectId:string,rows:any[],readContext=readOrderedFlowContext,onExcluded?:(item:OrderedAnalysisExclusion)=>void){
 const allowed=['scince','denue','multimodal','incidence','gangs','cifa','report'],stages=[...new Set(rows.filter(r=>r.orderedFlowBinding).map(r=>r.orderedFlowBinding.stage))].filter(s=>allowed.includes(s)) as PerfiladorFlowStep[],current=new Map<string,string>(),currentCifaScope={fingerprint:'',requiresBinding:false} ,scope:FlowReadState={projectId,contexts:new Map(),runs:new Map()};
 await Promise.all(stages.map(async stage=>{try{const context=await readContext(projectId,stage,readContext===readOrderedFlowContext?scope:undefined);current.set(stage,context.fingerprint);if(stage==='cifa'){currentCifaScope.fingerprint=context.cifaScopeFingerprint??'';currentCifaScope.requiresBinding=Boolean(context.cifaRequiresScopeBinding);}}catch{/* Optional analysis is unavailable; ordinary report sources remain usable. */}}));
 const exclude=(r:any,reason:OrderedAnalysisExclusion['reason'])=>{try{onExcluded?.({id:String(r.id??'UNAVAILABLE'),stage:String(r.orderedFlowBinding?.stage??'capture'),reason});}catch{/* Diagnostics never change source admission. */}return false;};
 const candidates=rows.filter(r=>{
  if(!r.orderedFlowBinding)return ['PERFILADOR_MULTIMODAL_SWEEP','PERFILADOR_CIFA_SWEEP'].includes(r.origin)?exclude(r,'BINDING_INVALID'):true;
  if(r.supersededBy)return exclude(r,'SUPERSEDED');
  const binding=r.orderedFlowBinding;
  if(r.projectId!==projectId||binding.schema!=='ORDERED_FLOW_CONTEXT_V1'||!allowed.includes(binding.stage))return exclude(r,'BINDING_INVALID');
  if(binding.stage==='report'&&r.origin==='PERFILADOR_MULTIMODAL_SWEEP'&&r.documentContractSha256!==DOCUMENT_CLASSIFICATION_CONTRACT_SHA256)return exclude(r,'BINDING_INVALID');
  if(!current.has(binding.stage))return exclude(r,'BASIS_UNAVAILABLE');
  if(current.get(binding.stage)!==binding.inputFingerprint)return exclude(r,'INPUTS_CHANGED');
  if(r.origin==='PERFILADOR_CIFA_SWEEP'&&(r.cifaScopeFingerprint||currentCifaScope.requiresBinding)&&r.cifaScopeFingerprint!==currentCifaScope.fingerprint)return exclude(r,'SCOPE_CHANGED');
  return true;
 });
 const checked=await Promise.all(candidates.map(async row=>{if(row.contextBasis){try{if(row.contextBasis.schema!=='PERFILADOR_TASK_CONTEXT_V1'||row.contextBasis.stage!=='capture'||(await readContext(projectId,'capture',readContext===readOrderedFlowContext?scope:undefined)).fingerprint!==row.contextBasis.inputFingerprint){exclude(row,'INPUTS_CHANGED');return null;}}catch{exclude(row,'BASIS_UNAVAILABLE');return null;}}if(!row.orderedFlowBinding||!Array.isArray(row.imageBindings))return row;try{const {assertStoredSweepImagesCurrent}=await import('./perfiladorStoredSweepImage');await assertStoredSweepImagesCurrent(projectId,row.imageBindings);return row;}catch{exclude(row,'CAPTURE_CHANGED');return null;}}));return checked.filter(Boolean);
}
