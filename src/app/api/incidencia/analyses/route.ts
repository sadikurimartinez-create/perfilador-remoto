import { analysisOwner, analysisFailure, reply, requireSameOrigin } from '@/modules/incidence-analysis/http';
import { createAnalysis, listAnalyses } from '@/modules/incidence-analysis/repository';
import {createDocumentGovernanceService} from '@/services/documentGovernanceService';
import {getPool} from '@/lib/db';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try { return reply({ analyses: await listAnalyses(await analysisOwner(), new URL(request.url).searchParams.get('search') || '') }); }
  catch (e) { return analysisFailure(e); }
}
export async function POST(request: Request) {
  try { requireSameOrigin(request);const owner=await analysisOwner(),analysis=await createAnalysis(owner),identity=await createDocumentGovernanceService().reserve({module:'Min',scopeId:analysis.id,authorId:owner});await getPool().query('UPDATE public.incidence_analysis_processes SET registration=$3 WHERE id=$1 AND owner_id=$2',[analysis.id,owner,identity.folio]);return reply({analysis:{...analysis,registration:identity.folio}},201); }
  catch (e) { return analysisFailure(e); }
}
