import {DOCUMENT_CLASSIFICATION_CONTRACT_SHA256} from '@/utils/documentClassificationContract';
import 'server-only';
import type {DocumentReference} from 'firebase-admin/firestore';
import {createHash,randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {generatePerfiladorContext} from './perfiladorContextGeneration';
import {policySourcesSha256,PERFILADOR_AI_SYSTEM_INSTRUCTION} from './perfiladorAiGovernance';
import {readClassificationSource,classificationSourceFingerprint,buildClassificationBasis,assertClassificationBasisCurrent} from './documentClassificationBasis';
import {ACCESS_CLASSIFICATIONS,ACCESS_CLASSIFICATION_DESCRIPTIONS,accessClassification} from '@/utils/documentGovernance';
import {DOCUMENT_CLASSIFICATION_REVIEW_POLICY,classificationReason,parseClassificationProposal,assertClassificationReview,type ClassificationReviewModule,type DocumentClassificationReview} from '@/utils/documentClassificationReview';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';

const hash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
const CLASSIFICATION_TASK_PROMPT='Propón la clasificación de acceso del documento completo que se imprimirá, con su anexo y los derivados visuales efectivamente adjuntos. Evalúa sensibilidad de información, datos personales y posible afectación institucional sustentada; no peligrosidad de personas, barrios o comercios. No atribuyas delitos por giro o proximidad. Usa exclusivamente este catálogo institucional: '+JSON.stringify(ACCESS_CLASSIFICATION_DESCRIPTIONS)+'. No repitas una clasificación previa ni inventes fundamentos legales. Explica tipos de información y afectaciones sin repetir nombres, domicilios, claves privadas o detalles sensibles. Devuelve JSON {classification,reason,sourceIds,limitations}: una de las cinco etiquetas exactas, motivo concreto y breve de 10 a 600 caracteres, referencias reales de la lista permitida y limitaciones. El usuario debe validar o reclasificar; tu propuesta no autoriza imprimir. El documento codifica frases repetidas con $text:índice y su diccionario completo; se conserva cada registro. $literal conserva los objetos de origen con claves reservadas como una lista de pares. No se hicieron búsquedas externas. No declares haber examinado visuales ausentes. Las limitaciones técnicas suministradas son obligatorias.';
export const CLASSIFICATION_POLICY_SHA256=hash({policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySourcesSha256,documentContractSha256:DOCUMENT_CLASSIFICATION_CONTRACT_SHA256,system:PERFILADOR_AI_SYSTEM_INSTRUCTION,prompt:CLASSIFICATION_TASK_PROMPT});
const publicProposal=(row:any)=>({id:row.id,projectId:row.projectId,module:row.module,actorId:row.actorId,caseLabel:row.caseLabel??row.projectId,cacheUsed:row.cacheUsed===true,status:row.status,classification:row.proposal?.classification,reason:row.proposal?.reason,limitations:row.limitations??[],coverage:row.coverage??null,model:row.model??null,provider:row.provider??null,createdAt:row.createdAt,policy:row.policy});
async function recoverReceivedProposal(db:ReturnType<typeof getInstitutionalAdminDb>,ref:DocumentReference,row:any,input:{projectId:string;module:ClassificationReviewModule;sessionToken:unknown},actorId:string,fingerprint:string){
 if(!row.attemptToken)return null;
 const [received,prepared]=await Promise.all([db.doc('document_classification_attempts/'+row.attemptToken).get(),db.doc('document_classification_inputs/'+row.attemptToken).get()]),result=received.data(),basis=prepared.data();
 if(!result||!basis)return null;
 if([result,basis].some(record=>record.projectId!==input.projectId||record.module!==input.module||record.actorId!==actorId||record.inputFingerprint!==fingerprint||record.policySha256!==CLASSIFICATION_POLICY_SHA256)||basis.inputSnapshotSha256!==hash(basis.inputSnapshot)||result.inputSnapshotSha256!==basis.inputSnapshotSha256)return null;
 const proposal=parseClassificationProposal(result.proposal,basis.sourceIds);
 await assertClassificationBasisCurrent(input.projectId,input.sessionToken,actorId,fingerprint,basis.imageBindings??[]);
 const complete={status:'COMPLETED',proposal,limitations:[...new Set([...(basis.limitations??[]),...proposal.limitations])],coverage:basis.coverage,imageBindings:basis.imageBindings??[],sourceIds:basis.sourceIds,model:result.model,provider:result.provider,governance:result.governance,providerAttempts:result.providerAttempts??[],updatedAt:new Date().toISOString(),leaseUntil:null};
 const recovered=await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(!current||current.attemptToken!==row.attemptToken||current.status==='COMPLETED')return false;tx.update(ref,complete);tx.create(db.doc('document_classification_attempt_events/'+randomUUID()),{projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,attemptId:row.attemptToken,action:'CLASSIFICATION_MODEL_RESULT_RECOVERED_WITHOUT_NEW_IA',createdAt:complete.updatedAt});return true;});
 if(!recovered)return null;
 await assertClassificationBasisCurrent(input.projectId,input.sessionToken,actorId,fingerprint,basis.imageBindings??[]);return publicProposal({...row,...complete,cacheUsed:true});
}
export async function proposeDocumentClassification(input:{projectId:string;module:ClassificationReviewModule;sessionToken:unknown;retry?:boolean;signal?:AbortSignal}){
 if(input.signal?.aborted)throw new DOMException('Cancelled','AbortError');
 const source=await readClassificationSource(input.projectId,input.sessionToken),actorId=source.actor.uid.slice(5),fingerprint=classificationSourceFingerprint(source.project,actorId);
 const id=hash({projectId:input.projectId,module:input.module,actorId,fingerprint,policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySourcesSha256,classificationPolicySha256:CLASSIFICATION_POLICY_SHA256}),db=getInstitutionalAdminDb(),ref=db.doc('document_classification_runs/'+id),now=new Date().toISOString();
 const assertScope=(row:any)=>{if(row.id!==id||row.projectId!==input.projectId||row.module!==input.module||row.actorId!==actorId||row.inputFingerprint!==fingerprint||row.policySourcesSha256!==policySourcesSha256||row.classificationPolicySha256!==CLASSIFICATION_POLICY_SHA256)throw Error('CLASSIFICATION_REQUEST_CONFLICT');};
 const previous=(await ref.get()).data();
 if(previous){assertScope(previous);if(previous.status==='COMPLETED'){await assertClassificationBasisCurrent(input.projectId,input.sessionToken,actorId,fingerprint,previous.imageBindings??[]);return publicProposal({...previous,cacheUsed:true});}
  if(previous.status==='FAILED'||previous.status==='PROCESSING'&&Date.parse(previous.leaseUntil)<=Date.now()){const recovered=await recoverReceivedProposal(db,ref,previous,input,actorId,fingerprint);if(recovered)return recovered;}}
 // Older failures counted document preparation as AI. Recover the conservative count
 // from prepared provider inputs without deleting or rewriting the old audit records.
 let legacyBudget:{attemptToken:unknown;attempts:number;lastModelAttemptAt:string|null}|null=null;
 if(previous&&previous.budgetVersion!=='AI_REQUEST_ADMISSION_V2'&&/^REPORT_MODELS_/.test(previous.failureCode??'')){
  const prepared=await db.collection('document_classification_inputs').where('inputFingerprint','==',fingerprint).limit(101).get();
  if(prepared.size>100)throw Error('CLASSIFICATION_RETRY_BUDGET');
  const actual=prepared.docs.map(doc=>doc.data()).filter(row=>row.projectId===input.projectId&&row.module===input.module&&row.actorId===actorId&&row.policySha256===CLASSIFICATION_POLICY_SHA256&&(row.budgetVersion!=='AI_REQUEST_ADMISSION_V2'||row.modelStartedAt));
  legacyBudget={attemptToken:previous.attemptToken,attempts:actual.length,lastModelAttemptAt:actual.map(row=>row.modelStartedAt??row.createdAt).filter(value=>typeof value==='string'&&Number.isFinite(Date.parse(value))).sort().at(-1)??(actual.length?previous.updatedAt:null)};
 }
 const preparationFailed=(row:any)=>row?.failurePhase==='PREPARATION'||/^REPORT_MODELS_/.test(row?.failureCode??'');
 const lease=await db.runTransaction(async tx=>{
  const previous=(await tx.get(ref)).data();
  if(previous)assertScope(previous);
  if(previous?.status==='COMPLETED')return {cached:previous};
  if(previous?.status==='PROCESSING'&&Date.parse(previous.leaseUntil)>Date.now())return {cached:previous};
  if(previous?.status==='PROCESSING'&&!input.retry&&previous.phase!=='PREPARING'){const interrupted:Record<string,any>={...previous,status:'FAILED',failureCode:'CLASSIFICATION_REVIEW_INTERRUPTED',updatedAt:now,leaseUntil:null};tx.update(ref,{status:interrupted.status,failureCode:interrupted.failureCode,updatedAt:now,leaseUntil:null});tx.create(db.doc('document_classification_attempt_events/'+randomUUID()),{projectId:input.projectId,module:input.module,actorId,attemptId:previous.attemptToken??null,action:'CLASSIFICATION_ATTEMPT_INTERRUPTED',createdAt:now});return {cached:interrupted};}
  if(previous?.status==='FAILED'&&!input.retry&&!preparationFailed(previous))return {cached:previous};
  if(legacyBudget&&previous?.attemptToken!==legacyBudget.attemptToken)throw Error('CLASSIFICATION_REQUEST_CONFLICT');
  const attempts=legacyBudget?.attempts??previous?.attempts??0,lastModelAttemptAt=legacyBudget?legacyBudget.lastModelAttemptAt:previous?.lastModelAttemptAt??(attempts?previous?.updatedAt:null);
  if(attempts>=3&&Date.now()-Date.parse(lastModelAttemptAt??'')<300000)throw Error('CLASSIFICATION_RETRY_BUDGET');
  const attemptToken=randomUUID(),row={id,projectId:input.projectId,module:input.module,actorId,caseLabel:[source.project.nombre,source.project.name].find(value=>typeof value==='string'&&value.trim())??input.projectId,inputFingerprint:fingerprint,policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySourcesSha256,classificationPolicySha256:CLASSIFICATION_POLICY_SHA256,status:'PROCESSING',createdAt:previous?.createdAt??now,updatedAt:now,leaseUntil:new Date(Date.now()+330000).toISOString(),attempts,lastModelAttemptAt,budgetVersion:'AI_REQUEST_ADMISSION_V2',phase:'PREPARING',failurePhase:null,failureCode:null,preparationAttempts:(previous?.preparationAttempts??0)+1,attemptToken};
  if(previous)tx.update(ref,row);else tx.create(ref,row);tx.create(db.doc('document_classification_attempt_events/'+attemptToken),{projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,attemptId:attemptToken,action:'CLASSIFICATION_PREPARATION_STARTED',createdAt:now});return {attemptToken};
 });
 if('cached'in lease){const row=lease.cached!;await assertClassificationBasisCurrent(input.projectId,input.sessionToken,actorId,fingerprint,row.imageBindings??[]);return publicProposal({...row,cacheUsed:true});}
 let modelStarted=false;
 try{
  const basis=await buildClassificationBasis(source,input.sessionToken,now);
  const checkpoint=async()=>{if(input.signal?.aborted)throw new DOMException('Cancelled','AbortError');await assertClassificationBasisCurrent(input.projectId,input.sessionToken,actorId,fingerprint,basis.imageBindings);};
  // The complete document and original image bindings are checked before and
  // after the model. Transport/token callbacks reauthorize without rebuilding
  // the full source graph for each callback or repeating the saved analysis.
  const transportCheckpoint=async()=>{if(input.signal?.aborted)throw new DOMException('Cancelled','AbortError');const access=await authorizeInstitutionalProjectAccess({projectId:input.projectId,sessionToken:input.sessionToken,action:'GENERATE_REPORT'});if(!access.allowed||access.projectId!==input.projectId||access.actor.institutionalUserId!==actorId)throw Error('CLASSIFICATION_ACCESS_CHANGED');};
  await checkpoint();
  await db.doc('document_classification_inputs/'+lease.attemptToken).create({id:lease.attemptToken,projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,policySha256:CLASSIFICATION_POLICY_SHA256,inputSnapshot:basis.text,inputSnapshotSha256:hash(basis.text),sourceIds:basis.sourceIds,imageBindings:basis.imageBindings,limitations:basis.limitations,coverage:basis.coverage,createdAt:now,budgetVersion:'AI_REQUEST_ADMISSION_V2',modelStartedAt:null});
  await transportCheckpoint();
  await db.runTransaction(async tx=>{const row=(await tx.get(ref)).data();if(row?.attemptToken!==lease.attemptToken||row.status!=='PROCESSING')throw Error('CLASSIFICATION_REQUEST_CONFLICT');assertScope(row);
   if(row.attempts>=3&&Date.now()-Date.parse(row.lastModelAttemptAt??'')<300000)throw Error('CLASSIFICATION_RETRY_BUDGET');
   const startedAt=new Date().toISOString();tx.update(ref,{attempts:row.attempts+1,lastModelAttemptAt:startedAt,phase:'MODEL',updatedAt:startedAt});tx.update(db.doc('document_classification_inputs/'+lease.attemptToken),{modelStartedAt:startedAt});
   tx.create(db.doc('document_classification_attempt_events/'+randomUUID()),{projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,attemptId:lease.attemptToken,action:'CLASSIFICATION_MODEL_REQUEST_STARTED',createdAt:startedAt});
  });
  modelStarted=true;
  const generated=await generatePerfiladorContext([{text:CLASSIFICATION_TASK_PROMPT},{text:JSON.stringify({sourceIds:basis.sourceIds,coverage:basis.coverage,technicalLimitations:basis.limitations})},{text:basis.text},...basis.imageParts],{resilient:true,maxModelRequests:2,visual:basis.imageBindings.length>0,signal:input.signal,checkpoint:transportCheckpoint,governanceContext:{projectId:input.projectId,stage:'document-classification',inputIds:basis.sourceIds,outputType:'RECOMMENDATION'},outputSchema:{type:'OBJECT',properties:{classification:{type:'STRING',enum:[...ACCESS_CLASSIFICATIONS]},reason:{type:'STRING'},sourceIds:{type:'ARRAY',items:{type:'STRING'}},limitations:{type:'ARRAY',items:{type:'STRING'}}},required:['classification','reason','sourceIds','limitations']},validateText:text=>parseClassificationProposal(JSON.parse(text),basis.sourceIds)});
  const proposal=parseClassificationProposal(JSON.parse(generated.text),basis.sourceIds);
  await db.doc('document_classification_attempts/'+lease.attemptToken).create({id:lease.attemptToken,projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySha256:CLASSIFICATION_POLICY_SHA256,inputSnapshotSha256:hash(basis.text),status:'MODEL_PROPOSAL_RECEIVED',reviewStatus:'PENDING_HUMAN_REVIEW',createdAt:new Date().toISOString(),proposal,coverage:basis.coverage,model:generated.model,provider:generated.provider,governance:generated.governance,providerAttempts:generated.providerAttempts??[]});await checkpoint();
  const complete={status:'COMPLETED',proposal,limitations:[...new Set([...basis.limitations,...proposal.limitations])],coverage:basis.coverage,imageBindings:basis.imageBindings,sourceIds:basis.sourceIds,model:generated.model,provider:generated.provider,governance:generated.governance,providerAttempts:generated.providerAttempts??[],updatedAt:new Date().toISOString(),leaseUntil:null};
  await db.runTransaction(async tx=>{const row=(await tx.get(ref)).data();if(row?.attemptToken!==lease.attemptToken)throw Error('CLASSIFICATION_REQUEST_CONFLICT');assertScope(row);tx.update(ref,complete);});
  await checkpoint();return publicProposal({id,projectId:input.projectId,module:input.module,actorId,caseLabel:[source.project.nombre,source.project.name].find(value=>typeof value==='string'&&value.trim())??input.projectId,policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,createdAt:now,...complete});
 }catch(error){await db.runTransaction(async tx=>{const row=(await tx.get(ref)).data();const failureCode=error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'CLASSIFICATION_AI_UNAVAILABLE',updatedAt=new Date().toISOString(),providerDiagnostics=Array.isArray((error as any)?.attempts)?(error as any).attempts.map((attempt:any)=>({provider:['GoogleGenerativeLanguage','VertexAI_GLOBAL'].includes(attempt.provider)?attempt.provider:null,model:typeof attempt.model==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(attempt.model)?attempt.model:'UNAVAILABLE',httpStatus:Number.isSafeInteger(attempt.httpStatus)?attempt.httpStatus:0,category:typeof attempt.category==='string'&&/^[A-Z_]{1,64}$/.test(attempt.category)?attempt.category:'UNAVAILABLE'})):[];if(row?.attemptToken===lease.attemptToken&&row.status!=='COMPLETED')tx.update(ref,{status:'FAILED',failureCode,failurePhase:modelStarted?'MODEL':'PREPARATION',updatedAt,leaseUntil:null});tx.create(db.doc('document_classification_attempt_events/'+randomUUID()),{projectId:input.projectId,module:input.module,actorId,inputFingerprint:fingerprint,attemptId:lease.attemptToken,action:row?.status==='COMPLETED'?'CLASSIFICATION_RESULT_DELIVERY_FAILED':'CLASSIFICATION_ATTEMPT_FAILED',failureCode,failurePhase:modelStarted?'MODEL':'PREPARATION',providerDiagnostics,updatedAt});});throw error;}
}

