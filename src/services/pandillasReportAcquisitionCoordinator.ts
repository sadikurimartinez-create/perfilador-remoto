import 'server-only';
import {createHash,randomUUID} from 'crypto';
import {createPandillasReportExecutionResolver} from './pandillasReportExecutionResolver';
import {reportTextSourceAdapters,type ReportSourceAdapter,type ReportAcquiredSource} from './pandillasReportTextSourceAdapters';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {parsePandillasReportPlan,type PandillasReportPlan,type ReportSourceId} from '@/modules/pandillas/pandillasReportPlan';
import {reportContextId,parseReportGangIds,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import type {ReportPreparationView} from '@/modules/pandillas/pandillasReportPreparationContract';
import {createPandillasReportAcquisitionJournal,type AcquisitionJournal,type AcquisitionLease} from './pandillasReportAcquisitionJournal';
import {createPandillasReportEvidenceStore,type ReportEvidenceStore,type ReportEvidenceReference} from './pandillasReportEvidenceStore';
import {reportIncidenceSourceAdapter} from './pandillasReportIncidenceSourceAdapter';
import {createReportDossierSourceAdapter} from './pandillasReportDossierSourceAdapter';
import {createReportDocumentsSourceAdapter} from './pandillasReportDocumentsSourceAdapter';
import {reportInegiSourceAdapters} from './pandillasReportInegiSourceAdapters';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {reportGoogleSourceAdapters} from './pandillasReportGoogleSourceAdapters';
import {calculateTerritorySweepEnvelope,territoryDistanceMeters,type ReportTerritoryGeometry} from '@/modules/pandillas/pandillasTerritoryGeometry';
import {createPandillasSocioeconomicContextService} from './pandillasSocioeconomicContextService';
import {scinceContextWarning,requestedScinceCodes} from '@/modules/pandillas/pandillasSocioeconomicContext';
import {catalog} from '@/lib/scinceCatalogCore.cjs';

/** Private server boundary, never a request DTO. READY requires an implementation
 * which reads the saved draft, active custodians and admitted, versioned geometry.
 * The production resolver admits only the scoped, revocable INEGI trial. */
export interface ReportAcquisitionScope {
  actorId:string;projectId:string;draftVersion:number;snapshotKey:string;
  plan:PandillasReportPlan;selectedGangIds:string[];
  territories:Array<{referenceId:string;datasetVersionId:string;geometryFingerprint:string;colonyName:string;gangIds:string[];
    geometry?:ReportTerritoryGeometry;
    coverage?:{center:{lat:number;lng:number};radiusMeters:number}}>;
}
type Resolution={status:'BLOCKED';preparation:ReportPreparationView}|{status:'READY';scope:ReportAcquisitionScope};
type Dependencies={
  resolve:(token:unknown,projectId:string,version:number)=>Promise<Resolution>;
  /** Must repeat authorization, draft/custody and admitted territory snapshot checks.
   * Throw on any change or inability to verify; a cached boolean is insufficient. */
  revalidate:(token:unknown,scope:ReportAcquisitionScope)=>Promise<void>;
  adapters:Partial<Record<ReportSourceId,ReportSourceAdapter>>;
  journal:AcquisitionJournal;
  evidence:ReportEvidenceStore;
  authorize:typeof authorizeInstitutionalProjectAccess;
  now:()=>string;id:()=>string;
};
export interface ReportAcquisitionItem {
  source:ReportSourceId;territoryReferenceId:string;datasetVersionId:string;geometryFingerprint:string;gangIds:string[];
  criteriaFingerprint:string;startedAt:string|null;finishedAt:string;
  status:ReportAcquiredSource['status']|'NOT_BOUND';payload?:unknown;error?:'REPORT_SOURCE_FAILED';
  evidenceReference?:ReportEvidenceReference;
}
/** Acquisition only: no certification, event counting, probabilities or publication. */
export function createPandillasReportAcquisitionCoordinator(overrides:Partial<Dependencies>={}){
  const resolver=createPandillasReportExecutionResolver();
  const deps:Dependencies={
    resolve:resolver.resolve,
    revalidate:resolver.revalidate,
    adapters:{...reportTextSourceAdapters,...reportInegiSourceAdapters,...reportGoogleSourceAdapters,incidence:reportIncidenceSourceAdapter},authorize:authorizeInstitutionalProjectAccess,
    journal:createPandillasReportAcquisitionJournal(),evidence:createPandillasReportEvidenceStore(),now:()=>new Date().toISOString(),id:randomUUID,...overrides,
  };
  // Fast same-instance guard; the transactional journal also blocks prior attempts
  // across instances/restarts. Prior attempts never trigger an automatic replay.
  const active=new Set<string>();
  return {async acquire(token:unknown,projectId:string,version:number,signal?:AbortSignal){
    if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)throw Error('REPORT_ACQUISITION_INVALID');
    const startedClock=Date.now(),deadline=startedClock+70000;
    let stage='RESOLVE',checkpointCount=0,checkpointMilliseconds=0;
    const checkCancelled=()=>{if(signal?.aborted)throw Error('REPORT_ACQUISITION_CANCELLED');if(Date.now()>=deadline)throw Error('REPORT_ACQUISITION_DEADLINE');};
    checkCancelled();
    const resolution=await deps.resolve(token,projectId,version);checkCancelled();
    if(resolution.status==='BLOCKED')return {status:'BLOCKED' as const,sourceInvocations:0,preparation:resolution.preparation};
    // Validation does not confer authority; READY may only originate in the server boundary.
    const scope=structuredClone(resolution.scope),plan=parsePandillasReportPlan(scope.plan);
    if(plan.areaClassifications){
      const baseline=await createPandillasSocioeconomicContextService().read(token,projectId,version);
      if(!baseline)throw Error('REPORT_CONTEXT_REQUIRED');
      if(plan.selectedSources.includes('scince')){
        const instruction=plan.sourceInstructions.scince??'';
        if(scinceContextWarning(instruction,baseline.coveredIndicators))throw Error('REPORT_SCINCE_CONTEXT_DUPLICATE');
        if(requestedScinceCodes(instruction).some(code=>!catalog.variables.some(v=>v.variableCode===code)))throw Error('REPORT_SCINCE_INDICATOR_INVALID');
      }
    }
    const ids=parseReportGangIds(scope.selectedGangIds);
    if(scope.projectId!==projectId||scope.draftVersion!==version||!reportContextId(scope.actorId)||!ids.length
      ||typeof scope.snapshotKey!=='string'||!/^[a-f0-9]{64}$/.test(scope.snapshotKey)
      ||!Array.isArray(scope.territories)||!scope.territories.length||scope.territories.length>100)throw Error('REPORT_ACQUISITION_SCOPE_INVALID');
    const refs=new Set<string>(),covered=new Set<string>();
    for(const territory of scope.territories){
      if(!reportContextId(territory.referenceId)||refs.has(territory.referenceId)||!reportContextId(territory.datasetVersionId)
        ||!/^[a-f0-9]{64}$/.test(territory.geometryFingerprint)||typeof territory.colonyName!=='string'
        ||!territory.colonyName.trim()||territory.colonyName.length>160||/[\u0000-\u001f\u007f]/.test(territory.colonyName)
        ||!Array.isArray(territory.gangIds)||!territory.gangIds.length||new Set(territory.gangIds).size!==territory.gangIds.length
        ||territory.gangIds.some(id=>!ids.includes(id)))throw Error('REPORT_ACQUISITION_SCOPE_INVALID');
      refs.add(territory.referenceId);territory.gangIds.forEach(id=>covered.add(id));
      if(plan.selectedSources.some(source=>['denue','scince','streetview','places','incidence'].includes(source))){
        const c=territory.coverage;if(!c||!Number.isFinite(c.center?.lat)||!Number.isFinite(c.center?.lng)||Math.abs(c.center.lat)>80||Math.abs(c.center.lng)>180
          ||!Number.isFinite(c.radiusMeters)||c.radiusMeters<1||c.radiusMeters>100000)throw Error('REPORT_ACQUISITION_COVERAGE_REQUIRED');
        // Defense in depth: READY still needs documentary admission in the
        // resolver. A radius alone cannot prove coverage of the selected colony.
        const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
        if(!territory.geometry||createHash('sha256').update(canonical(territory.geometry)).digest('hex')!==territory.geometryFingerprint)throw Error('REPORT_ACQUISITION_GEOMETRY_BINDING_REQUIRED');
        const envelope=calculateTerritorySweepEnvelope(territory.geometry,{interiorReference:c.center});
        if(territoryDistanceMeters(envelope.center,c.center)>0.01||c.radiusMeters<envelope.radiusMeters)throw Error('REPORT_ACQUISITION_FULL_COVERAGE_REQUIRED');
      }
    }
    if(ids.some(id=>!covered.has(id)))throw Error('REPORT_ACQUISITION_SCOPE_INVALID');
    const requests=buildReportSourceRequests(plan);
    const documentsAdapter=plan.selectedSources.includes('documents')&&!deps.adapters.documents?createReportDocumentsSourceAdapter({token,projectId,actorId:scope.actorId,version,fieldsKey:reportDraftFieldsKey(plan,ids)}):undefined;
    if(requests.length*scope.territories.length>100)throw Error('REPORT_ACQUISITION_TASK_LIMIT');
    const key=JSON.stringify([scope.actorId,projectId,version]);
    if(active.has(key))throw Error('REPORT_ACQUISITION_IN_PROGRESS');
    active.add(key);
    let lease:AcquisitionLease|undefined;
    try{
      const runId=deps.id(),startedAt=deps.now(),items:ReportAcquisitionItem[]=[];let sourceInvocations=0;
      const fresh=async()=>{checkCancelled();const before=Date.now();checkpointCount++;
        try{const [,permission]=await Promise.all([deps.revalidate(token,structuredClone(scope)),plan.selectedSources.includes('scince')?
          deps.authorize({sessionToken:token,projectId,action:'ANALYZE_SCINCE'}):Promise.resolve(null)]);
          if(plan.selectedSources.includes('scince')&&(!permission?.allowed||permission.projectId!==projectId||permission.actor.institutionalUserId!==scope.actorId))throw Error('REPORT_ACQUISITION_SCINCE_DENIED');
          checkCancelled();
        }finally{checkpointMilliseconds+=Math.max(0,Date.now()-before);}};
      stage='JOURNAL_BEGIN';
      await fresh();
      lease=await deps.journal.begin(scope,runId);
      for(const territory of scope.territories)for(const request of requests){
        await fresh();
        const item:ReportAcquisitionItem={source:request.source,territoryReferenceId:territory.referenceId,
          datasetVersionId:territory.datasetVersionId,geometryFingerprint:territory.geometryFingerprint,gangIds:[...territory.gangIds],
          criteriaFingerprint:createHash('sha256').update(JSON.stringify(request)).digest('hex'),
          startedAt:null,finishedAt:deps.now(),status:'NOT_BOUND'};
        const adapter=request.binding==='SOURCE_ADAPTER_BINDING_PENDING'?undefined:deps.adapters[request.source]??(request.source==='dossier'?createReportDossierSourceAdapter({token,projectId,actorId:scope.actorId,version,gangIds:ids}):request.source==='documents'?documentsAdapter:undefined);
        if(adapter){
          // The loop checkpoint just verified this scope; no intervening I/O.
          stage='SOURCE_START';
          item.startedAt=deps.now();
          await deps.journal.start(lease,items.length,item);
          await fresh();sourceInvocations++;stage='SOURCE_QUERY';
          try{
            const acquired=await adapter(structuredClone(request),territory.colonyName,fresh,
              {projectId,...(territory.coverage?{coverage:structuredClone(territory.coverage)}:{}),
                ...(request.source==='dossier'?{dossierGangIds:[...territory.gangIds]}:{}),
                ...(request.source==='streetview'?{streetViewJob:{lease:structuredClone(lease),taskIndex:items.length}}:{})});
            if(!acquired||!['ACQUIRED','PARTIAL','EMPTY','UNVERIFIED','FAILED'].includes(acquired.status))throw Error();
            item.status=acquired.status;item.payload=acquired.payload;
          }catch{item.status='FAILED';item.error='REPORT_SOURCE_FAILED';}
          // No late result escapes after revocation, changed scope or cancellation.
          // Existing providers keep their own timeouts; cancellation stops dispatch
          // and discards results, but does not promise abort of an in-flight provider.
          await fresh();
        }
        item.finishedAt=deps.now();
        if(item.payload!==undefined){stage='EVIDENCE';item.evidenceReference=await deps.evidence.put(lease,items.length,item,fresh);await fresh();}
        stage='ITEM_RECORD';
        await deps.journal.record(lease,items.length,item);
        items.push(item);
      }
      stage='FINALIZE';await fresh();
      const acquired=items.filter(item=>['ACQUIRED','PARTIAL','EMPTY'].includes(item.status)).length;
      const status=items.every(item=>item.status==='ACQUIRED'||item.status==='EMPTY')?'ACQUIRED' as const:
        acquired?'PARTIAL' as const:'UNAVAILABLE' as const;
      await deps.journal.finish(lease,status);await fresh();
      return {status,runId,projectId,draftVersion:version,snapshotKey:scope.snapshotKey,
        startedAt,finishedAt:deps.now(),sourceInvocations,items,reviewStatus:'PENDING_REVIEW' as const,
        receiptPersistence:'METADATA_PERSISTED' as const,evidencePersistence:items.some(item=>item.evidenceReference)?'PRIVATE_OBJECTS_PERSISTED' as const:'NO_PAYLOADS_TO_STORE' as const};
    }catch(error){
      const known=['REPORT_ACQUISITION_DEADLINE','REPORT_ACQUISITION_CANCELLED','REPORT_ACQUISITION_SCINCE_DENIED','REPORT_TRIAL_CONTEXT_CONFLICT','REPORT_EXECUTION_CONTEXT_CONFLICT','REPORT_ACQUISITION_ALREADY_RECORDED'];
      console.error({event:'REPORT_ACQUISITION_DIAGNOSTIC',stage,code:error instanceof Error&&known.includes(error.message)?error.message:'UNKNOWN_SANITIZED',
        elapsedMs:Math.max(0,Date.now()-startedClock),checkpointCount,checkpointMilliseconds});
      if(lease)try{await deps.journal.finish(lease,'STOPPED');}catch{/* Existing terminal state or storage outage: never retry acquisition. */}
      throw error;
    }finally{active.delete(key);}
  }};
}
