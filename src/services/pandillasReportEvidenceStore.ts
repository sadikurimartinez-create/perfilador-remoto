import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import type {AcquisitionLease} from './pandillasReportAcquisitionJournal';
import type {ReportAcquisitionItem} from './pandillasReportAcquisitionCoordinator';

export interface ReportEvidenceReference {
  schemaVersion:'PANDILLAS_SOURCE_EVIDENCE_V1';objectPath:string;generation:string;bytes:number;objectSha256:string;payloadSha256:string;
}
export interface ReportEvidenceStore {
  put(lease:AcquisitionLease,index:number,item:ReportAcquisitionItem,checkpoint:()=>Promise<void>):Promise<ReportEvidenceReference>;
  read(lease:AcquisitionLease,index:number,checkpoint:()=>Promise<void>):Promise<unknown>;
}
const MAX_BYTES=2*1024*1024;
const sha=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const fail=(code='REPORT_EVIDENCE_UNAVAILABLE'):never=>{throw Error(code);};
function paths(lease:AcquisitionLease,index:number){
  if(!reportContextId(lease.projectId)||!reportContextId(lease.actorId)||!/^[a-f0-9]{64}$/.test(lease.key)
    ||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(lease.runId)
    ||!Number.isSafeInteger(lease.taskCount)||lease.taskCount<1||lease.taskCount>100||!Number.isSafeInteger(index)||index<0||index>=lease.taskCount)return fail('REPORT_EVIDENCE_INVALID');
  return {run:`projects/${lease.projectId}/pandillasReportAcquisitions/${lease.key}`,
    object:`projects/${lease.projectId}/pandillas-report-evidence/${lease.key}/${index}.json`};
}
/** JSON representation only: reject silent conversion of dates, functions,
 * non-finite values, cycles and accessors. This is not a claim of provider truth. */
export function serializePrivateReportEvidence(value:unknown):Buffer {
  const seen=new WeakSet<object>();let nodes=0;
  const visit=(v:any,depth:number)=>{
    if(++nodes>100000||depth>40)return fail('REPORT_EVIDENCE_INVALID');
    if(v===null||typeof v==='string'||typeof v==='boolean')return;
    if(typeof v==='number'){if(!Number.isFinite(v))return fail('REPORT_EVIDENCE_INVALID');return;}
    if(typeof v!=='object'||seen.has(v)||!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))return fail('REPORT_EVIDENCE_INVALID');
    seen.add(v);
    if(Array.isArray(v))for(let i=0;i<v.length;i++)visit(v[i],depth+1);
    else for(const descriptor of Object.values(Object.getOwnPropertyDescriptors(v))){
      if(descriptor.get||descriptor.set)return fail('REPORT_EVIDENCE_INVALID');visit(descriptor.value,depth+1);
    }
    seen.delete(v);
  };
  visit(value,0);const bytes=Buffer.from(JSON.stringify(value),'utf8');
  if(bytes.length>MAX_BYTES)return fail('REPORT_EVIDENCE_TOO_LARGE');return bytes;
}
const jsonBytes=serializePrivateReportEvidence;
/** Private server storage. Authorization is revalidated through the caller's
 * trusted checkpoint; leases and object paths are never accepted from a browser.
 * No download tokens, public URLs or signed URLs are created. */
