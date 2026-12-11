import 'server-only';
import {createPandillasReportExecutionContext} from './pandillasReportExecutionContext';
import {createPandillasReportPreparationService} from './pandillasReportPreparationService';
import {parseReportPreparationView} from '@/modules/pandillas/pandillasReportPreparationContract';
import {createPandillasLimitedTrialService} from './pandillasLimitedTrialService';
import type {ReportAcquisitionScope} from './pandillasReportAcquisitionCoordinator';

/** Default production resolver. Context integrity and preparation are real server
 * reads. READY is confined to the explicit, revocable one-source INEGI trial. */
export function createPandillasReportExecutionResolver(overrides:Partial<{
 contexts:ReturnType<typeof createPandillasReportExecutionContext>;
 preparation:ReturnType<typeof createPandillasReportPreparationService>;
 trials:ReturnType<typeof createPandillasLimitedTrialService>;
}>={}){
 const deps={contexts:createPandillasReportExecutionContext(),preparation:createPandillasReportPreparationService(),trials:createPandillasLimitedTrialService(),...overrides};
 const service={async resolve(token:unknown,projectId:string,version:number){
  const context=await deps.contexts.read(token,projectId,version);
  const preparation=parseReportPreparationView(await deps.preparation.prepare(token,projectId,version),projectId,version);
  if(JSON.stringify(context.selectedGangIds)!==JSON.stringify(preparation.selectedGangIds))throw Error('REPORT_EXECUTION_CONTEXT_CONFLICT');
  await deps.contexts.revalidate(token,projectId,version,context.contextFingerprint);
  const trialBlockers=new Set(['TERRITORY_VISUAL_ONLY','TERRITORY_GEOMETRY_REVIEW_REQUIRED','TERRITORY_SOURCE_NOT_ADMITTED','EXECUTION_NOT_ACTIVATED']);
  if(preparation.blockers.every(b=>trialBlockers.has(b.code))){
   const scope=await deps.trials.resolve(token,context);
   await deps.contexts.revalidate(token,projectId,version,context.contextFingerprint);
   if(scope)return {status:'READY' as const,scope};
  }
  return {status:'BLOCKED' as const,preparation};
 },async revalidate(token:unknown,scope:ReportAcquisitionScope){
  // Current context already rechecks READ/WRITE and every source custody. Do not
  // rebuild the general preparation or redownload the full catalogue at each step.
  const context=await deps.contexts.read(token,scope.projectId,scope.draftVersion);
  const current=await deps.trials.resolve(token,context);
  await deps.contexts.revalidate(token,scope.projectId,scope.draftVersion,context.contextFingerprint);
  if(!current||JSON.stringify(current)!==JSON.stringify(scope))throw Error('REPORT_TRIAL_CONTEXT_CONFLICT');
 }};
 return service;
}
