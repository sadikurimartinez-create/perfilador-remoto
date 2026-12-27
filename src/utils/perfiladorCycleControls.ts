import type { DeliveryMode, FeedbackEvaluation, IntelligenceCycle, DeliveryControl, ImpactObservation } from '@/types/perfiladorIntelligenceCycle';
export class CycleFieldError extends Error {
    constructor(readonly field: string, message: string) { super(message); }
}
export function fieldError(field: string, message: string): never { throw new CycleFieldError(field, message); }
export function requiredText(v: unknown, field: string, min = 1, max = 2000): string {
    if (typeof v !== 'string' || v.trim().length < min || v.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v))
        fieldError(field, `Completa este campo (${min}–${max} caracteres).`);
    return (v as string).trim();
}
export function exactCycleInput(v: any, keys: string[]) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).sort().join('|') !== [...keys].sort().join('|'))
        fieldError('request', 'La solicitud contiene campos inválidos. Actualiza el panel.');
}
export function aggregateHandling(codes: number[]): number { const unique = [...new Set(codes)]; return unique.includes(5) ? 5 : unique.length === 1 ? unique[0] : 4; }
export function inheritHandling(codes: number[], requested: number, mode: DeliveryMode, role: string, conditions: string, sanitizationApproved = false) {
    if (!Number.isInteger(requested) || requested < 1 || requested > 5)
        fieldError('handlingCode', 'Selecciona un código de manejo de 1 a 5.');
    if (codes.some(c => !Number.isInteger(c) || c < 1 || c > 5))
        fieldError('handlingCode', 'Una fuente no tiene un manejo válido. Revisa su evaluación.');
    if (mode === 'TECHNICAL' && requested !== 4 && requested !== 5)
        fieldError('handlingCode', 'El respaldo técnico se reserva a custodia interna (4 o 5).');
    if (mode === 'SANITIZED' && (requested !== 2 || !sanitizationApproved))
        fieldError('sanitization', 'La versión interinstitucional exige manejo 2 y revisión expresa del extracto exacto.');
    if (mode !== 'SANITIZED' && ((codes.includes(1) && requested === 2) || (codes.includes(2) && requested === 1)))
        fieldError('handlingCode', 'Los manejos 1 y 2 tienen audiencias distintas. Conserva el origen o restringe a custodia interna.');
    if (mode !== 'SANITIZED' && codes.some(c => c === 4) && ![4, 5].includes(requested))
        fieldError('handlingCode', 'El producto hereda el manejo 4 de sus fuentes.');
    if (mode !== 'SANITIZED' && codes.some(c => c === 3) && ![3, 4, 5].includes(requested))
        fieldError('handlingCode', 'No se puede ampliar la audiencia del manejo 3.');
    if (codes.includes(5) || requested === 5) {
        if (role !== 'SUPER_ADMIN')
            fieldError('handlingCode', 'El manejo condicionado requiere autorización del titular con rol Super Admin.');
        requiredText(conditions, 'conditions', 20);
    }
}
export function cycleRecommendations(cycle: IntelligenceCycle) { return Object.entries(cycle.analysis?.output.recomendaciones ?? {}).flatMap(([group, rows]) => rows.map((r, i) => ({ id: group + '-' + i, group, ...r }))); }
export function cycleGaps(cycle: IntelligenceCycle) { return (cycle.analysis?.output.brechas_verificacion ?? []).map((r, i) => ({ id: 'gap-' + i, ...r })); }
function day(v: unknown, field: string) {
    const s = requiredText(v, field, 10, 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) !== s)
        fieldError(field, 'Indica una fecha válida.');
    return s;
}
export function assessDeclaredImpact(v: ImpactObservation, deliveryAt: string, now: string) {
    if (![15, 30, 60].includes(v.days))
        fieldError('impact.days', 'Selecciona un corte de 15, 30 o 60 días.');
    const localDate = (iso: string) => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso)), part = (key: string) => parts.find(p => p.type === key)!.value; return part('year') + '-' + part('month') + '-' + part('day'); };
    const observed = day(v.observedOn, 'impact.observedOn'), today = localDate(now), deliveryDate = localDate(deliveryAt);
    if (observed > today || Date.parse(now) - Date.parse(deliveryAt) < v.days * 86400000 || Date.parse(observed) - Date.parse(deliveryDate) < v.days * 86400000)
        fieldError('impact.observedOn', 'Todavía no se cumple el corte o la fecha es futura. Registra seguimiento sin inventar un impacto.');
    requiredText(v.unit, 'impact.unit');
    requiredText(v.displacement, 'impact.displacement', 10);
    requiredText(v.limitations, 'impact.limitations', 10);
    for (const [key, p] of Object.entries({ baseline: v.baseline, followup: v.followup })) {
        day(p.from, 'impact.' + key + '.from');
        day(p.to, 'impact.' + key + '.to');
        if (p.to < p.from || p.to > observed || !Number.isFinite(p.value) || p.value < 0)
            fieldError('impact.' + key, 'Revisa fechas y valor; no se admiten negativos ni fechas futuras.');
        requiredText(p.sourceRef, 'impact.' + key + '.sourceRef');
    }
    if (v.baseline.to >= deliveryDate)
        fieldError('impact.baseline.to', 'La línea base debe terminar antes de la entrega evaluada.');
    if (v.followup.from < deliveryDate)
        fieldError('impact.followup.from', 'El periodo posterior debe comenzar después de la entrega evaluada.');
    if (v.baseline.to >= v.followup.from)
        fieldError('impact.followup.from', 'Los periodos de comparación no deben superponerse.');
    const comparable = v.sameScope === true && v.coverageComparable === true && (Date.parse(v.baseline.to) - Date.parse(v.baseline.from) === (Date.parse(v.followup.to) - Date.parse(v.followup.from)));
    const change = comparable ? v.followup.value - v.baseline.value : null;
    return { comparable, absoluteChange: change, percentChange: comparable && v.baseline.value > 0 ? 100 * change! / v.baseline.value : null, causalAttribution: false as const, basis: 'ANALYST_DECLARED_WITH_DOCUMENT_REFERENCES' as const };
}
export function validateFeedback(input: Omit<FeedbackEvaluation, 'schema' | 'id' | 'projectId' | 'cycleId' | 'actor' | 'at' | 'impactResult'|'releaseBasis'>, cycle: IntelligenceCycle, delivery: DeliveryControl, evidenceIds: Set<string>, now: string,releasedAt?:string) {
    if (cycle.state !== 'EN_SEGUIMIENTO' || delivery.cycleId !== cycle.id || delivery.status !== 'AUTHORIZED')
        fieldError('cycle', 'El seguimiento requiere una entrega autorizada vigente de este ciclo.');
    if (!['YES', 'PARTIAL', 'NO'].includes(input.answersObjective))
        fieldError('answersObjective', 'Indica si respondió al objetivo.');
    if (!['ON_TIME', 'LATE'].includes(input.timeliness))
        fieldError('timeliness', 'Indica si llegó oportunamente.');
    if (![1, 2, 3, 4, 5].includes(input.clarity))
        fieldError('clarity', 'Evalúa la claridad de 1 a 5.');
    const actions = cycleRecommendations(cycle), gaps = cycleGaps(cycle);
    if (!Array.isArray(input.actions) || input.actions.length !== actions.length || new Set(input.actions.map(a => a.id)).size !== actions.length)
        fieldError('actions', 'Registra una decisión por cada recomendación.');
    for (const a of input.actions) {
        exactCycleInput(a, ['id', 'status', 'reason', 'evidenceRefs']);
        if (!actions.some(r => r.id === a.id) || !['EXECUTED', 'IN_PROGRESS', 'MODIFIED', 'NOT_ADOPTED'].includes(a.status))
            fieldError('actions', 'La recomendación o su estado no corresponde a esta edición.');
        requiredText(a.reason, 'actions.' + a.id + '.reason', 10);
        if (!Array.isArray(a.evidenceRefs) || a.evidenceRefs.some(id => !evidenceIds.has(id)) || a.status === 'EXECUTED' && !a.evidenceRefs.length)
            fieldError('actions.' + a.id + '.evidenceRefs', 'Vincula la evidencia guardada que respalda la ejecución.');
    }
    if (!Array.isArray(input.gaps) || input.gaps.length !== gaps.length || new Set(input.gaps.map(g => g.id)).size !== gaps.length)
        fieldError('gaps', 'Revisa cada brecha de esta edición.');
    for (const g of input.gaps) {
        exactCycleInput(g, ['id', 'result', 'observation', 'evidenceRefs']);
        if (!gaps.some(r => r.id === g.id) || !['CONFIRMED', 'REFUTED', 'OPEN'].includes(g.result))
            fieldError('gaps', 'La brecha no corresponde a esta edición.');
        requiredText(g.observation, 'gaps.' + g.id + '.observation', 10);
        if (!Array.isArray(g.evidenceRefs) || g.evidenceRefs.some(id => !evidenceIds.has(id)) || g.result !== 'OPEN' && !g.evidenceRefs.length)
            fieldError('gaps.' + g.id + '.evidenceRefs', 'La confirmación o refutación necesita evidencia guardada.');
    }
    if (!['FOLLOW_UP', 'CLOSE', 'NEW_CYCLE', 'ESCALATE'].includes(input.continuity))
        fieldError('continuity', 'Selecciona cómo continuará el ciclo.');
    requiredText(input.lessons, 'lessons', 10);
    if (input.impact) {
        exactCycleInput(input.impact, ['days', 'observedOn', 'unit', 'baseline', 'followup', 'sameScope', 'coverageComparable', 'displacement', 'limitations']);
        for (const key of ['baseline', 'followup'] as const) {
            exactCycleInput(input.impact[key], ['from', 'to', 'value', 'sourceRef']);
            if (!evidenceIds.has(input.impact[key].sourceRef))
                fieldError('impact.' + key + '.sourceRef', 'Selecciona un soporte que exista en este expediente.');
        }
    }
    return input.impact ? assessDeclaredImpact(input.impact, releasedAt??delivery.authorizedAt, now) : null;
}
/** Denominators and unknowns stay visible; no causal effectiveness score. */
export function feedbackIndicators(allRows: FeedbackEvaluation[]) { const rows = [...new Map([...allRows].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)).map(r => [r.cycleId, r])).values()]; const actions = rows.flatMap(r => r.actions), gaps = rows.flatMap(r => r.gaps); return { evaluatedCycles: new Set(rows.map(r => r.cycleId)).size, evaluations: allRows.length, actionability: rows.length ? rows.filter(r => r.actions.some(a => a.status !== 'NOT_ADOPTED')).length / rows.length : null, gapClosure: gaps.length ? gaps.filter(g => g.result !== 'OPEN').length / gaps.length : null, averageClarity: rows.length ? rows.reduce((s, r) => s + r.clarity, 0) / rows.length : null, onTime: rows.length ? rows.filter(r => r.timeliness === 'ON_TIME').length / rows.length : null, executedActions: actions.filter(a => a.status === 'EXECUTED').length, comparableImpactCuts: allRows.filter(r => r.impactResult?.comparable).length, causalEffectEstablished: false }; }
