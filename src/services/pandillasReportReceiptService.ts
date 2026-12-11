import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,parseReportGangIds} from '@/modules/pandillas/pandillasReportDraftContract';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {parseReportReceiptsView,type ReportReceiptSummary,type ReceiptTaskState} from '@/modules/pandillas/pandillasReportReceiptsContract';
type Code='REPORT_RECEIPTS_INVALID'|'REPORT_RECEIPTS_UNAUTHENTICATED'|'REPORT_RECEIPTS_DENIED'|'REPORT_RECEIPTS_CONFLICT'|'REPORT_RECEIPTS_UNAVAILABLE';
export class ReportReceiptsError extends Error{constructor(readonly code:Code){super(code);}}
/** READ-only receipt metadata. Session owns the selector; never accepts an owner,
 * arbitrary journal path, run lease or provider content from the browser. */
export function createPandillasReportReceiptService(overrides:Partial<{database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess}>={}){
  const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,...overrides};
  const fail=(code:Code='REPORT_RECEIPTS_UNAVAILABLE'):never=>{throw new ReportReceiptsError(code);};
  const active=(data:any)=>{if(!data||data.deleted!==undefined&&data.deleted!==false||data.estado==='ARCHIVADO'||data.status==='ARCHIVADO')fail('REPORT_RECEIPTS_DENIED');};
  async function access(token:unknown,projectId:string,actor?:string){
    const r=await deps.authorize({sessionToken:token,projectId,action:'READ'});
    if(!r.allowed)return fail(['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND'].includes(r.code)?'REPORT_RECEIPTS_UNAUTHENTICATED':r.code==='PROJECT_ACCESS_UNAVAILABLE'?'REPORT_RECEIPTS_UNAVAILABLE':'REPORT_RECEIPTS_DENIED');
    if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)return fail('REPORT_RECEIPTS_DENIED');
    return r.actor.institutionalUserId;
  }
  async function read(token:unknown,projectId:string,version:number,historical=false){
    if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)return fail('REPORT_RECEIPTS_INVALID');
    const actor=await access(token,projectId),db=deps.database();
    try{
      // Bounded equality query: no claim that these are the latest receipts.
      const candidates=await db.collection(`projects/${projectId}/pandillasReportAcquisitions`)
        .where('ownerUserId','==',actor).where('draftVersion','==',version).limit(6).get();
      return await db.runTransaction(async transaction=>{
        active((await transaction.get(db.doc(`projects/${projectId}`))).data());
        const saved=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`));
        if(!saved.exists)return fail('REPORT_RECEIPTS_CONFLICT');
        let draft=readStoredReportDraft(saved.data(),projectId,actor);
        if(historical){
          if(version>=draft.version)return fail('REPORT_RECEIPTS_CONFLICT');
          const revision=await transaction.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}/revisions/${version}`));
          if(!revision.exists)return fail('REPORT_RECEIPTS_CONFLICT');
          draft=readStoredReportDraft(revision.data(),projectId,actor);
        }
        if(draft.version!==version)return fail('REPORT_RECEIPTS_CONFLICT');
        const masters=await Promise.all(draft.selectedGangIds.map(id=>transaction.get(db.doc(`pandillas/${id}`)))),custodies=new Set<string>();
        for(const [index,master] of masters.entries()){
          const data=master.data(),id=draft.selectedGangIds[index];active(data);
          if(data?.id!==undefined&&data.id!==id)return fail('REPORT_RECEIPTS_DENIED');
          const custody=resolveLegacyPandillasCustody({id,projectId:data!.projectId}).custodyProjectId;
          if(!reportContextId(custody))return fail('REPORT_RECEIPTS_DENIED');custodies.add(custody);
        }
        for(const custody of custodies){active((await transaction.get(db.doc(`projects/${custody}`))).data());await access(token,custody,actor);}
        const receipts:ReportReceiptSummary[]=[];
        const criteria=candidates.docs.length?new Map(buildReportSourceRequests(draft.plan).map(request=>[request.source,
          createHash('sha256').update(JSON.stringify(request)).digest('hex')])):new Map();
        for(const candidate of candidates.docs.slice(0,5)){
          if(!/^[a-f0-9]{64}$/.test(candidate.id))return fail();
          const path=`projects/${projectId}/pandillasReportAcquisitions/${candidate.id}`,record=(await transaction.get(db.doc(path))).data();
          if(!record||record.schemaVersion!=='PANDILLAS_ACQUISITION_JOURNAL_V1'||record.projectId!==projectId||record.ownerUserId!==actor
            ||record.draftVersion!==version||JSON.stringify(parseReportGangIds(record.selectedGangIds))!==JSON.stringify(draft.selectedGangIds)
            ||!Number.isSafeInteger(record.taskCount)||record.taskCount<1||record.taskCount>100
            ||!Array.isArray(record.taskFingerprints)||record.taskFingerprints.length!==record.taskCount
            ||record.reviewStatus!=='PENDING_REVIEW'||record.evidencePayloadPersistence!=='NOT_STORED_IN_JOURNAL')return fail();
          const items=await Promise.all(Array.from({length:record.taskCount},(_,index)=>transaction.get(db.doc(`${path}/items/${index}`))));
          const groups=new Map<string,{source:any;status:ReceiptTaskState;count:number}>();let recorded=0;
          for(const [index,item] of items.entries()){
            if(!item.exists)continue;const data=item.data()!;
            const ids=parseReportGangIds(data.gangIds);
            if(!ids.length||ids.some(id=>!draft.selectedGangIds.includes(id))||!criteria.has(data.source)
              ||criteria.get(data.source)!==data.criteriaFingerprint)return fail();
            const fingerprint=createHash('sha256').update(JSON.stringify([data.source,data.territoryReferenceId,data.datasetVersionId,data.geometryFingerprint,ids,data.criteriaFingerprint])).digest('hex');
            if(fingerprint!==record.taskFingerprints[index])return fail();
            recorded++;const key=data.source+':'+data.status,group=groups.get(key);
            if(group)group.count++;else groups.set(key,{source:data.source,status:data.status,count:1});
          }
          receipts.push({runId:record.runId,status:record.status,createdAt:record.createdAt,updatedAt:record.updatedAt,finishedAt:record.finishedAt,
            taskCount:record.taskCount,completedTasks:record.completedTasks,unrecordedTasks:record.taskCount-recorded,sourceStates:[...groups.values()],
            automaticReplayBlocked:true,evidencePersistence:'NOT_STORED_IN_JOURNAL'});
        }
        await access(token,projectId,actor);for(const custody of custodies)await access(token,custody,actor);
        return parseReportReceiptsView({schemaVersion:'PANDILLAS_REPORT_RECEIPTS_V1',projectId,draftVersion:version,receipts,
          hasMore:candidates.docs.length>5,selectionOrder:'BOUNDED_SAMPLE_NOT_LATEST'},projectId,version);
      });
    }catch(error){if(error instanceof ReportReceiptsError)throw error;return fail();}
  }
  return {read:(token:unknown,projectId:string,version:number)=>read(token,projectId,version),
    readHistorical:(token:unknown,projectId:string,version:number)=>read(token,projectId,version,true)};
}