export function createPandillasReportEvidenceStore(overrides:Partial<{database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket}>={}):ReportEvidenceStore{
  const deps={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,...overrides};
  async function intent(lease:AcquisitionLease,index:number){
    const path=paths(lease,index),db=deps.database();
    return db.runTransaction(async transaction=>{
      const run=(await transaction.get(db.doc(path.run))).data(),item=(await transaction.get(db.doc(`${path.run}/items/${index}`))).data();
      if(!run||run.schemaVersion!=='PANDILLAS_ACQUISITION_JOURNAL_V1'||run.projectId!==lease.projectId||run.ownerUserId!==lease.actorId||run.runId!==lease.runId||run.taskCount!==lease.taskCount||!item)return fail('REPORT_EVIDENCE_BINDING_INVALID');
      const identity=[item.source,item.territoryReferenceId,item.datasetVersionId,item.geometryFingerprint,[...(item.gangIds??[])].sort(),item.criteriaFingerprint];
      if(run.taskFingerprints?.[index]!==sha(JSON.stringify(identity)))return fail('REPORT_EVIDENCE_BINDING_INVALID');
      return {run,item,path};
    });
  }
  return {
    async put(lease,index,item,checkpoint){
      const path=paths(lease,index);await checkpoint();
      const stored=await intent(lease,index);
      const identity=[item.source,item.territoryReferenceId,item.datasetVersionId,item.geometryFingerprint,[...item.gangIds].sort(),item.criteriaFingerprint];
      if(stored.run.status!=='RUNNING'||stored.item.status!=='STARTED'||stored.run.taskFingerprints[index]!==sha(JSON.stringify(identity)))return fail('REPORT_EVIDENCE_BINDING_INVALID');
      const payloadBytes=jsonBytes(item.payload),payloadSha256=sha(payloadBytes);
      const envelope={schemaVersion:'PANDILLAS_SOURCE_EVIDENCE_V1',projectId:lease.projectId,ownerUserId:lease.actorId,runId:lease.runId,index,
        source:item.source,territoryReferenceId:item.territoryReferenceId,datasetVersionId:item.datasetVersionId,geometryFingerprint:item.geometryFingerprint,
        gangIds:[...item.gangIds].sort(),criteriaFingerprint:item.criteriaFingerprint,status:item.status,finishedAt:item.finishedAt,
        payloadSha256,reviewStatus:'PENDING_REVIEW',payload:item.payload};
      const bytes=jsonBytes(envelope),objectSha256=sha(bytes),file=deps.bucket().file(path.object);
      await checkpoint();
      try{await file.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},
        metadata:{contentType:'application/json',cacheControl:'private, no-store',metadata:{sha256:objectSha256}}});}
      catch(error:any){
        if(error?.code!==412)return fail();
        // A prior object may survive a receipt failure. Never overwrite it or
        // fetch the provider again. Equal bytes can be linked by reconciliation.
        const [prior]=await file.getMetadata();if(Number(prior.size)!==bytes.length)return fail('REPORT_EVIDENCE_IMMUTABLE_CONFLICT');
        const [existing]=await file.download();if(sha(existing)!==objectSha256)return fail('REPORT_EVIDENCE_IMMUTABLE_CONFLICT');
      }
      const [metadata]=await file.getMetadata(),generation=String(metadata.generation??'');
      if(!/^[1-9][0-9]*$/.test(generation)||Number(metadata.size)!==bytes.length||metadata.metadata?.sha256!==objectSha256)return fail();
      await checkpoint();
      return {schemaVersion:'PANDILLAS_SOURCE_EVIDENCE_V1',objectPath:path.object,generation,bytes:bytes.length,objectSha256,payloadSha256};
    },
    async read(lease,index,checkpoint){
      const path=paths(lease,index);await checkpoint();const stored=await intent(lease,index),reference=stored.item.evidenceReference as ReportEvidenceReference;
      if(!reference||reference.schemaVersion!=='PANDILLAS_SOURCE_EVIDENCE_V1'||reference.objectPath!==path.object
        ||!/^[1-9][0-9]*$/.test(reference.generation)||!Number.isSafeInteger(reference.bytes)||reference.bytes<1||reference.bytes>MAX_BYTES
        ||!/^[a-f0-9]{64}$/.test(reference.objectSha256)||reference.payloadSha256!==stored.item.payloadSha256)return fail('REPORT_EVIDENCE_BINDING_INVALID');
      const file=deps.bucket().file(path.object,{generation:reference.generation}),[metadata]=await file.getMetadata();
      if(String(metadata.generation)!==reference.generation||Number(metadata.size)!==reference.bytes)return fail('REPORT_EVIDENCE_INTEGRITY_FAILED');
      const [bytes]=await file.download();if(bytes.length!==reference.bytes||sha(bytes)!==reference.objectSha256)return fail('REPORT_EVIDENCE_INTEGRITY_FAILED');
      let envelope;try{envelope=JSON.parse(bytes.toString('utf8'));}catch{return fail('REPORT_EVIDENCE_INTEGRITY_FAILED');}
      if(envelope.projectId!==lease.projectId||envelope.ownerUserId!==lease.actorId||envelope.runId!==lease.runId||envelope.index!==index
        ||envelope.schemaVersion!=='PANDILLAS_SOURCE_EVIDENCE_V1'||envelope.reviewStatus!=='PENDING_REVIEW'
        ||envelope.status!==stored.item.status||envelope.finishedAt!==stored.item.finishedAt
        ||['source','territoryReferenceId','datasetVersionId','geometryFingerprint','criteriaFingerprint'].some(key=>envelope[key]!==stored.item[key])
        ||JSON.stringify(envelope.gangIds)!==JSON.stringify([...stored.item.gangIds].sort())
        ||sha(jsonBytes(envelope.payload))!==reference.payloadSha256)return fail('REPORT_EVIDENCE_INTEGRITY_FAILED');
      await checkpoint();return envelope.payload;
    },
  };
}
