import {assertClassificationReview,type DocumentClassificationReview} from '@/utils/documentClassificationReview';
import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getPool} from '@/lib/db';
import type {Transaction} from 'firebase-admin/firestore';
import {accessClassification,documentInitials,documentDay,documentFolio,assertDocumentGovernance,DOCUMENT_GOVERNANCE_POLICY,type DocumentModule,type DocumentGovernance,type DocumentFolioIdentity} from '@/utils/documentGovernance';
const key=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const projectFolioFields=(identity:DocumentFolioIdentity)=>({numeroExpediente:identity.folio,numeroExpedienteSequence:identity.sequence,perfiladorIniciales:identity.initials,numeroExpedienteAsignadoAt:Date.parse(identity.createdAt),numeroExpedienteVersion:DOCUMENT_GOVERNANCE_POLICY});
type User={name:string;profile?:{perfiladorIniciales?:string;ppcInitials?:string;ppcIniciales?:string}};
type Dependencies={database:typeof getInstitutionalAdminDb;now:()=>string;user:(id:string)=>Promise<User>};
/** Caller must authorize this module and scope before issuance. All counters,
 * stable identities and idempotency receipts commit in one server transaction. */
export function createDocumentGovernanceService(overrides:Partial<Dependencies>={}){
 const deps:Dependencies={database:getInstitutionalAdminDb,now:()=>new Date().toISOString(),user:async id=>{
  const rows=(await getPool().query('SELECT name,profile FROM users WHERE id::text=$1 LIMIT 2',[id])).rows;
  if(rows.length!==1)throw Error('DOCUMENT_AUTHOR_UNAVAILABLE');return rows[0];
 },...overrides};
 async function prepareReservation(input:{module:DocumentModule;scopeId:string;authorId:string;projectId?:string}){
  if(!input.scopeId||!input.authorId)throw Error('DOCUMENT_IDENTITY_INVALID');
  const user=await deps.user(input.authorId),profile=user.profile,initials=documentInitials(user.name,profile?.perfiladorIniciales||profile?.ppcIniciales||profile?.ppcInitials),now=deps.now(),day=documentDay(now),db=deps.database();
  return {stage:async(tx:Transaction)=>{
   const ref=db.doc('document_folios/'+key([input.module,input.scopeId])),counterRef=db.doc('document_daily_counters/'+key([input.authorId,day])),claimRef=db.doc('document_initials/'+initials),projectRef=input.projectId?db.doc('projects/'+input.projectId):null;
   const [saved,counter,claim,project]=await Promise.all([tx.get(ref),tx.get(counterRef),tx.get(claimRef),projectRef?tx.get(projectRef):null]);
   if(projectRef&&(!project?.exists||project.data()?.deleted||project.data()?.estado==='ARCHIVADO'||project.data()?.status==='ARCHIVADO'))throw Error('DOCUMENT_SCOPE_UNAVAILABLE');
   const previous=saved.data()?.identity??saved.data()?.governance;
   if(claim.exists&&claim.data()?.authorId!==input.authorId)throw Error('DOCUMENT_INITIALS_IN_USE');
   if(previous)return {identity:{folio:previous.folio,module:previous.module,initials:previous.initials,sequence:previous.sequence,createdAt:previous.createdAt,authorId:previous.authorId,authorName:previous.authorName} as DocumentFolioIdentity,commit:()=>{if(projectRef)tx.update(projectRef,projectFolioFields(previous));}};
   const sequence=(counter.data()?.sequence??0)+1,identity:DocumentFolioIdentity={module:input.module,folio:documentFolio(initials,now,sequence,input.module),initials,sequence,createdAt:now,authorId:input.authorId,authorName:user.name};
   return {identity,commit:()=>{tx.set(ref,{module:input.module,scopeId:input.scopeId,identity});tx.set(counterRef,{authorId:input.authorId,day,sequence});if(!claim.exists)tx.create(claimRef,{initials,authorId:input.authorId});if(projectRef)tx.update(projectRef,projectFolioFields(identity));}};
  }};
 }
 return {prepareReservation,async reserve(input:Parameters<typeof prepareReservation>[0]):Promise<DocumentFolioIdentity>{
  const prepared=await prepareReservation(input);return deps.database().runTransaction(async tx=>{const staged=await prepared.stage(tx);staged.commit();return staged.identity;});
 },async read(module:DocumentModule,scopeId:string,authorId:string,requestId:string):Promise<DocumentGovernance>{
  if(!authorId||!scopeId||!requestId)throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');
  const db=deps.database(),[snapshot,current]=await Promise.all([db.doc('document_generations/'+key([module,scopeId,authorId,requestId])).get(),db.doc('document_folios/'+key([module,scopeId])).get()]);
  const governance=snapshot.data()?.governance;assertDocumentGovernance(governance);
  if(current.data()?.governance?.requestId!==requestId||current.data()?.governance?.authorId!==authorId)throw Error('DOCUMENT_REQUEST_CONFLICT');return governance;
 },async issue(input:{module:DocumentModule;scopeId:string;authorId:string;classification:unknown;requestId:string;projectId?:string;classificationReview?:DocumentClassificationReview}):Promise<DocumentGovernance>{
  const classification=accessClassification(input.classification),classificationReview=input.classificationReview?{...input.classificationReview}:undefined;
  if(classificationReview){assertClassificationReview(classificationReview);if(classificationReview.finalClassification!==classification||classificationReview.validatedBy!==input.authorId)throw Error('DOCUMENT_CLASSIFICATION_REVIEW_INVALID');}
  if(!input.authorId||!input.scopeId||input.scopeId.length>1500||!input.requestId||input.requestId.length>200)throw Error('DOCUMENT_IDENTITY_INVALID');
  const user=await deps.user(input.authorId),profile=user.profile,initials=documentInitials(user.name,profile?.perfiladorIniciales||profile?.ppcIniciales||profile?.ppcInitials),now=deps.now(),day=documentDay(now);
  const db=deps.database();
  return db.runTransaction(async tx=>{
   const identityRef=db.doc('document_folios/'+key([input.module,input.scopeId]));
   const receiptRef=db.doc('document_generations/'+key([input.module,input.scopeId,input.authorId,input.requestId]));
   const counterRef=db.doc('document_daily_counters/'+key([input.authorId,day]));
   const initialsRef=db.doc('document_initials/'+initials);
   const projectRef=input.projectId?db.doc('projects/'+input.projectId):null;
   const [identity,receipt,counter,claim,project]=await Promise.all([tx.get(identityRef),tx.get(receiptRef),tx.get(counterRef),tx.get(initialsRef),projectRef?tx.get(projectRef):null]);
   if(projectRef&&(!project?.exists||project.data()?.deleted||project.data()?.estado==='ARCHIVADO'||project.data()?.status==='ARCHIVADO'))throw Error('DOCUMENT_SCOPE_UNAVAILABLE');
   if(receipt.exists){const previous=receipt.data()!.governance;assertDocumentGovernance(previous);if(previous.classification!==classification||previous.classificationReview?.decisionId!==classificationReview?.decisionId)throw Error('DOCUMENT_REQUEST_CONFLICT');return previous;}
   const previous=identity.exists?identity.data()!.governance as DocumentGovernance:undefined;
   const reserved=identity.data()?.identity as DocumentFolioIdentity|undefined;
   if(previous)assertDocumentGovernance(previous);
   if(claim.exists&&claim.data()?.authorId!==input.authorId)throw Error('DOCUMENT_INITIALS_IN_USE');
   const sequence=previous?.sequence??reserved?.sequence??((counter.data()?.sequence??0)+1);
   const governance:DocumentGovernance={policy:DOCUMENT_GOVERNANCE_POLICY,module:input.module,initials:previous?.initials??reserved?.initials??initials,sequence,
    createdAt:previous?.createdAt??reserved?.createdAt??now,issuedAt:now,folio:previous?.folio??reserved?.folio??documentFolio(initials,now,sequence,input.module),version:(previous?.version??0)+1,
    classification,authorId:input.authorId,authorName:user.name,requestId:input.requestId,...(classificationReview?{classificationReview}:{})};
   assertDocumentGovernance(governance);
   if(!previous&&!reserved)tx.set(counterRef,{authorId:input.authorId,day,sequence});
   if(!claim.exists)tx.create(initialsRef,{authorId:input.authorId,initials});
   tx.set(identityRef,{module:input.module,scopeId:input.scopeId,...(reserved?{identity:reserved}:{}),governance});tx.create(receiptRef,{governance});
   if(projectRef)tx.update(projectRef,{documentGovernance:governance,...projectFolioFields(governance)});
   return governance;
  });
 }};
}
