import {randomUUID} from 'crypto';
import {logPlanFailure,type PlanStage} from '@/modules/incidence-analysis/diagnostics';
import { analysisOwner, analysisFailure, reply, requireSameOrigin, readAnalysisJson } from '@/modules/incidence-analysis/http';
import { appendPlan, changeAnalysis, readAnalysis,readPreparedSnapshot } from '@/modules/incidence-analysis/repository';
import { generateAnalysisPlan } from '@/modules/incidence-analysis/planner';
import { AnalysisError, assertCurrentPlan, assertPlanReady } from '@/modules/incidence-analysis/model';
import {prepareAnalysisSources} from '@/modules/incidence-analysis/preparation';
import {assertExecutionFeasible} from '@/modules/incidence-analysis/mining';
import {availableDelivery} from '@/modules/incidence-analysis/availableDelivery';
import {prepareBatchedPlanningContext} from '@/modules/incidence-analysis/contextBatches';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const reference=randomUUID(),started=Date.now();let stage:PlanStage='ORIGIN';
  try {
    requireSameOrigin(request);stage='SESSION';
    const { id } = await context.params;
    const owner = await analysisOwner();stage='READ_ANALYSIS';const body = await readAnalysisJson(request);
    const record = await readAnalysis(owner, id);
    if (body.revision !== record.revision) throw new AnalysisError('REVISION_CONFLICT', 409);
    if(body.action==='available-delivery'){
      const candidate=assertCurrentPlan(record);
      if(candidate.id!==body.planId||!candidate.execution||!candidate.snapshotId||!candidate.snapshotSha256)throw new AnalysisError('PLAN_OUTDATED',409);
      const prepared=await readPreparedSnapshot(owner,id,candidate.snapshotId,candidate.snapshotSha256);
      const spec=availableDelivery(record.input,prepared,candidate.execution);
      const notice='Entrega con los resultados disponibles. Los anexos inviables se omiten y sus motivos se documentan en el informe.\n'+(spec.omittedProducts||[]).map(p=>p.kind+': '+p.reason).join('\n');
      return reply({analysis:await appendPlan(owner,record,candidate.text+'\n\n'+notice,record.input.reviewComment,candidate.model,{prepared,spec})});
    }
    if (body.action === 'validate') {stage='VALIDATE_PLAN';
      const candidate=assertCurrentPlan(record);
      if(!candidate.execution||!candidate.snapshotId||!candidate.snapshotSha256)throw new AnalysisError('EXECUTABLE_PLAN_REQUIRED',409);
      const prepared=await readPreparedSnapshot(owner,id,candidate.snapshotId,candidate.snapshotSha256);
      assertExecutionFeasible(prepared,candidate.execution);
      return reply({ analysis: await changeAnalysis(owner, id, body.revision, async current => {
        assertPlanReady(current.input);
        const plan = assertCurrentPlan(current);
        if (plan.id !== body.planId) throw new AnalysisError('PLAN_OUTDATED', 409);
        if (plan.validatedAt) return current;
        return { ...current, status: 'VALIDATED', plans: current.plans.map(p => p.id === plan.id ? { ...p, validatedAt: new Date().toISOString() } : p) };
      }) });
    }
    if (body.action !== 'generate' || typeof body.feedback !== 'string' || body.feedback.length > 12000) throw new AnalysisError('INVALID_INPUT');
    if (body.feedback !== record.input.reviewComment) throw new AnalysisError('INVALID_INPUT');
    stage='PREPARE_SOURCES';const prepared=await prepareAnalysisSources(owner,record);
    const reading=await prepareBatchedPlanningContext(owner,record,prepared);
    if(reading.pending)return reply({pending:true,progress:{completed:reading.completed,total:reading.total},message:'Lectura completa por lotes en curso. Los avances quedan guardados; no se reducen las fuentes.'},202);
    stage='GENERATE_PLAN';const result = await generateAnalysisPlan(record, record.input.reviewComment,prepared);
    stage='STORE_PLAN';return reply({ analysis: await appendPlan(owner, record, result.text, record.input.reviewComment, result.model,{prepared,spec:result.execution,generationAttempts:result.generationAttempts}) });
  } catch (e) {
    const response=analysisFailure(e);
    if(response.status>=500){logPlanFailure(e,stage,reference,Date.now()-started);response.headers.set('X-Incidence-Reference',reference);}
    return response;
  }
}
