import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {buildReportSourceRequests} from '@/modules/pandillas/pandillasReportSourceRequests';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import type {ReportAcquisitionScope,ReportAcquisitionItem} from './pandillasReportAcquisitionCoordinator';

export interface AcquisitionLease {projectId:string;actorId:string;key:string;runId:string;taskCount:number}
export interface AcquisitionJournal {
  begin(scope:ReportAcquisitionScope,runId:string):Promise<AcquisitionLease>;
  start(lease:AcquisitionLease,index:number,item:ReportAcquisitionItem):Promise<void>;
  record(lease:AcquisitionLease,index:number,item:ReportAcquisitionItem):Promise<void>;
  finish(lease:AcquisitionLease,status:'ACQUIRED'|'PARTIAL'|'UNAVAILABLE'|'STOPPED'):Promise<void>;
}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fail=(code='REPORT_ACQUISITION_JOURNAL_UNAVAILABLE'):never=>{throw Error(code);};
function leaseValid(lease:AcquisitionLease){
  return reportContextId(lease.projectId)&&reportContextId(lease.actorId)&&/^[a-f0-9]{64}$/.test(lease.key)
    &&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(lease.runId)&&Number.isSafeInteger(lease.taskCount)&&lease.taskCount>0&&lease.taskCount<=100;
}
function taskIdentity(item:ReportAcquisitionItem){
  return [item.source,item.territoryReferenceId,item.datasetVersionId,item.geometryFingerprint,[...item.gangIds].sort(),item.criteriaFingerprint];
}
/** Private acquisition metadata, NOT source evidence storage or report governance.
 * Only a server boundary with fresh authorization may begin/read a run. The lease
 * is internal (never a client DTO). STOPPED may be recorded after revocation as a
 * system audit operation; it cannot dispatch, publish or expose acquired content.
 */
