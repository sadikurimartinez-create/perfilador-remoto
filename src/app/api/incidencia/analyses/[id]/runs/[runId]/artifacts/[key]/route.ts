import {privateDownload} from '@/modules/incidence-analysis/downloadResponse';
import {analysisOwner,analysisFailure} from '@/modules/incidence-analysis/http';
import {readAnalysisArtifact} from '@/modules/incidence-analysis/runs';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,context:{params:Promise<{id:string;runId:string;key:string}>}){try{
  const { id, runId, key } = await context.params;
  const a=await readAnalysisArtifact(await analysisOwner(),id,runId,key);
  return privateDownload(request,a);
}catch(e){return analysisFailure(e);}}
