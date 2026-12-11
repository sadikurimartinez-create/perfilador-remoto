import 'server-only';
import {createInstitutionalReportReviewContextService} from './institutionalReportReviewContextService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {executeInstitutionalReportDecision} from './institutionalReportDecisionBoundary';
import {reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';

export function createPandillasReportCertificationRequestService(overrides:Partial<{
 read:ReturnType<typeof createInstitutionalReportReviewContextService>['read'];
 authorize:typeof authorizeInstitutionalProjectAccess;resolve:typeof resolveAuthorizedInstitutionalReportSource;
 decide:typeof executeInstitutionalReportDecision;
}>={}){
 const deps={read:createInstitutionalReportReviewContextService().read,authorize:authorizeInstitutionalProjectAccess,resolve:resolveAuthorizedInstitutionalReportSource,decide:executeInstitutionalReportDecision,...overrides};
 return {async request(token:unknown,input:any){
  if(!input||Object.keys(input).sort().join()!=='inputHash,modelHash,packageId,packageVersion,projectId'||!reportContextId(input.projectId)||!reportContextId(input.packageId)||!Number.isSafeInteger(input.packageVersion)||input.packageVersion<1||! /^[a-f0-9]{64}$/.test(input.inputHash)||! /^[a-f0-9]{64}$/.test(input.modelHash))throw Error('REPORT_CERTIFICATION_REQUEST_INVALID');
  const context=await deps.read(token,input.projectId,input.packageId);
  if(!context.currentSourceMatchesSnapshot||context.packageVersion!==input.packageVersion||context.inputHash!==input.inputHash||context.modelHash!==input.modelHash)throw Error('REPORT_CERTIFICATION_REVIEW_STALE');
  const grant=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'GENERATE_REPORT'});
  if(!grant.allowed||grant.projectId!==input.projectId||!grant.actor.institutionalUserId)throw Error('REPORT_CERTIFICATION_REQUEST_DENIED');
  const fresh=async()=>{
   const access=await deps.authorize({sessionToken:token,projectId:input.projectId,action:'GENERATE_REPORT'});
   if(!access.allowed||access.projectId!==input.projectId||access.actor.institutionalUserId!==grant.actor.institutionalUserId)throw Error('REPORT_CERTIFICATION_REQUEST_DENIED');
   const source=await deps.resolve({sessionToken:token,projectId:input.projectId,includeNativeReviewSources:true});
   if(source.projectId!==input.projectId||source.action!=='GENERATE_REPORT'||source.actor.uid!==`user:${grant.actor.institutionalUserId}`)throw Error('REPORT_CERTIFICATION_REQUEST_DENIED');
   return source.sourceFingerprint;
  };
  const result=await deps.decide('REQUEST_CERTIFICATION',{
   institutionalReportInput:context.institutionalReportInput,institutionalDocumentModel:context.institutionalDocumentModel,
   documentArtifactReference:context.documentArtifactReference,documentArtifactHash:context.documentArtifactHash,
  },grant.actor,input.projectId,undefined,fresh);
  if(result.status!=='PENDING_CERTIFICATION'||result.projectId!==input.projectId||result.published!==false)throw Error('REPORT_CERTIFICATION_REQUEST_UNCONFIRMED');
  return {status:'PENDING_CERTIFICATION' as const,projectId:input.projectId,packageId:input.packageId,certificationId:result.certificationId,certified:false,published:false};
 }};
}
