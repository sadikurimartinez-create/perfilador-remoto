import 'server-only';
import {createPandillasReportSelectedFinalModelsService} from './pandillasReportSelectedFinalModelsService';
import {rebuildAuthorizedInstitutionalPackage} from './institutionalReportPackageService';
import type {AuthorizedInstitutionalReportSource} from './institutionalReportSourceService';
import {serverDocumentEmblems} from './documentPresentationAssets';
/** Produces the selected files through existing renderers. Caller must supply
 * authorized visual materialization. Does not persist, certify or publish. */
export function createPandillasReportSelectedFinalPackageService(deps:{
 models:Pick<ReturnType<typeof createPandillasReportSelectedFinalModelsService>,'prepare'>;
 visuals:(models:any,generatedAt:string,source:AuthorizedInstitutionalReportSource)=>Promise<any>;
 now?:()=>string;
}){
 return {async prepare(...args:Parameters<typeof deps.models.prepare>){try{
  if(!deps.visuals)throw Error();
  const generatedAt=deps.now?.()??new Date().toISOString();
  if(args[6]!==undefined&&args[6]!==generatedAt)throw Error();
  const prepared=await deps.models.prepare(args[0],args[1],args[2],args[3],args[4],args[5],generatedAt);
  if(prepared.status==='BLOCKED')return prepared;
  await prepared.revalidate();
  const source=prepared.selectedSource;
  const scopedSnapshot=JSON.stringify(source);
  const revalidate=async()=>{await prepared.revalidate();if(JSON.stringify(source)!==scopedSnapshot)throw Error('REPORT_SELECTED_SOURCE_CHANGED');return JSON.parse(scopedSnapshot) as typeof source;};
  const packageInput=await rebuildAuthorizedInstitutionalPackage(source,{now:()=>generatedAt,...(source.project.documentGovernance?{documentEmblems:await serverDocumentEmblems(source.project.documentGovernance.module,source.project.documentGovernance.classification)}:{}),
   models:async()=>({...prepared.models,projectId:source.projectId,generatedAt,numeroExpediente:source.project.numeroExpediente}),
   visuals:(models,at)=>deps.visuals(models,at,source)});
  await prepared.revalidate();
  return {status:'SELECTED_FILES_GENERATED_NOT_STORED' as const,projectId:prepared.projectId,draftVersion:prepared.draftVersion,
   scope:prepared.scope,contentFingerprint:prepared.contentFingerprint,packageInput,revalidate,
   certified:false as const,published:false as const,stored:false as const};
 }catch(cause){const error=Error('REPORT_SELECTED_FINAL_PACKAGE_UNAVAILABLE');Object.defineProperty(error,'cause',{value:cause,enumerable:false});throw error;}}};
}
