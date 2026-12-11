import 'server-only';
import {createInstitutionalReportReviewContextService} from './institutionalReportReviewContextService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {executeInstitutionalReportDecision} from './institutionalReportDecisionBoundary';
import {AdminInstitutionalCertificationRepository} from './institutionalReportDecisionAdminRepository';
import {assertInstitutionalCertificationRole} from './institutionalCertificationRolePolicy';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
export function createPandillasReportCertificationDecisionService(overrides:Partial<{
 read:ReturnType<typeof createInstitutionalReportReviewContextService>['read'];authorize:typeof authorizeInstitutionalProjectAccess;
 resolve:typeof resolveAuthorizedInstitutionalReportSource;decide:typeof executeInstitutionalReportDecision;
 get:AdminInstitutionalCertificationRepository['get'];
}>={}){
 const deps={read:createInstitutionalReportReviewContextService().read,authorize:authorizeInstitutionalProjectAccess,resolve:resolveAuthorizedInstitutionalReportSource,decide:executeInstitutionalReportDecision,get:(p:string,id:string)=>new AdminInstitutionalCertificationRepository().get(p,id),...overrides};
 return {async decide(token:unknown,input:any){
  if(!input||Object.keys(input).sort().join()!=='action,certificationId,inputHash,modelHash,packageId,packageVersion,projectId,reason'||!['CERTIFY','REJECT_CERTIFICATION'].includes(input.action)||!reportContextId(input.projectId)||!reportContextId(input.packageId)||!reportContextId(input.certificationId)||!Number.isSafeInteger(input.packageVersion)||input.packageVersion<1||! /^[a-f0-9]{64}$/.test(input.inputHash)||! /^[a-f0-9]{64}$/.test(input.modelHash)||typeof input.reason!=='string'||input.reason.length>4000||(input.action==='CERTIFY'?input.reason!=='':!input.reason.trim()))throw Error('REPORT_CERTIFICATION_DECISION_INVALID');
  const grant=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'GENERATE_REPORT'});
  if(!grant.allowed||grant.projectId!==input.projectId)throw Error('REPORT_CERTIFICATION_DECISION_DENIED');
  assertInstitutionalCertificationRole(input.action,grant.actor);
  const context=await deps.read(token,input.projectId,input.packageId);
  if(!context.currentSourceMatchesSnapshot||context.packageVersion!==input.packageVersion||context.inputHash!==input.inputHash||context.modelHash!==input.modelHash)throw Error('REPORT_CERTIFICATION_REVIEW_STALE');
  const request=await deps.get(input.projectId,input.certificationId);
  if(!request||request.status!=='PENDING_CERTIFICATION'||request.projectId!==input.projectId||request.documentArtifactReference!==context.documentArtifactReference||request.documentArtifactHash!==context.documentArtifactHash)throw Error('REPORT_CERTIFICATION_DECISION_STALE');
  const fresh=async()=>{
   const access=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'GENERATE_REPORT'});
   if(!access.allowed||access.projectId!==input.projectId||access.actor.institutionalUserId!==grant.actor.institutionalUserId)throw Error('REPORT_CERTIFICATION_DECISION_DENIED');
   assertInstitutionalCertificationRole(input.action,access.actor);
   const source=await deps.resolve({sessionToken:token,projectId:input.projectId,includeNativeReviewSources:true});
   if(source.projectId!==input.projectId||source.action!=='GENERATE_REPORT'||source.actor.uid!==`user:${grant.actor.institutionalUserId}`||source.sourceFingerprint!==context.scope?.originalSourceFingerprint)throw Error('REPORT_CERTIFICATION_REVIEW_STALE');
   return source.sourceFingerprint;
  };
  await fresh();
  const result=await deps.decide(input.action,{institutionalReportInput:context.institutionalReportInput,institutionalDocumentModel:context.institutionalDocumentModel,documentArtifactReference:context.documentArtifactReference,documentArtifactHash:context.documentArtifactHash,expectedPendingCertificationId:input.certificationId,certification:{certificationId:input.certificationId},rejectionReason:input.reason},grant.actor,input.projectId,undefined,fresh);
  const expected=input.action==='CERTIFY'?'CERTIFIED':'REJECTED';
  if(result.status!==expected||result.projectId!==input.projectId||result.published!==false)throw Error('REPORT_CERTIFICATION_DECISION_UNCONFIRMED');
  return {projectId:input.projectId,packageId:input.packageId,certificationId:result.certificationId,status:expected,certified:expected==='CERTIFIED',published:false};
 }};
}
