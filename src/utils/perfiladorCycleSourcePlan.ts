import type { IntelligenceTasking, TaskingPayload } from '@/types/intelligenceTasking';
import { cycleHash } from './perfiladorAnalyticalBridge';
import { taskingFieldErrors, validateTaskingWithFields } from './taskingFieldValidation';
import { exactCycleInput, fieldError } from './perfiladorCycleControls';
/** Human-confirmed plan for a new analytical cycle; never changes the original tasking or case state. */
export function cycleSourcePlan(base: IntelligenceTasking, plans: TaskingPayload['collection_plan'], cycleId: string, actor: string, at: string) {
    if (!Array.isArray(plans) || !plans.length || plans.length > 8)
        fieldError('sourcePlan', 'Selecciona al menos una fuente para este ciclo.');
    for (const p of plans)
        exactCycleInput(p, ['source', 'priority', 'question', 'expected_evidence', 'limitations', 'uses_confirmed_tasking_filters']);
    const payload = { ...base.payload, collection_plan: plans };
    const errors = taskingFieldErrors(payload, new Date(at));
    const first = Object.keys(errors)[0];
    if (first)
        fieldError(first.replace(/^collection_plan/, 'sourcePlan'), errors[first]);
    validateTaskingWithFields(payload, new Date(at));
    const body = { ...base, schema: 'INTELLIGENCE_TASKING_PROFILE_V2' as const, id: 'tasking-v' + (base.version + 1), tasking_id: 'task-cycle-' + cycleId + '-v' + (base.version + 1), version: base.version + 1, previous_version_ref: base.id, authored_by: actor, confirmed_by: actor, confirmed_at: at, payload, confirmation_sha256: cycleHash({ payload, bindings: base.bindings, actor }) };
    const { content_sha256: previousHash, ...canonical } = body;
    const tasking = { ...canonical, content_sha256: cycleHash(canonical) };
    return { schema: 'PERFILADOR_CYCLE_SOURCE_PLAN_V1' as const, projectId: base.project_id, cycleId, baseTaskingHash: base.content_sha256, tasking };
}
