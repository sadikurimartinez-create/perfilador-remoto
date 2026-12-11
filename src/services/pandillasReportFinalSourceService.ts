import 'server-only';
import {resolveAuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {buildInstitutionalReportInput} from '@/utils/institutionalReportPublicationContract';
import {assessReportReadiness} from '@/utils/reportReadyGovernance';
import {reportContextId,reportDraftFieldsKey} from '@/modules/pandillas/pandillasReportDraftContract';

/** Server-only bridge for the existing whole-project institutional generator.
 * Draft selections/proposals are never merged into authorized source records.
 * This does not implement admission or claim that a draft selection is final. */
export function createPandillasReportFinalSourceService(overrides:Partial<{
 resolve:typeof resolveAuthorizedInstitutionalReportSource;
 drafts:Pick<ReturnType<typeof createPandillasReportDraftService>,'read'>;
}>={}){
 const resolve=overrides.resolve??resolveAuthorizedInstitutionalReportSource,drafts=overrides.drafts??createPandillasReportDraftService();
 return {async prepare(token:unknown,projectId:string,version:number,actorId:string,options?:{includeNativeReviewSources?:boolean}){try{
  if(!reportContextId(projectId)||!reportContextId(actorId)||!Number.isSafeInteger(version)||version<1)throw Error();
  const draft=await drafts.read(token,projectId,actorId);
  if(!draft||draft.projectId!==projectId||draft.version!==version)throw Error();
  const key=reportDraftFieldsKey(draft.plan,draft.selectedGangIds);
  const check=(source:Awaited<ReturnType<typeof resolve>>)=>{
   if(source.projectId!==projectId||source.project.id!==projectId||source.actor.uid!==`user:${actorId}`||source.action!=='GENERATE_REPORT'
    ||!/^sha256:[a-f0-9]{64}$/.test(source.sourceFingerprint))throw Error();
  };
  const request={projectId,sessionToken:token,...(options?.includeNativeReviewSources===true?{includeNativeReviewSources:true}:{})};
  const source=await resolve(request);check(source);
  const originalFingerprint=source.sourceFingerprint,originalProject=JSON.stringify(source.project),originalNative=JSON.stringify(source.nativeReviewSources??null);
  const detached=structuredClone(source);
  const payload={...structuredClone(source.project),projectId};
  const readiness=assessReportReadiness(payload);
  const revalidate=async()=>{
   const fresh=await resolve(request);check(fresh);
   const current=await drafts.read(token,projectId,actorId);
   if(fresh.sourceFingerprint!==originalFingerprint||JSON.stringify(fresh.project)!==originalProject||JSON.stringify(fresh.nativeReviewSources??null)!==originalNative
    ||!current||current.projectId!==projectId||current.version!==version||reportDraftFieldsKey(current.plan,current.selectedGangIds)!==key)throw Error('REPORT_FINAL_SOURCE_UNAVAILABLE');
   return fresh;
  };
  if(!readiness.readyForInstitutionalReport){await revalidate();return {status:'BLOCKED' as const,scope:'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS' as const,
   projectId,draftVersion:version,readiness,publicationAllowed:false as const};}
  const input=buildInstitutionalReportInput(payload);
  if(input.projectId!==projectId||!input.reportReadyAssessment.readyForInstitutionalReport||input.certified!==false||input.published!==false)throw Error();
  await revalidate();
  // Kept on the server. Consumers must revalidate again before materialization
  // and persistence; neither source nor input is a public response DTO.
  return {status:'BOUND_FOR_GOVERNED_GENERATION' as const,scope:'AUTHORIZED_PROJECT_ALL_ADMITTED_INPUTS' as const,projectId,draftVersion:version,
   source:detached,input,readiness,publicationAllowed:false as const,revalidate};
 }catch{throw Error('REPORT_FINAL_SOURCE_UNAVAILABLE');}}};
}