export async function confirmDocumentClassification(input:{projectId:string;module:ClassificationReviewModule;sessionToken:unknown;proposalId:string;requestId:string;mode:'ACCEPT'|'RECLASSIFY';classification:unknown;reason?:unknown}){
 const db=getInstitutionalAdminDb(),row=(await db.doc('document_classification_runs/'+input.proposalId).get()).data();
 if(!row||row.status!=='COMPLETED'||row.projectId!==input.projectId||row.module!==input.module||row.policy!==DOCUMENT_CLASSIFICATION_REVIEW_POLICY||row.policySourcesSha256!==policySourcesSha256||row.classificationPolicySha256!==CLASSIFICATION_POLICY_SHA256)throw Error('CLASSIFICATION_PROPOSAL_UNAVAILABLE');
 await assertClassificationBasisCurrent(input.projectId,input.sessionToken,row.actorId,row.inputFingerprint,row.imageBindings??[]);
 const classification=accessClassification(input.classification),reason=input.mode==='ACCEPT'?row.proposal.reason:classificationReason(input.reason);
 if(input.mode==='ACCEPT'&&(classification!==row.proposal.classification||input.reason!==undefined))throw Error('CLASSIFICATION_REVIEW_INVALID');
 const decisionId=input.requestId,review:DocumentClassificationReview={schema:'DOCUMENT_CLASSIFICATION_REVIEW_V1',policy:DOCUMENT_CLASSIFICATION_REVIEW_POLICY,policySha256:CLASSIFICATION_POLICY_SHA256,decisionId,proposalId:row.id,inputFingerprint:row.inputFingerprint,proposedClassification:row.proposal.classification,proposedReason:row.proposal.reason,finalClassification:classification,finalReason:reason,mode:input.mode,validatedBy:row.actorId,validatedAt:new Date().toISOString(),model:row.model,provider:row.provider};assertClassificationReview(review);
 const decisionRef=db.doc('document_classification_decisions/'+decisionId),headRef=db.doc('document_classification_heads/'+hash(input.projectId));
 const result=await db.runTransaction(async tx=>{
  const [prior,head]=await Promise.all([tx.get(decisionRef),tx.get(headRef)]);
  if(prior.exists){const saved=prior.data()!;if(saved.projectId!==input.projectId||saved.module!==input.module||saved.review.proposalId!==row.id||saved.review.validatedBy!==row.actorId||saved.review.mode!==input.mode||saved.review.finalClassification!==classification||saved.review.finalReason!==reason)throw Error('CLASSIFICATION_REQUEST_CONFLICT');return saved.review as DocumentClassificationReview;}
  const previousHash=head.data()?.eventHash??null,event={projectId:input.projectId,module:input.module,review,previousHash,proposalDigest:hash(row.proposal),modelAttemptId:row.attemptToken},eventHash=hash(event);
  tx.create(decisionRef,{...event,eventHash,coverage:row.coverage,limitations:row.limitations??[],imageBindings:row.imageBindings??[],policySourcesSha256,classificationPolicySha256:CLASSIFICATION_POLICY_SHA256});
  tx.create(db.doc('document_classification_audit/'+decisionId),{...event,eventHash,action:input.mode==='ACCEPT'?'HUMAN_VALIDATED_CLASSIFICATION':'HUMAN_RECLASSIFIED_DOCUMENT'});
  tx.set(headRef,{projectId:input.projectId,eventHash,decisionId,updatedAt:review.validatedAt});return review;
 });
 await assertClassificationBasisCurrent(input.projectId,input.sessionToken,row.actorId,row.inputFingerprint,row.imageBindings??[]);return result;
}
export async function requireDocumentClassificationDecisionSource(input:{projectId:string;module:ClassificationReviewModule;actorId:string;sessionToken:unknown;decisionId:string;classification:unknown}){
 if(!/^[a-f0-9-]{36}$/.test(input.decisionId))throw Error('CLASSIFICATION_DECISION_REQUIRED');
 const row=(await getInstitutionalAdminDb().doc('document_classification_decisions/'+input.decisionId).get()).data();
 if(!row||row.projectId!==input.projectId||row.module!==input.module||row.policySourcesSha256!==policySourcesSha256||row.classificationPolicySha256!==CLASSIFICATION_POLICY_SHA256)throw Error('CLASSIFICATION_DECISION_REQUIRED');
 assertClassificationReview(row.review);
 if(row.review.policySha256!==CLASSIFICATION_POLICY_SHA256||row.review.validatedBy!==input.actorId||row.review.finalClassification!==accessClassification(input.classification))throw Error('CLASSIFICATION_DECISION_REQUIRED');
 const event={projectId:row.projectId,module:row.module,review:row.review,previousHash:row.previousHash,proposalDigest:row.proposalDigest,modelAttemptId:row.modelAttemptId};if(hash(event)!==row.eventHash)throw Error('CLASSIFICATION_AUDIT_INVALID');
 const attempt=(await getInstitutionalAdminDb().doc('document_classification_attempts/'+row.modelAttemptId).get()).data();if(!attempt||attempt.projectId!==input.projectId||attempt.actorId!==input.actorId||attempt.inputFingerprint!==row.review.inputFingerprint||hash(attempt.proposal)!==row.proposalDigest||attempt.model!==row.review.model||attempt.provider!==row.review.provider||attempt.policySha256!==CLASSIFICATION_POLICY_SHA256)throw Error('CLASSIFICATION_AUDIT_INVALID');
 const source=await assertClassificationBasisCurrent(input.projectId,input.sessionToken,input.actorId,row.review.inputFingerprint,row.imageBindings??[]);return {review:row.review as DocumentClassificationReview,source};
}
export async function requireDocumentClassificationDecision(input:Parameters<typeof requireDocumentClassificationDecisionSource>[0]){return (await requireDocumentClassificationDecisionSource(input)).review;}
