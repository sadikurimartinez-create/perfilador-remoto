import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';

export interface ReportDocumentFileBinding {
 schemaVersion:'PANDILLAS_DOCUMENT_FILE_V1';revision:string;generation:string;sha256:string;bytes:number;
 mimeType:'text/plain'|'application/pdf'|'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}
const formats={'text/plain':'TXT','application/pdf':'PDF','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'DOCX'} as const;
const extensions={TXT:'txt',PDF:'pdf',DOCX:'docx'} as const;
type Dependencies={database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>};
const fail=():never=>{throw Error('REPORT_DOCUMENT_READ_UNAVAILABLE');};
const digest=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
/** Internal byte reader only; no route, enumeration, public URL fallback, upload,
 * metadata migration or credential disclosure. Existing documents without a
 * pinned reportSource binding are unavailable until explicit ingestion. */
export function createPandillasReportDocumentReadService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),...overrides};
 return {async read(token:unknown,projectId:string,version:number,documentId:string,revision:string,expectedActor?:string){
  try{
   if(![projectId,documentId,revision].every(reportContextId)||!Number.isSafeInteger(version)||version<1)fail();
   let actor:string|undefined=expectedActor;
   async function grant(){for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});
    if(!r.allowed)throw Error();if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)fail();actor=r.actor.institutionalUserId;}}
   await grant();
   const draft=await deps.drafts.read(token,projectId);
   if(!draft||draft.projectId!==projectId||draft.version!==version||!draft.plan.selectedSources.includes('documents'))fail();
   const draftKey=reportDraftFieldsKey(draft!.plan,draft!.selectedGangIds),db=deps.database();
   async function binding(){return db.runTransaction(async tx=>{
    const parent=(await tx.get(db.doc(`projects/${projectId}`))).data(),doc=(await tx.get(db.doc(`projects/${projectId}/documents/${documentId}`))).data();
    const active=(v:any)=>v&&!(v.deleted!==undefined&&v.deleted!==false)&&v.estado!=='ARCHIVADO'&&v.status!=='ARCHIVADO';
    if(!active(parent)||!active(doc)||doc!.id!==documentId||doc!.projectId!==projectId||doc!.expedienteId!==undefined&&doc!.expedienteId!==projectId)fail();
    const b=doc!.reportSource as ReportDocumentFileBinding;
    if(!b||Object.keys(b).sort().join(',')!=='bytes,generation,mimeType,revision,schemaVersion,sha256'||b.schemaVersion!=='PANDILLAS_DOCUMENT_FILE_V1'||b.revision!==revision
     ||typeof b.generation!=='string'||!/^[1-9][0-9]{0,29}$/.test(b.generation)||typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256)
     ||!Number.isSafeInteger(b.bytes)||b.bytes<1||b.bytes>5*1024*1024||!Object.hasOwn(formats,b.mimeType)||doc!.type!==b.mimeType)fail();
    const format=formats[b.mimeType],path=`projects/${projectId}/report-documents/${documentId}/${b.sha256}.${extensions[format]}`;
    if(doc!.storagePath!==path)fail();return {binding:{...b},path,format};
   },{readOnly:true});}
   const before=await binding();await grant();
   const object=deps.bucket().file(before.path,{generation:before.binding.generation});
   const [meta]=await object.getMetadata();
   if(String(meta.generation)!==before.binding.generation||String(meta.size)!==String(before.binding.bytes)||meta.contentType!==before.binding.mimeType)fail();
   const [download]=await object.download(),bytes=Buffer.from(download);
   if(bytes.length!==before.binding.bytes||digest(bytes)!==before.binding.sha256)fail();
   async function revalidate(){try{
    await grant();const after=await binding();if(JSON.stringify(before)!==JSON.stringify(after))fail();
    const current=await deps.drafts.read(token,projectId);
    if(!current||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==draftKey)fail();
    const [latest]=await object.getMetadata();if(String(latest.generation)!==before.binding.generation||String(latest.size)!==String(before.binding.bytes)||latest.contentType!==before.binding.mimeType)fail();
    await grant();
   }catch{throw Error('REPORT_DOCUMENT_READ_UNAVAILABLE');}}
   await revalidate();
   // No storage locator, actor or metadata is exposed. Bytes are server-internal.
   return {projectId,draftVersion:version,documentId,revision,sourceSha256:before.binding.sha256,format:before.format,bytes,revalidate};
  }catch{throw Error('REPORT_DOCUMENT_READ_UNAVAILABLE');}
 }};
}