export function createPandillasReportAcquisitionJournal(overrides:Partial<{database:typeof getInstitutionalAdminDb;now:()=>string}>={}):AcquisitionJournal{
  const deps={database:getInstitutionalAdminDb,now:()=>new Date().toISOString(),...overrides};
  const timestamp=()=>{const value=deps.now();if(!Number.isFinite(Date.parse(value)))return fail();return value;};
  const path=(lease:AcquisitionLease)=>`projects/${lease.projectId}/pandillasReportAcquisitions/${lease.key}`;
  async function mutate(lease:AcquisitionLease,work:(transaction:any,db:ReturnType<typeof getInstitutionalAdminDb>,ref:any,data:any)=>Promise<void>){
    if(!leaseValid(lease))return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
    const db=deps.database();
    try{await db.runTransaction(async transaction=>{
      const ref=db.doc(path(lease)),saved=await transaction.get(ref),data=saved.data();
      if(!saved.exists||data?.schemaVersion!=='PANDILLAS_ACQUISITION_JOURNAL_V1'||data.projectId!==lease.projectId
        ||data.ownerUserId!==lease.actorId||data.runId!==lease.runId||data.taskCount!==lease.taskCount
        ||data.status!=='RUNNING'||!Number.isSafeInteger(data.completedTasks)||data.completedTasks<0||data.completedTasks>data.taskCount
        ||!Array.isArray(data.taskFingerprints)||data.taskFingerprints.length!==data.taskCount)
        return fail('REPORT_ACQUISITION_JOURNAL_CONFLICT');
      await work(transaction,db,ref,data);
    });}catch(error){if(error instanceof Error&&error.message==='REPORT_ACQUISITION_JOURNAL_CONFLICT')throw error;return fail();}
  }
  async function itemWrite(lease:AcquisitionLease,index:number,item:ReportAcquisitionItem,starting:boolean){
    if(!Number.isSafeInteger(index)||index<0||index>=lease.taskCount)return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
    if(starting&&(typeof item.startedAt!=='string'||!Number.isFinite(Date.parse(item.startedAt)))
      ||!starting&&(!['ACQUIRED','PARTIAL','EMPTY','UNVERIFIED','FAILED','NOT_BOUND'].includes(item.status)
        ||!Number.isFinite(Date.parse(item.finishedAt))))return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
    // An allowlist prevents provider payloads, tokens, names and instructions from
    // entering this metadata journal. Hash identifies serialized output only.
    const identity=taskIdentity(item),fingerprint=hash(identity);
    const evidence=item.evidenceReference;
    if(evidence&&(starting||evidence.schemaVersion!=='PANDILLAS_SOURCE_EVIDENCE_V1'
      ||evidence.objectPath!==`projects/${lease.projectId}/pandillas-report-evidence/${lease.key}/${index}.json`
      ||!/^[1-9][0-9]*$/.test(evidence.generation)||!Number.isSafeInteger(evidence.bytes)||evidence.bytes<1||evidence.bytes>2*1024*1024
      ||!/^[a-f0-9]{64}$/.test(evidence.objectSha256)||item.payload===undefined||hash(item.payload)!==evidence.payloadSha256))return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
    const metadata={source:item.source,territoryReferenceId:item.territoryReferenceId,datasetVersionId:item.datasetVersionId,
      geometryFingerprint:item.geometryFingerprint,gangIds:[...item.gangIds].sort(),criteriaFingerprint:item.criteriaFingerprint,
      startedAt:item.startedAt,finishedAt:starting?null:item.finishedAt,status:starting?'STARTED':item.status,
      payloadSha256:starting||item.payload===undefined?null:hash(item.payload),error:item.error??null,
      evidenceReference:evidence??null};
    await mutate(lease,async(transaction,db,ref,data)=>{
      if(data.taskFingerprints?.[index]!==fingerprint)return fail('REPORT_ACQUISITION_JOURNAL_CONFLICT');
      const itemRef=db.doc(`${path(lease)}/items/${index}`),saved=await transaction.get(itemRef);
      if(starting&&saved.exists||!starting&&(saved.exists?saved.data()?.status!=='STARTED':item.status!=='NOT_BOUND'))
        return fail('REPORT_ACQUISITION_JOURNAL_CONFLICT');
      const now=timestamp();
      if(starting)transaction.create(itemRef,metadata);else transaction.set(itemRef,metadata);
      transaction.update(ref,{updatedAt:now,completedTasks:data.completedTasks+(starting?0:1)});
    });
  }
  return {
    async begin(scope,runId){
      const requests=buildReportSourceRequests(scope.plan);
      const taskFingerprints=scope.territories.flatMap(territory=>requests.map(request=>hash([
        request.source,territory.referenceId,territory.datasetVersionId,territory.geometryFingerprint,
        [...territory.gangIds].sort(),hash(request)])));
      // Resolver enumeration order cannot turn the same scope into a fresh run.
      // Preserve execution order in the stored task array, canonicalize only identity.
      const key=hash([scope.actorId,scope.projectId,scope.draftVersion,scope.snapshotKey,[...scope.selectedGangIds].sort(),[...taskFingerprints].sort()]);
      const lease:AcquisitionLease={projectId:scope.projectId,actorId:scope.actorId,key,runId,taskCount:taskFingerprints.length};
      if(!leaseValid(lease))return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
      const db=deps.database();
      try{await db.runTransaction(async transaction=>{
        const ref=db.doc(path(lease)),saved=await transaction.get(ref);
        // Any prior attempt (running, stopped or completed) blocks an automatic
        // replay. A crash after the external call cannot prove it never ran.
        if(saved.exists)return fail('REPORT_ACQUISITION_ALREADY_RECORDED');
        const now=timestamp();
        transaction.create(ref,{schemaVersion:'PANDILLAS_ACQUISITION_JOURNAL_V1',projectId:scope.projectId,
          ownerUserId:scope.actorId,draftVersion:scope.draftVersion,snapshotKey:scope.snapshotKey,runId,
          selectedGangIds:[...scope.selectedGangIds].sort(),
          status:'RUNNING',taskCount:taskFingerprints.length,taskFingerprints,completedTasks:0,
          createdAt:now,updatedAt:now,finishedAt:null,reviewStatus:'PENDING_REVIEW',
          evidencePayloadPersistence:'NOT_STORED_IN_JOURNAL'});
      });}catch(error){if(error instanceof Error&&error.message==='REPORT_ACQUISITION_ALREADY_RECORDED')throw error;return fail();}
      return lease;
    },
    start:(lease,index,item)=>itemWrite(lease,index,item,true),
    record:(lease,index,item)=>itemWrite(lease,index,item,false),
    async finish(lease,status){
      if(!['ACQUIRED','PARTIAL','UNAVAILABLE','STOPPED'].includes(status))return fail('REPORT_ACQUISITION_JOURNAL_INVALID');
      await mutate(lease,async(transaction,_db,ref,data)=>{
        if(status!=='STOPPED'&&data.completedTasks!==data.taskCount)return fail('REPORT_ACQUISITION_JOURNAL_CONFLICT');
        const now=timestamp();transaction.update(ref,{status,finishedAt:now,updatedAt:now});
      });
    },
  };
}
