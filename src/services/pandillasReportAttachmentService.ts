import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {extractPandillasReportDocument} from './pandillasReportDocumentExtraction';
import {analyzeReportInput,type ReportInputPart} from '@/lib/reportInputAnalysis';
const sha=(v:string|Uint8Array)=>createHash('sha256').update(v).digest('hex');
export function classifyReportAttachment(bytes:Buffer,name:string):{mime:string|null;format:'TXT'|'DOCX'|'PDF'|null}{
 if(bytes.subarray(0,5).toString()==='%PDF-')return {mime:'application/pdf',format:'PDF'};
 if(bytes.subarray(0,4).equals(Buffer.from([80,75,3,4]))&&/\.docx$/i.test(name))return {mime:null,format:'DOCX'};
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {mime:'image/png',format:null};
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {mime:'image/jpeg',format:null};
 if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return {mime:'image/webp',format:null};
 if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WAVE')return {mime:'audio/wav',format:null};
 if(bytes.subarray(0,3).toString()==='ID3'||bytes[0]===255&&(bytes[1]&0xe0)===0xe0)return {mime:'audio/mpeg',format:null};
 if(bytes.subarray(0,4).toString()==='fLaC')return {mime:'audio/flac',format:null};
 if(bytes.subarray(4,8).toString()==='ftyp')return {mime:'video/mp4',format:null};
 if(bytes.subarray(0,4).equals(Buffer.from([26,69,223,163]))&&/\.webm$/i.test(name))return {mime:'video/webm',format:null};
 try{const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(text.trim()&&!/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text))return {mime:'text/plain',format:'TXT'};}catch{}
 return {mime:null,format:null};
}
type Deps={database:typeof getInstitutionalAdminDb;bucket:typeof getInstitutionalAdminBucket;drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;authorize:typeof authorizeInstitutionalProjectAccess;analyze:typeof analyzeReportInput;extract:typeof extractPandillasReportDocument};
export function createPandillasReportAttachmentService(overrides:Partial<Deps>={}){
 const d={database:getInstitutionalAdminDb,bucket:getInstitutionalAdminBucket,drafts:createPandillasReportDraftService(),authorize:authorizeInstitutionalProjectAccess,analyze:analyzeReportInput,extract:extractPandillasReportDocument,...overrides};
 return {async list(token:unknown,projectId:string,version:number){
  const draft=await d.drafts.read(token,projectId);if(!draft?.reportIdentity||draft.version!==version)throw Error('REPORT_ATTACHMENT_CONFLICT');
  const grant=await d.authorize({sessionToken:token,projectId,action:'READ'});if(!grant.allowed||grant.projectId!==projectId)throw Error('REPORT_ATTACHMENT_DENIED');
  const rows=await d.database().collection(`projects/${projectId}/pandillasReportAttachments`).where('reportId','==',draft.reportIdentity.id).limit(101).get();if(rows.docs.length>100)throw Error('REPORT_ATTACHMENT_CAPACITY');
  const receipts=rows.docs.map(row=>row.data()).filter(row=>row.ownerUserId===grant.actor.institutionalUserId).map(row=>row.receipt??{id:row.id??null,name:row.name,status:row.status,criteria:row.criteria,mode:row.mode,analysis:null});
  const fresh=await d.drafts.read(token,projectId);if(fresh?.version!==version||fresh.reportIdentity?.id!==draft.reportIdentity.id)throw Error('REPORT_ATTACHMENT_CONFLICT');return receipts;
 },async ingest(token:unknown,input:{projectId:string;expectedVersion:number;name:string;mode:'TEXT_FOLDER'|'FILES';criteria:string;bytes:Buffer}){
  const {projectId,expectedVersion,name,criteria,bytes,mode}=input;
  if(typeof name!=='string'||!name.trim()||name.length>180||/[\\/\u0000-\u001f\u007f]/.test(name)||!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>4*1024*1024||!['TEXT_FOLDER','FILES'].includes(mode)
   ||typeof criteria!=='string'||criteria.trim().length<3||criteria.length>2000)throw Error('REPORT_ATTACHMENT_INVALID');
  let actor:string|undefined,reportId:string|undefined;
  const check=async()=>{const draft=await d.drafts.read(token,projectId);if(!draft?.reportIdentity||draft.version!==expectedVersion||reportId&&draft.reportIdentity.id!==reportId)throw Error('REPORT_ATTACHMENT_CONFLICT');reportId=draft.reportIdentity.id;
   for(const action of ['READ','WRITE'] as const){const r=await d.authorize({sessionToken:token,projectId,action});if(!r.allowed||r.projectId!==projectId||actor&&r.actor.institutionalUserId!==actor)throw Error('REPORT_ATTACHMENT_DENIED');actor=r.actor.institutionalUserId;}return draft;};
  await check();const contentSha256=sha(bytes),id=sha(JSON.stringify([actor,reportId,mode,contentSha256,criteria])),kind=classifyReportAttachment(bytes,name);
  if(mode==='TEXT_FOLDER'&&!kind.format)throw Error('REPORT_ATTACHMENT_TEXT_ONLY');
  const ref=d.database().doc(`projects/${projectId}/pandillasReportAttachments/${id}`);
  const prior=(await ref.get()).data();
  if(prior){await check();if(prior.ownerUserId!==actor||prior.reportId!==reportId||prior.contentSha256!==contentSha256)throw Error('REPORT_ATTACHMENT_DENIED');
   if(prior.status==='READY'||prior.status==='STORED_UNSUPPORTED'||prior.status==='NO_TEXT')return prior.receipt;throw Error('REPORT_ATTACHMENT_PREVIOUS_ATTEMPT_UNCONFIRMED');}
  let parts:ReportInputPart[]=[];
  if(kind.format&&!(mode==='FILES'&&kind.format==='PDF')){
   const text=await d.extract({bytes,format:kind.format},async()=>{await check();});
   if(text.blocks.reduce((n,b)=>n+b.text.length,0)>120000)throw Error('REPORT_ATTACHMENT_TEXT_LIMIT');
   if(text.blocks.length)parts=[{text:JSON.stringify(text.blocks.map(b=>({locator:b.locator,text:b.text})))}];
  }else if(kind.mime)parts=[{inlineData:{mimeType:kind.mime,data:bytes.toString('base64')}}];
  const path=`projects/${projectId}/report-attachments/${reportId}/${contentSha256}.bin`,object=d.bucket().file(path);
  await check();try{await object.save(bytes,{resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/octet-stream',cacheControl:'private, no-store',metadata:{sha256:contentSha256}}});}
  catch(error){if(Number((error as any)?.code)!==412)throw error;}
  const [meta]=await object.getMetadata(),generation=String(meta.generation);if(!/^[1-9][0-9]*$/.test(generation)||String(meta.size)!==String(bytes.length))throw Error('REPORT_ATTACHMENT_STORAGE_INTEGRITY');
  const [stored]=await d.bucket().file(path,{generation}).download({validation:'crc32c'});if(sha(stored)!==contentSha256)throw Error('REPORT_ATTACHMENT_STORAGE_INTEGRITY');
  await check();const claimed=await d.database().runTransaction(async tx=>{const current=await tx.get(ref);if(current.exists)return false;
   tx.create(ref,{ownerUserId:actor,reportId,contentSha256,status:'RUNNING',name,mode,criteria,objectPath:path,objectGeneration:generation,bytes:bytes.length,createdAt:new Date().toISOString()});return true;});
  if(!claimed)throw Error('REPORT_ATTACHMENT_PREVIOUS_ATTEMPT_UNCONFIRMED');
  try{let analysis:any=null;const status=!parts.length?(kind.format?'NO_TEXT':'STORED_UNSUPPORTED'):'READY';
   if(parts.length){await check();analysis=await d.analyze(parts,criteria);await check();}
   const receipt={id,reportId,name,status,bytes:bytes.length,contentSha256,criteria,mode,analysis,reviewStatus:'PENDING_REVIEW',canIncludeInFinalReport:false};
   await d.database().runTransaction(async tx=>{const current=await tx.get(ref);if(current.data()?.ownerUserId!==actor||current.data()?.status!=='RUNNING')throw Error('REPORT_ATTACHMENT_CONFLICT');tx.set(ref,{...current.data(),status,receipt});});return receipt;
  }catch(error){try{await d.database().runTransaction(async tx=>{const current=await tx.get(ref);if(current.data()?.status==='RUNNING')tx.set(ref,{...current.data(),status:'UNCONFIRMED'});});}catch{}throw error;}
 }};
}
