import { PIPELINE_SCHEMA, type CurationBatch, type CurationRecord, type PipelineResult, type ExclusionCode, type CurationGap } from '@/types/sourceCuration';
import { assertCollectionCapture, contractError, digest, exact, reference, text } from './collectionCaptureContract';
import { assertSourceEvaluation } from './sourceEvaluation';
import { validTaskingDate } from './intelligenceTasking';

export const EXCLUSION_CODES: ExclusionCode[] = ['CORRUPT_DATE', 'NO_COORDS', 'OUT_OF_SCOPE', 'DUPLICATE', 'NOT_VALIDATED', 'IRRELEVANT_NOISE', 'EVALUATION_PENDING'];
export function curationGap(source: CurationGap['source'], code: string, count: number | null = null): CurationGap {
  return { code, source, count, scope: 'Fuente consultada para el encargo vigente', consequence: 'La cobertura o admisión limitada no demuestra ausencia de hechos.', verification: 'Verificar el insumo y su cobertura con el custodio o analista autorizado.', state: 'OPEN' };
}
export function assertCurationRecord(value: unknown, projectId: string, now = new Date()): asserts value is CurationRecord {
  exact(value, ['id', 'source_class', 'source_record_ref', 'original_ref', 'original_sha256', 'observation', 'evaluation', 'eligibility', 'relevance', 'family']); text(value.source_class, 200);
  ['id', 'source_record_ref', 'original_ref'].forEach(k => reference(value[k])); digest(value.original_sha256);
  exact(value.observation, ['summary', 'category', 'place_label', 'occurred_on']); text(value.observation.summary); text(value.observation.category, 200);
  if (value.observation.place_label !== null) text(value.observation.place_label, 300);
  if (value.observation.occurred_on !== null) text(value.observation.occurred_on, 100);
  if (value.evaluation !== null) { assertSourceEvaluation(value.evaluation, now); if (value.evaluation.project_id !== projectId || value.evaluation.source_record_ref !== value.source_record_ref || value.evaluation.original_sha256 !== value.original_sha256) contractError(); }
  exact(value.eligibility, ['temporal', 'spatial', 'thematic', 'requires_coordinates', 'coordinates_verified']);
  for (const key of ['temporal', 'spatial', 'thematic']) if (!['IN_SCOPE', 'OUT_OF_SCOPE', 'UNKNOWN'].includes(value.eligibility[key])) contractError();
  if (typeof value.eligibility.requires_coordinates !== 'boolean' || typeof value.eligibility.coordinates_verified !== 'boolean') contractError();
  exact(value.relevance, ['level', 'rationale', 'relevant']); if (!['ALTA', 'MEDIA', 'BAJA'].includes(value.relevance.level) || typeof value.relevance.relevant !== 'boolean') contractError(); text(value.relevance.rationale);
  if (value.family !== null) { exact(value.family, ['id', 'canonical_record_id', 'confirmed', 'rule_ref']); ['id', 'canonical_record_id', 'rule_ref'].forEach(k => reference(value.family[k])); if (typeof value.family.confirmed !== 'boolean') contractError(); }
}
export function assertCurationBatch(value: unknown, now = new Date()): asserts value is CurationBatch {
  exact(value, ['capture', 'records', 'date_policy']); assertCollectionCapture(value.capture);
  if (!Array.isArray(value.records) || value.records.length > 5000) contractError();
  value.records.forEach((r: unknown) => assertCurationRecord(r, value.capture.project_id, now));
  if (value.capture.source_kind === 'WA5' && value.records.some((r: CurationRecord) => r.source_class !== 'REPORTE_OPERATIVO_WA_NO_VALIDADO')) contractError();
  if (new Set(value.records.map((r: CurationRecord) => r.id)).size !== value.records.length || new Set(value.records.map((r: CurationRecord) => r.source_record_ref)).size !== value.records.length) contractError();
  if (value.capture.acquisition.state !== 'SUCCESS' && value.records.length) contractError();
  exact(value.date_policy, ['basis', 'required', 'minimum', 'cutoff', 'rationale']); const p = value.date_policy;
  if (!['OCCURRED_ON', 'NOT_APPLICABLE'].includes(p.basis) || typeof p.required !== 'boolean') contractError(); text(p.rationale);
  for (const key of ['minimum', 'cutoff']) if (p[key] !== null && !validTaskingDate(p[key])) contractError();
  if (p.basis === 'NOT_APPLICABLE' && (p.required || p.minimum !== null || p.cutoff !== null)) contractError();
  if (p.basis === 'NOT_APPLICABLE' && value.records.some((r: CurationRecord) => r.observation.occurred_on !== null)) contractError();
  if (p.basis === 'OCCURRED_ON' && (p.cutoff === null || p.minimum !== null && p.minimum > p.cutoff)) contractError();
  // Operational lower cutoffs are not transplanted into censuses or historical publications.
  if (p.minimum !== null && !['C5I', 'WA5'].includes(value.capture.source_kind)) contractError();
  for (const r of value.records as CurationRecord[]) if (r.family?.confirmed) {
    const canonical = (value.records as CurationRecord[]).find(c => c.id === r.family!.canonical_record_id);
    if (!canonical || !canonical.family?.confirmed || canonical.family.id !== r.family.id || canonical.family.canonical_record_id !== r.family.canonical_record_id || canonical.family.rule_ref !== r.family.rule_ref) contractError();
  }
}
export function curateSourceBatch(input: unknown, now = new Date()): PipelineResult {
  assertCurationBatch(input, now); const batch = structuredClone(input), { capture, records, date_policy: policy } = batch;
  const excluded_counts = Object.fromEntries(EXCLUSION_CODES.map(k => [k, 0])) as Record<ExclusionCode, number>;
  const gaps: CurationGap[] = [], transformations: PipelineResult['transformations'] = [];
  const decisions = records.map(r => {
    const codes: ExclusionCode[] = []; let date_reason: PipelineResult['decisions'][number]['date_reason'] = null;
    const d = r.observation.occurred_on;
    if (policy.basis === 'OCCURRED_ON' && d === null && !policy.required) gaps.push(curationGap(capture.source_kind, 'OCCURRENCE_DATE_UNKNOWN', 1));
    if (policy.basis === 'OCCURRED_ON') {
      if (d === null && policy.required) date_reason = 'NULL';
      else if (d !== null && !validTaskingDate(d)) date_reason = 'INVALID';
      else if (d !== null && policy.minimum !== null && d < policy.minimum) date_reason = 'BEFORE_OPERATIONAL_CUTOFF';
      else if (d !== null && policy.cutoff !== null && d > policy.cutoff) date_reason = 'AFTER_CUTOFF';
      if (date_reason) codes.push('CORRUPT_DATE');
    }
    if (r.eligibility.requires_coordinates && !r.eligibility.coordinates_verified) codes.push('NO_COORDS');
    if (['temporal', 'spatial', 'thematic'].some(k => r.eligibility[k as 'temporal'] !== 'IN_SCOPE')) codes.push('OUT_OF_SCOPE');
    if (!r.relevance.relevant) codes.push('IRRELEVANT_NOISE');
    if (r.evaluation?.local_review_state !== 'REVIEWED') codes.push('NOT_VALIDATED');
    if (!r.evaluation || r.evaluation.evaluation_state !== 'HUMAN_CONFIRMED') codes.push('EVALUATION_PENDING');
    if (codes.includes('EVALUATION_PENDING')) gaps.push(curationGap(capture.source_kind, 'EVALUATION_PENDING', 1));
    if (['temporal', 'spatial', 'thematic'].some(k => r.eligibility[k as 'temporal'] === 'UNKNOWN')) gaps.push(curationGap(capture.source_kind, 'SCOPE_UNKNOWN', 1));
    transformations.push({ rule_ref: 'COMMON_SIFTING_V1', record_id: r.id, operation: 'IMMUTABLE_REFERENCE_ADMISSION_ASSESSMENT' });
    return { record_id: r.id, source_record_ref: r.source_record_ref, original_ref: r.original_ref, original_sha256: r.original_sha256, evaluation_ref: r.evaluation?.evaluation_id ?? null, admitted: codes.length === 0, primary: codes[0] ?? null, secondary: codes.slice(1), date_reason, family_ref: r.family?.id ?? null };
  });
  const families = new Map<string, CurationRecord[]>();
  for (const r of records) if (r.family?.confirmed && decisions.find(d => d.record_id === r.id)!.admitted) families.set(r.family.id, [...(families.get(r.family.id) ?? []), r]);
  for (const members of families.values()) {
    const winner = members.find(r => r.id === r.family!.canonical_record_id) ?? [...members].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)[0];
    for (const r of members) if (r.id !== winner.id) { const d = decisions.find(v => v.record_id === r.id)!; d.admitted = false; d.primary = 'DUPLICATE'; }
  }
  for (const d of decisions) if (d.primary) excluded_counts[d.primary]++;
  const admitted = records.filter(r => decisions.find(d => d.record_id === r.id)!.admitted);
  if (capture.acquisition.state !== 'SUCCESS') gaps.push(curationGap(capture.source_kind, capture.acquisition.state));
  else if (!records.length) gaps.push(curationGap(capture.source_kind, 'NO_DATA', 0));
  if (capture.coverage.completeness !== 'COMPLETE' || capture.coverage.effective_window.state === 'UNKNOWN' || capture.coverage.limitations.length) gaps.push(curationGap(capture.source_kind, 'COVERAGE_LIMITED'));
  for (const code of EXCLUSION_CODES) if (excluded_counts[code] && code !== 'EVALUATION_PENDING') gaps.push(curationGap(capture.source_kind, code, excluded_counts[code]));
  if (records.length !== admitted.length + Object.values(excluded_counts).reduce((a, b) => a + b, 0)) contractError();
  return { schema: PIPELINE_SCHEMA, capture, date_policy: policy, acquired: records.length, admitted, decisions, excluded_counts, gaps, transformations };
}
