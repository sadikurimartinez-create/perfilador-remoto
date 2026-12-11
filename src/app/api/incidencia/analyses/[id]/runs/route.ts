import {randomUUID} from 'crypto';
import {analysisOwner,analysisFailure,reply,requireSameOrigin,readAnalysisJson} from '@/modules/incidence-analysis/http';
import {listAnalysisRuns,runValidatedAnalysis} from '@/modules/incidence-analysis/runs';
import {safeFailureDetails} from '@/modules/incidence-analysis/diagnostics';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
export async function GET(_:Request,context:{params:Promise<{id:string}>}){try{const { id } = await context.params;return reply({runs:await listAnalysisRuns(await analysisOwner(),id)});}catch(e){return analysisFailure(e);}}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const reference=randomUUID(),started=Date.now();let stage='ORIGIN';
 try{requireSameOrigin(request);stage='SESSION';const { id } = await context.params;const owner=await analysisOwner(),body=await readAnalysisJson(request);
  const governance=await createDocumentGovernanceService().read('Min',id,owner,body.documentRequestId);
  stage='GENERATE_PRODUCTS';const result=await runValidatedAnalysis(owner,id,body.revision,body.refresh===true,governance);
  stage='READ_PRODUCTS';return reply({...result,runs:await listAnalysisRuns(owner,id)});
 }catch(error){const response=analysisFailure(error);if(response.status>=500){console.error(JSON.stringify({event:'INCIDENCE_PRODUCTS_FAILURE',stage,reference,elapsedMs:Date.now()-started,...safeFailureDetails(error)}));response.headers.set('X-Incidence-Reference',reference);}return response;}
}
