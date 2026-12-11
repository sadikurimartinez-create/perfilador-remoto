import { analysisOwner, analysisFailure, reply, requireSameOrigin, readAnalysisJson } from '@/modules/incidence-analysis/http';
import { readAnalysis, saveInput,deleteAnalysis } from '@/modules/incidence-analysis/repository';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try { const { id } = await context.params; return reply({ analysis: await readAnalysis(await analysisOwner(), id) }); }
  catch (e) { return analysisFailure(e); }
}
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await context.params;
    const owner = await analysisOwner();
    const body = await readAnalysisJson(request);
    return reply({ analysis: await saveInput(owner, id, body.revision, body.input) });
  } catch (e) { return analysisFailure(e); }
}
export async function DELETE(request:Request,context:{params:Promise<{id:string}>}){
  try{
    requireSameOrigin(request);
    const { id } = await context.params;
    const owner=await analysisOwner(),body=await readAnalysisJson(request);
    await deleteAnalysis(owner,id,body.revision);
    return reply({deleted:true});
  }catch(e){return analysisFailure(e);}
}
