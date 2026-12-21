import { CLEAN_SCHEMA, CURATION_SOURCES, type CleanAnalyticalProfile, type CleanEvidence, type SiftingResult, type SourceEvaluation } from '@/types/sourceCuration';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { contractError, exact, reference, text, object } from './collectionCaptureContract';
import { isTaskingProfile, projectTaskingToWa, taskingAnalyticalProjection, taskingCanonical, validTaskingDate, validateTaskingPayload } from './intelligenceTasking';
import { curationGap } from './sourceCurationPipeline';
import { analyticalSiftingGate } from './analyticalSiftingGate';

/** Fail closed, recursively, including keys and structured fields; not a prose-only sanitizer. */
export function assertAnalyticalSafe(value: unknown, depth = 0): void {
  if (depth > 24) contractError();
  if (typeof value === 'string') {
    const normalized = value.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
    if (/[a-f0-9]{64}|(?:[A-Za-z]:[\\/])|(?:^|[\s"'])(?:\/(?:opt|var|home|tmp|etc|workspace)\/|(?:src|scripts|node_modules|artifacts)\/)|-----BEGIN|\bBearer\s|(?:access[_ -]?token|refresh[_ -]?token|private[_ -]?key|client[_ -]?secret|api[_ -]?key|password|cookie|authorization|wa5_hmac_secret)\s*[:=]|(?:raw_json|doc_b|original_text|stack_trace|storage_path|signed_url|source_fingerprint)/i.test(normalized)) contractError();
    return;
  }
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') { if (!Number.isFinite(value)) contractError(); return; }
  if (Array.isArray(value)) { if (value.length > 5000) contractError(); value.forEach(v => assertAnalyticalSafe(v, depth + 1)); return; }
  if (object(value)) {
    for (const key of Object.getOwnPropertyNames(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key) || !('value' in Object.getOwnPropertyDescriptor(value, key)!)) contractError();
      const normalizedKey = key.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
      if (/token|secret|password|credential|cookie|session|authorization|sha256|fingerprint|private.?key/i.test(normalizedKey)) contractError();
      assertAnalyticalSafe(key, depth + 1); assertAnalyticalSafe((value as Record<string, unknown>)[key], depth + 1);
    }
    if (Object.getOwnPropertySymbols(value).length) contractError(); return;
  }
  contractError();
}
export function assertCleanAnalyticalBundle(value: unknown): asserts value is CleanAnalyticalProfile {
  exact(value, ['schema', 'tasking', 'quantitative_summaries', 'curated_evidence', 'intelligence_gaps', 'technical_annex_ref']);
  if (value.schema !== CLEAN_SCHEMA || typeof value.technical_annex_ref !== 'string' || !/^analytical-annex:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.technical_annex_ref)) contractError();
  const t = value.tasking; exact(t, ['schema', 'tasking_id', 'version', 'question', 'decision_to_support', 'observation_period', 'cutoff_date', 'timezone', 'timezone_reason', 'critical_window', 'audience_destination', 'product_level', 'scope_tags', 'municipio_key', 'colonia', 'territorial_filter_origin', 'event_keywords', 'theme_not_applicable_reason', 'collection_plan', 'initial_hypotheses']);
  if (!isTaskingProfile(t.schema) || !Number.isSafeInteger(t.version) || t.version < 1) contractError(); reference(t.tasking_id);
  const payload = Object.fromEntries(Object.entries(t).filter(([key]) => !['schema', 'tasking_id', 'version'].includes(key))); validateTaskingPayload(payload,new Date(),t.schema);
  if (!Array.isArray(value.quantitative_summaries) || value.quantitative_summaries.length > 8 || !Array.isArray(value.curated_evidence) || value.curated_evidence.length > 5000 || !Array.isArray(value.intelligence_gaps) || value.intelligence_gaps.length > 10000) contractError();
  const sources = new Set<string>();
  for (const s of value.quantitative_summaries) {
    exact(s, ['source', 'acquired', 'admitted', 'excluded', 'coverage', 'acquisition_state']);
    if (!CURATION_SOURCES.includes(s.source) || sources.has(s.source) || !['COMPLETE', 'PARTIAL', 'UNKNOWN'].includes(s.coverage) || !['SUCCESS', 'NO_DATA', 'FAILED', 'NOT_CONFIGURED', 'UNAVAILABLE'].includes(s.acquisition_state)) contractError(); sources.add(s.source);
    for (const k of ['acquired', 'admitted', 'excluded']) if (!Number.isSafeInteger(s[k]) || s[k] < 0) contractError();
    if (s.acquired !== s.admitted + s.excluded || s.acquisition_state !== 'SUCCESS' && s.acquired !== 0) contractError();
  }
  const ids = new Set<string>();
  for (const e of value.curated_evidence) {
    exact(e, ['evidence_ref', 'source', 'source_label', 'source_class', 'summary', 'category', 'place_label', 'occurred_on', 'evaluation_ref', 'eval_code_4x4', 'source_reliability', 'information_validity', 'handling_code', 'review_state']);
    reference(e.evidence_ref); reference(e.evaluation_ref); ['source_label', 'source_class', 'summary', 'category'].forEach(k => text(e[k]));
    if (e.source === 'WA5' && e.source_class !== 'REPORTE_OPERATIVO_WA_NO_VALIDADO') contractError();
    if (e.place_label !== null) text(e.place_label);
    if (e.occurred_on !== null && (!validTaskingDate(e.occurred_on) || e.occurred_on > t.cutoff_date)) contractError();
    if (!sources.has(e.source) || ids.has(e.evidence_ref) || !['A', 'B', 'C', 'X'].includes(e.source_reliability) || ![1, 2, 3, 4].includes(e.information_validity) || e.eval_code_4x4 !== e.source_reliability + e.information_validity || ![1, 2, 3, 4, 5].includes(e.handling_code) || e.review_state !== 'REVIEWED') contractError(); ids.add(e.evidence_ref);
  }
  for (const s of value.quantitative_summaries) if (value.curated_evidence.filter((e: CleanEvidence) => e.source === s.source).length !== s.admitted) contractError();
  for (const g of value.intelligence_gaps) {
    exact(g, ['code', 'source', 'count', 'scope', 'consequence', 'verification', 'state']); reference(g.code);
    if (!CURATION_SOURCES.includes(g.source) || g.state !== 'OPEN' || g.count !== null && (!Number.isSafeInteger(g.count) || g.count < 0)) contractError();
    ['scope', 'consequence', 'verification'].forEach(k => text(g[k]));
  }
  assertAnalyticalSafe(value);
}
export function buildCleanAnalyticalBundle(tasking: IntelligenceTasking, gate: SiftingResult, annexRef: string): CleanAnalyticalProfile {
  exact(gate, ['schema', 'status', 'pipelines', 'gaps']);
  if (gate.schema !== 'ANALYTICAL_SIFTING_GATE_V1' || analyticalSiftingGate(gate.pipelines, gate.gaps).status !== gate.status) contractError();
  const binding = { tasking_id: tasking.tasking_id, tasking_version: tasking.version, tasking_sha256: tasking.content_sha256, geography_ref: tasking.bindings.geography_id, geography_revision: tasking.bindings.geography_revision, contextual_area_ref: tasking.bindings.contextual_area_ref };
  for (const p of gate.pipelines) if (p.capture.project_id !== tasking.project_id || !tasking.payload.collection_plan.some(item => item.source === p.capture.source_kind) || taskingCanonical(p.capture.binding) !== taskingCanonical(binding)) contractError();
  const result: CleanAnalyticalProfile = {
    schema: CLEAN_SCHEMA, tasking: taskingAnalyticalProjection(tasking),
    quantitative_summaries: gate.pipelines.map(p => ({ source: p.capture.source_kind, acquired: p.acquired, admitted: p.admitted.length, excluded: p.acquired - p.admitted.length, coverage: p.capture.coverage.completeness, acquisition_state: p.capture.acquisition.state })),
    curated_evidence: gate.pipelines.flatMap(p => p.admitted.map(r => {
      const e = r.evaluation as SourceEvaluation;
      if (!e || e.evaluation_state !== 'HUMAN_CONFIRMED' || e.local_review_state !== 'REVIEWED') contractError();
      return { evidence_ref: p.capture.source_kind + ':' + r.id, source: p.capture.source_kind, source_label: p.capture.provider, source_class: r.source_class, summary: r.observation.summary, category: r.observation.category, place_label: r.observation.place_label, occurred_on: r.observation.occurred_on, evaluation_ref: e.evaluation_id, eval_code_4x4: e.eval_code_4x4, source_reliability: e.source_reliability, information_validity: e.information_validity, handling_code: e.handling_code, review_state: 'REVIEWED' as const };
    })), intelligence_gaps: structuredClone(gate.gaps), technical_annex_ref: annexRef,
  };
  assertCleanAnalyticalBundle(result); return result;
}
/** Existing wire contract remains exact; never send the institutional profile to WA. */
export const projectCurationTaskingToWa = projectTaskingToWa;
export function legacyWaEvaluationGaps(value: unknown) {
  exact(value, ['schema', 'tasking', 'quantitative_summaries', 'curated_evidence', 'intelligence_gaps', 'technical_annex_ref']);
  if (value.schema !== 'CLEAN_ANALYTICAL_BUNDLE_V1' || !Array.isArray(value.curated_evidence)) contractError();
  // Legacy REVIEWED/reliability/handling do not supply a local, independently evaluated validity.
  return value.curated_evidence.length ? [curationGap('WA5', 'EVALUATION_PENDING', value.curated_evidence.length)] : [];
}
