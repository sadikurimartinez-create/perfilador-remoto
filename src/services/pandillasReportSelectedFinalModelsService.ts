import 'server-only';
import {createHash} from 'crypto';
import {createPandillasReportSelectedFinalContentService} from './pandillasReportSelectedFinalContentService';
import {assessReportReadiness} from '@/utils/reportReadyGovernance';
import {rebuildSelectedInstitutionalModels} from '@/utils/pandillasSelectedInstitutionalModels';
/** Rebuilds selected models locally through the existing institutional engines.
 * No project-wide derived prose, maps, certification, provider calls or writes. */
export function createPandillasReportSelectedFinalModelsService(overrides:Partial<{
 content:Pick<ReturnType<typeof createPandillasReportSelectedFinalContentService>,'prepare'>;
}>={}){
 const content=overrides.content??createPandillasReportSelectedFinalContentService();
 return {async prepare(token:unknown,projectId:string,version:number,actorId:string,assessment:Parameters<typeof content.prepare>[4],analysisIds:string[]=[],generatedAt?:string){try{
  if(generatedAt!==undefined&&!Number.isFinite(Date.parse(generatedAt)))throw Error();
  const selected=await content.prepare(token,projectId,version,actorId,assessment,analysisIds);
  if(selected.schemaVersion!=='PANDILLAS_SELECTED_FINAL_CONTENT_V1'||selected.projectId!==projectId||selected.draftVersion!==version
   ||selected.scope!=='SELECTED_EXISTING_FINAL_INPUTS_ONLY'||selected.newAdmissionsCreated!==0||selected.canGenerate!==false
   ||selected.certified!==false||selected.published!==false||selected.reportContext.projectId!==projectId)throw Error();
  const context=selected.reportContext;
  if(!context.canonicalGeography?.geographyId||context.canonicalHypothesis?.projectId!==projectId
   ||context.canonicalHypothesis.geographyId!==context.canonicalGeography.geographyId)throw Error();
  const evidenceIds=new Set(selected.evidence.flatMap(r=>[r.id,r.evidenceId].filter(Boolean))),findingIds=new Set(selected.findings.map(r=>r.findingId));
  for(const key of ['supportingEvidenceIds','contradictingEvidenceIds'] as const){const refs=context.canonicalHypothesis[key];if(!Array.isArray(refs)||refs.some((id:unknown)=>!evidenceIds.has(id)))throw Error('REPORT_SELECTED_HYPOTHESIS_SUPPORT_OUTSIDE_SELECTION');}
  for(const key of ['supportingFindingIds','contradictingFindingIds'] as const){const refs=context.canonicalHypothesis[key];if(!Array.isArray(refs)||refs.some((id:unknown)=>!findingIds.has(id)))throw Error('REPORT_SELECTED_HYPOTHESIS_SUPPORT_OUTSIDE_SELECTION');}
  const payload={projectId,id:projectId,...(context.documentGovernance?{documentGovernance:structuredClone(context.documentGovernance),classification:context.documentGovernance.classification,clasificacion:context.documentGovernance.classification}:{}),canonicalGeography:structuredClone(context.canonicalGeography),canonicalHypothesis:structuredClone(context.canonicalHypothesis),
   evidence:structuredClone(selected.evidence),findings:structuredClone(selected.findings),analyses:structuredClone(selected.analyses)};
  const readiness=assessReportReadiness(payload,{assessedAt:generatedAt});
  await selected.revalidate();
  if(!readiness.readyForInstitutionalReport)return {status:'BLOCKED' as const,projectId,draftVersion:version,readiness,canGenerate:false as const};
  const models=rebuildSelectedInstitutionalModels(payload,context.projectName,generatedAt??new Date().toISOString(),context.numeroExpediente);
  const authority=selected.sourceAuthority;
  if(authority?.action!=='GENERATE_REPORT'||authority.actor?.uid!==`user:${actorId}`||!/^sha256:[a-f0-9]{64}$/.test(authority.sourceFingerprint))throw Error();
  const selectedSource={projectId,project:{...payload,nombre:context.projectName,numeroExpediente:context.numeroExpediente},actor:structuredClone(authority.actor),action:'GENERATE_REPORT' as const,
   sourceFingerprint:'sha256:'+createHash('sha256').update(JSON.stringify([authority.sourceFingerprint,selected.scope,selected.contentFingerprint])).digest('hex'),
   reportScope:{kind:selected.scope,draftVersion:version,contentFingerprint:selected.contentFingerprint,originalSourceFingerprint:authority.sourceFingerprint}};
  await selected.revalidate();
  return {status:'SELECTED_MODELS_BUILT' as const,projectId,draftVersion:version,scope:selected.scope,contentFingerprint:selected.contentFingerprint,
   models,selectedSource,revalidate:selected.revalidate,canGenerate:false as const,certified:false as const,published:false as const};
 }catch(cause){const error=Error('REPORT_SELECTED_FINAL_MODELS_UNAVAILABLE');Object.defineProperty(error,'cause',{value:cause,enumerable:false});throw error;}}};
}
