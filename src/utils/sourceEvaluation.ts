import { EVALUATION_SCHEMA, type SourceEvaluation } from '@/types/sourceCuration';
import { contractError, digest, exact, reference, strings, text, timestamp } from './collectionCaptureContract';

export function assertSourceEvaluation(value: unknown, now = new Date()): asserts value is SourceEvaluation {
  exact(value, ['schema', 'evaluation_id', 'project_id', 'source_record_ref', 'original_sha256', 'source_reliability', 'information_validity', 'eval_code_4x4', 'evaluation_state', 'evaluated_by', 'evaluated_at', 'rationale', 'claim_scope', 'rule_ref', 'corroboration_refs', 'independence', 'independence_reason', 'handling_code', 'audience_constraints', 'conditions', 'authority_ref', 'origin_review_state', 'local_review_state', 'reviewed_by', 'reviewed_at']); digest(value.original_sha256);
  if (value.schema !== EVALUATION_SCHEMA || !['A', 'B', 'C', 'X'].includes(value.source_reliability) || ![1, 2, 3, 4].includes(value.information_validity) || value.eval_code_4x4 !== value.source_reliability + value.information_validity || ![1, 2, 3, 4, 5].includes(value.handling_code)) contractError();
  ['evaluation_id', 'project_id', 'source_record_ref'].forEach(k => reference(value[k]));
  ['rationale', 'claim_scope', 'independence_reason', 'origin_review_state'].forEach(k => text(value[k]));
  strings(value.audience_constraints); strings(value.conditions);
  for (const k of ['rule_ref', 'authority_ref']) if (value[k] !== null) reference(value[k]);
  if (!['PROPOSED', 'HUMAN_CONFIRMED'].includes(value.evaluation_state) || !['PENDING', 'REVIEWED', 'REJECTED'].includes(value.local_review_state)) contractError();
  if (value.evaluation_state === 'PROPOSED') { if (value.evaluated_by !== null || value.evaluated_at !== null) contractError(); }
  else { if (typeof value.evaluated_by !== 'string' || !/^user:[A-Za-z0-9:._-]+$/.test(value.evaluated_by)) contractError(); timestamp(value.evaluated_at); if (Date.parse(value.evaluated_at) > +now) contractError(); }
  if (value.local_review_state === 'PENDING') { if (value.reviewed_by !== null || value.reviewed_at !== null) contractError(); }
  else { if (typeof value.reviewed_by !== 'string' || !/^user:[A-Za-z0-9:._-]+$/.test(value.reviewed_by)) contractError(); timestamp(value.reviewed_at); if (Date.parse(value.reviewed_at) > +now) contractError(); }
  if (!Array.isArray(value.corroboration_refs) || value.corroboration_refs.length > 100 || !['INDEPENDENT', 'DEPENDENT', 'UNKNOWN'].includes(value.independence)) contractError();
  const origins = new Set<string>();
  for (const item of value.corroboration_refs) {
    exact(item, ['ref', 'origin_ref', 'relationship']); reference(item.ref); reference(item.origin_ref);
    if (!['INDEPENDENT', 'FORWARDED', 'REPLICATED', 'UNKNOWN'].includes(item.relationship)) contractError();
    if (item.relationship === 'INDEPENDENT' && item.origin_ref !== value.source_record_ref) origins.add(item.origin_ref);
  }
  if (value.independence === 'INDEPENDENT' && (!origins.size || value.corroboration_refs.some((r: any) => r.relationship !== 'INDEPENDENT') || origins.size !== value.corroboration_refs.length)) contractError();
  if (value.information_validity === 3 && value.independence !== 'INDEPENDENT') contractError();
}
/** A draft never acquires a server/human identity or review merely by being ingested. */
export function proposeSourceEvaluation(input: Omit<SourceEvaluation, 'schema' | 'evaluation_state' | 'evaluated_by' | 'evaluated_at' | 'local_review_state' | 'reviewed_by' | 'reviewed_at'>): SourceEvaluation {
  const result: SourceEvaluation = { ...input, schema: EVALUATION_SCHEMA, evaluation_state: 'PROPOSED', evaluated_by: null, evaluated_at: null, local_review_state: 'PENDING', reviewed_by: null, reviewed_at: null };
  assertSourceEvaluation(result); return structuredClone(result);
}
export function evaluationAdmissible(value: SourceEvaluation | null) { return value !== null && value.evaluation_state === 'HUMAN_CONFIRMED' && value.local_review_state === 'REVIEWED'; }
