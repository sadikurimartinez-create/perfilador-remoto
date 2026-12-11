import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService,readStoredReportDraft} from './pandillasReportDraftService';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';
import {extractPandillasReportDocument} from './pandillasReportDocumentExtraction';
const types={'text/plain':{format:'TXT',ext:'txt'},'application/pdf':{format:'PDF',ext:'pdf'},'application/vnd.openxmlformats-officedocument.wordprocessingml.document':{format:'DOCX',ext:'docx'}} as const;
type Dependencies={database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;authorize:typeof authorizeInstitutionalProjectAccess;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;extract:typeof extractPandillasReportDocument;now:()=>string};
export interface ReportDocumentUpload {projectId:string;expectedVersion:number;operationId:string;name:string;mimeType:keyof typeof types;bytes:Uint8Array}
const hash=(v:string|Uint8Array)=>createHash('sha256').update(v).digest('hex');
const active=(v:any)=>v&&!(v.deleted!==undefined&&v.deleted!==false)&&v.estado!=='ARCHIVADO'&&v.status!=='ARCHIVADO';
const fail=():never=>{throw Error('REPORT_DOCUMENT_INGESTION_UNAVAILABLE');};
/** Internal import, not activated by an HTTP route. No public URLs/tokens, no
 * overwrite/deletion or automatic retry. Failed indexing can leave a private
 * object; an identical operation can reconcile it without replacing evidence. */
export function createPandillasReportDocumentIngestionService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),extract:extractPandillasReportDocument,now:()=>new Date().toISOString(),...overrides};
 return {async ingest(token:unknown,input:ReportDocumentUpload){try{
  if(!input||!reportContextId(input.projectId)||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1||typeof input.operationId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input.operationId)
   ||typeof input.name!=='string'||!input.name.trim()||input.name.length>180||/[\\/\u0000-\u001f\u007f]/.test(input.name)||!Object.hasOwn(types,input.mimeType)
   ||!(input.bytes instanceof Uint8Array)||!input.bytes.length||input.bytes.length>5*1024*1024)fail();
  const {projectId,expectedVersion,operationId,name,mimeType}=input,bytes=Buffer.from(input.bytes),source=types[mimeType],sha256=hash(bytes);
  if(!name.toLowerCase().endsWith('.'+source.ext))fail();let actor:string|undefined;
  async function grant(){for(const action of ['READ','WRITE'] as const){const r=await deps.authorize({sessionToken:token,projectId,action});if(!r.allowed)throw Error();
   if(r.projectId!==projectId||!reportContextId(r.actor.institutionalUserId)||actor!==undefined&&actor!==r.actor.institutionalUserId)fail();actor=r.actor.institutionalUserId;}}
  await grant();const draft=await deps.drafts.read(token,projectId);if(!draft||draft.projectId!==projectId||draft.version!==expectedVersion||!draft.plan.selectedSources.includes('documents'))fail();
  const key=reportDraftFieldsKey(draft!.plan,draft!.selectedGangIds),documentId=hash(JSON.stringify([actor,projectId,operationId])),revision='v1';
  const identity=hash(JSON.stringify([actor,projectId,expectedVersion,operationId,name,mimeType,sha256,bytes.length]));
  const db=deps.database(),docRef=db.doc(`projects/${projectId}/documents/${documentId}`),receiptRef=db.doc(`projects/${projectId}/pandillasReportDocumentImports/${documentId}`);
  async function checkpoint(){await grant();const current=await deps.drafts.read(token,projectId);if(!current||current.version!==expectedVersion||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)fail();await grant();}
  const extraction=await deps.extract({bytes,format:source.format},checkpoint);
  if(extraction.sourceSha256!==sha256||!['TEXT_EXTRACTED','NO_TEXT','PARTIAL_TEXT_REVIEW_REQUIRED'].includes(extraction.status))fail();
  // Check operation identity before storing any new bytes on a known retry.
  const prior=(await receiptRef.get()).data();if(prior&&prior.identity!==identity)fail();
  const path=`projects/${projectId}/report-documents/${documentId}/${sha256}.${source.ext}`,object=deps.bucket().file(path);await checkpoint();
  try{await object.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:mimeType,cacheControl:'private, no-store',metadata:{sha256}}});}
  catch(error){if(!error||typeof error!=='object'||!('code'in error)||Number(error.code)!==412)throw error;}
  const [metadata]=await object.getMetadata(),generation=String(metadata.generation);
  if(!/^[1-9][0-9]{0,29}$/.test(generation)||String(metadata.size)!==String(bytes.length)||metadata.contentType!==mimeType)fail();
  const [stored]=await deps.bucket().file(path,{generation}).download();if(stored.length!==bytes.length||hash(stored)!==sha256)fail();
  const binding={schemaVersion:'PANDILLAS_DOCUMENT_FILE_V1',revision,generation,sha256,bytes:bytes.length,mimeType};
  await checkpoint();
  const result=await db.runTransaction(async tx=>{
   const project=(await tx.get(db.doc(`projects/${projectId}`))).data(),saved=(await tx.get(db.doc(`projects/${projectId}/pandillasReportDrafts/${actor}`))).data();
   const existing=await tx.get(docRef),receipt=await tx.get(receiptRef);if(!active(project))fail();
   const current=readStoredReportDraft(saved,projectId,actor!);if(current.version!==expectedVersion||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)fail();await grant();
   if(existing.exists||receipt.exists){const d=existing.data(),r=receipt.data();
    if(!existing.exists||!receipt.exists||!active(d)||d!.id!==documentId||d!.projectId!==projectId||d!.storagePath!==path||d!.name!==name||d!.type!==mimeType||JSON.stringify(d!.reportSource)!==JSON.stringify(binding)||r!.identity!==identity)fail();
    return 'RECONCILED' as const;
   }
   const createdAt=deps.now();if(!Number.isFinite(Date.parse(createdAt)))fail();
   tx.create(docRef,{id:documentId,projectId,expedienteId:projectId,name,type:mimeType,url:'',context:'Documento privado para informe, pendiente de revisión.',createdAt:Date.parse(createdAt),storagePath:path,reportSource:binding});
   tx.create(receiptRef,{schemaVersion:'PANDILLAS_DOCUMENT_IMPORT_V1',projectId,documentId,ownerUserId:actor,draftVersion:expectedVersion,operationId,identity,createdAt,extractionStatus:extraction.status,reviewStatus:'PENDING_REVIEW'});
   return 'CREATED' as const;
  });
  await checkpoint();return {status:'DOCUMENT_STORED_PENDING_REVIEW' as const,outcome:result,projectId,draftVersion:expectedVersion,documentId,revision,sha256,bytes:bytes.length,format:source.format,extractionStatus:extraction.status,analysisPerformed:false,canIncludeInFinalReport:false};
 }catch{throw Error('REPORT_DOCUMENT_INGESTION_UNAVAILABLE');}}};
}
