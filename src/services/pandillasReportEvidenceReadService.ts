import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportEvidenceStore,type ReportEvidenceStore} from './pandillasReportEvidenceStore';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,parseReportGangIds,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {evidenceRunId,parseReportEvidenceView} from '@/modules/pandillas/pandillasReportEvidenceContract';
import {createPandillasReportStreetViewContinuation} from './pandillasReportStreetViewContinuation';
import {buildStreetViewReportContext} from '@/modules/pandillas/pandillasStreetViewReportContext';
import {parseStreetViewProgress} from '@/modules/pandillas/pandillasReportStreetViewClient';
import {projectScinceReportEvidence} from '@/lib/scinceReportArchive';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
type Code='REPORT_EVIDENCE_INVALID'|'REPORT_EVIDENCE_UNAUTHENTICATED'|'REPORT_EVIDENCE_DENIED'|'REPORT_EVIDENCE_CONFLICT'|'REPORT_EVIDENCE_NOT_FOUND'|'REPORT_EVIDENCE_UNAVAILABLE';
export class ReportEvidenceReadError extends Error{constructor(readonly code:Code){super(code);}}
export function createPandillasReportEvidenceReadService(overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;store:ReportEvidenceStore;streetview:ReturnType<typeof createPandillasReportStreetViewContinuation>}>={}){
  const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,store:createPandillasReportEvidenceStore(),streetview:createPandillasReportStreetViewContinuation(),...overrides};
  const fail=(code:Code='REPORT_EVIDENCE_UNAVAILABLE'):never=>{throw new ReportEvidenceReadError(code);};
  const active=(v:any)=>{if(!v||v.deleted!==undefined&&v.deleted!==false||v.estado==='ARCHIVADO'||v.status==='ARCHIVADO')fail('REPORT_EVIDENCE_DENIED');};
  async function access(token:unknown,projectId:string,actor?:string){
    const r=await deps.authorize({sessionToken:token,projectId,action:'READ'});
    if(!r.allowed)return fail(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(r.code)?'REPORT_EVIDENCE_UNAUTHENTICATED':r.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_EVIDENCE_UNAVAILABLE':'REPORT_EVIDENCE_DENIED');
    if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)return fail('REPORT_EVIDENCE_DENIED');return r.actor.institutionalUserId;
  }
  async function read(token:unknown,projectId:string,version:number,runId:string,index:number,streetViewFrom?:number|null,expectedActor?:string,historical=false){
    if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1||!evidenceRunId(runId)||!Number.isSafeInteger(index)||index<0||index>99)return fail('REPORT_EVIDENCE_INVALID');
    try{
      const actor=await access(token,projectId,expectedActor),db=deps.database();
      async function resolve(){
        await access(token,projectId,actor);
        const candidates=await db.collection(`projects/${projectId}/pandillasReportAcquisitions`).where('ownerUserId','==',actor).where('draftVersion','==',version).where('runId','==',runId).limit(2).get();
        if(candidates.docs.length!==1)return fail('REPORT_EVIDENCE_NOT_FOUND');const key=candidates.docs[0].id;
        if(!/^[a-f0-9]{64}$/.test(key))return fail();
        return db.runTransaction(async transaction=>{
          active((await transaction.get(db.doc(`projects/${projectId}`))).data());
          const saved=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`));if(!saved.exists)return fail('REPORT_EVIDENCE_CONFLICT');
          let draft=readStoredReportDraft(saved.data(),projectId,actor);
          if(historical){
            if(version>=draft.version)return fail('REPORT_EVIDENCE_CONFLICT');
            const revision=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}/revisions/${version}`));
            if(!revision.exists)return fail('REPORT_EVIDENCE_CONFLICT');
            draft=readStoredReportDraft(revision.data(),projectId,actor);
          }
          if(draft.version!==version)return fail('REPORT_EVIDENCE_CONFLICT');
          const custodians=new Set<string>(),custodyBindings:string[]=[];
          const masters=await Promise.all(draft.selectedGangIds.map(id=>transaction.get(db.doc(`pandillas/${id}`))));
          for(const [position,id] of draft.selectedGangIds.entries()){const master=masters[position].data();active(master);
            if(master?.id!==undefined&&master.id!==id)return fail('REPORT_EVIDENCE_DENIED');
            const custody=resolveLegacyPandillasCustody({id,projectId:master!.projectId}).custodyProjectId;if(!reportContextId(custody))return fail('REPORT_EVIDENCE_DENIED');
            custodians.add(custody);custodyBindings.push(id+':'+custody);
          }
          const projects=await Promise.all([...custodians].map(custody=>transaction.get(db.doc(`projects/${custody}`))));
          projects.forEach(project=>active(project.data()));await Promise.all([...custodians].map(custody=>access(token,custody,actor)));
          const path=`projects/${projectId}/pandillasReportAcquisitions/${key}`,run=(await transaction.get(db.doc(path))).data(),item=(await transaction.get(db.doc(`${path}/items/${index}`))).data();
          if(!run||run.schemaVersion!=='PANDILLAS_ACQUISITION_JOURNAL_V1'||run.projectId!==projectId||run.ownerUserId!==actor||run.runId!==runId||run.draftVersion!==version
            ||JSON.stringify(parseReportGangIds(run.selectedGangIds))!==JSON.stringify(draft.selectedGangIds)||!Number.isSafeInteger(run.taskCount)||run.taskCount<1||run.taskCount>100||index>=run.taskCount)return fail();
          if(!item)return fail('REPORT_EVIDENCE_NOT_FOUND');
          if(streetViewFrom===undefined?(!item.evidenceReference||!['ACQUIRED','PARTIAL','EMPTY','UNVERIFIED','FAILED'].includes(item.status)):
            (item?.source!=='streetview'||!['STARTED','ACQUIRED','PARTIAL','FAILED','UNVERIFIED'].includes(item.status)))return fail('REPORT_EVIDENCE_NOT_FOUND');
          const request=buildReportSourceRequests(draft.plan).find(r=>r.source===item.source),ids=parseReportGangIds(item.gangIds);
          if(!request||!ids.length||ids.some(id=>!draft.selectedGangIds.includes(id))||hash(request)!==item.criteriaFingerprint
            ||hash([item.source,item.territoryReferenceId,item.datasetVersionId,item.geometryFingerprint,ids,item.criteriaFingerprint])!==run.taskFingerprints?.[index])return fail();
          await access(token,projectId,actor);await Promise.all([...custodians].map(custody=>access(token,custody,actor)));
          return {lease:{projectId,actorId:actor,key,runId,taskCount:run.taskCount},source:item.source,status:item.status,recordedAt:item.finishedAt??item.startedAt,
            fingerprint:hash([reportDraftFieldsKey(draft.plan,draft.selectedGangIds),custodyBindings,run.snapshotKey,item])};
        });
      }
      const context=await resolve();
      const checkpoint=async()=>{const fresh=await resolve();if(fresh.fingerprint!==context.fingerprint)return fail('REPORT_EVIDENCE_CONFLICT');};
      const payload=streetViewFrom===undefined?await deps.store.read(context.lease,index,checkpoint):streetViewFrom===null?
        await deps.streetview.readProgress({lease:context.lease,taskIndex:index},checkpoint):await deps.streetview.readBatch({lease:context.lease,taskIndex:index},streetViewFrom,checkpoint);await checkpoint();
      return parseReportEvidenceView({schemaVersion:'PANDILLAS_REPORT_EVIDENCE_VIEW_V1',projectId,draftVersion:version,runId,taskIndex:index,
        source:context.source,status:context.status==='STARTED'?'UNVERIFIED':context.status,recordedAt:context.recordedAt,reviewStatus:'PENDING_REVIEW',payload:context.source==='scince'?projectScinceReportEvidence(payload):payload},projectId,version,runId,index);
    }catch(error){if(error instanceof ReportEvidenceReadError)throw error;return fail();}
  }
  return {read:(token:unknown,projectId:string,version:number,runId:string,index:number)=>read(token,projectId,version,runId,index),
    readHistorical:(token:unknown,projectId:string,version:number,runId:string,index:number)=>read(token,projectId,version,runId,index,undefined,undefined,true),
    async readForDocument(token:unknown,projectId:string,version:number,runId:string,index:number,expectedActor?:string){
      if(!reportContextId(projectId))return fail('REPORT_EVIDENCE_INVALID');
      const actor=await access(token,projectId,expectedActor),original=await read(token,projectId,version,runId,index,undefined,actor);if(original.source!=='streetview')return original;
      const progressView=await read(token,projectId,version,runId,index,null,actor),progress=parseStreetViewProgress(progressView.payload),batchContexts=[];
      for(const receipt of progress.batches.slice(0,5)){
        const view=await read(token,projectId,version,runId,index,receipt.from,actor),batch=view.payload as any;
        batchContexts.push({from:batch.from,end:batch.end,context:buildStreetViewReportContext({status:'PARTIAL',processed:batch.end-batch.from,
          counts:batch.counts,observations:batch.observations,unobservedSamples:batch.unobservedSamples})});
      }
      const final=await read(token,projectId,version,runId,index,null,actor);if(hash(final)!==hash(progressView))return fail('REPORT_EVIDENCE_CONFLICT');
      return {...original,payload:{source:'STREET_VIEW',status:progress.status==='COMPLETED'&&!progress.counts.failed&&!progress.counts.noImagery&&!progress.counts.outsideArea?'COMPLETED':'PARTIAL',
        plan:{totalSamples:progress.totalSamples},processed:progress.processed,counts:progress.counts,remainingSamples:progress.remainingSamples,
        continuationStatus:progress.status,observationsScope:'BOUNDED_COMMITTED_BATCH_CONTEXTS',durableBatchesRecorded:progress.batchCount,
        batchContexts,omittedBatchContexts:progress.batchCount-batchContexts.length,contextBatchLimit:5,
        reviewStatus:'PENDING_REVIEW',requestedFeatureInterpretation:'NOT_PERFORMED',graffitiReferenceComparison:'NOT_PERFORMED',historicalArchiveSearch:'NOT_PERFORMED'}};
    },
    readStreetView:(token:unknown,projectId:string,version:number,runId:string,index:number,from:number|null)=>{
      if(from!==null&&(!Number.isSafeInteger(from)||from<0||from>=6000))return fail('REPORT_EVIDENCE_INVALID');
      return read(token,projectId,version,runId,index,from);
    }};
}
