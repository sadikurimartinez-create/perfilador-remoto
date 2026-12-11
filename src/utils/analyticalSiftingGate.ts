import { GATE_SCHEMA, type PipelineResult, type SiftingResult, type CurationGap } from '@/types/sourceCuration';
import { assertCollectionCapture, contractError, digest, exact, reference, text } from './collectionCaptureContract';
import { assertCurationRecord, curateSourceBatch, EXCLUSION_CODES } from './sourceCurationPipeline';

/** No model, mutation, fabricated negative evidence or provider calls. */
export function analyticalSiftingGate(pipelines: PipelineResult[], gaps: CurationGap[] = []): SiftingResult {
  if (!Array.isArray(pipelines) || pipelines.length > 8 || !Array.isArray(gaps)) contractError();
  const ids = pipelines.map(p => p.capture.capture_id);
  if (new Set(ids).size !== ids.length) contractError();
  for (const p of pipelines) {
    exact(p, ['schema', 'capture', 'date_policy', 'acquired', 'admitted', 'decisions', 'excluded_counts', 'gaps', 'transformations']); assertCollectionCapture(p.capture);
    if (!Number.isSafeInteger(p.acquired) || p.acquired < 0 || !Array.isArray(p.admitted) || !Array.isArray(p.decisions) || !Array.isArray(p.gaps) || !Array.isArray(p.transformations)) contractError();
    exact(p.excluded_counts, EXCLUSION_CODES);
    for (const k of EXCLUSION_CODES) if (!Number.isSafeInteger(p.excluded_counts[k]) || p.excluded_counts[k] < 0) contractError();
    const recordIds = new Set<string>();
    for (const d of p.decisions) {
      exact(d, ['record_id', 'source_record_ref', 'original_ref', 'original_sha256', 'evaluation_ref', 'admitted', 'primary', 'secondary', 'date_reason', 'family_ref']);
      if (d.evaluation_ref !== null) reference(d.evaluation_ref);
      ['record_id', 'source_record_ref', 'original_ref'].forEach(k => reference(d[k as 'record_id'])); digest(d.original_sha256);
      if (recordIds.has(d.record_id) || typeof d.admitted !== 'boolean' || d.admitted !== (d.primary === null) || d.primary !== null && !EXCLUSION_CODES.includes(d.primary) || !Array.isArray(d.secondary) || d.secondary.some(c => !EXCLUSION_CODES.includes(c)) || new Set([d.primary, ...d.secondary]).size !== d.secondary.length + 1) contractError(); recordIds.add(d.record_id);
      if (![null, 'NULL', 'INVALID', 'BEFORE_OPERATIONAL_CUTOFF', 'AFTER_CUTOFF'].includes(d.date_reason)) contractError(); if (d.family_ref !== null) reference(d.family_ref);
    }
    for (const k of EXCLUSION_CODES) if (p.decisions.filter(d => d.primary === k).length !== p.excluded_counts[k]) contractError();
    const admittedIds = new Set<string>();
    for (const r of p.admitted) {
      assertCurationRecord(r, p.capture.project_id);
      const d = p.decisions.find(v => v.record_id === r.id);
      if (admittedIds.has(r.id) || !d?.admitted || d.source_record_ref !== r.source_record_ref || d.original_ref !== r.original_ref || d.original_sha256 !== r.original_sha256 || d.evaluation_ref !== r.evaluation?.evaluation_id || r.evaluation?.evaluation_state !== 'HUMAN_CONFIRMED' || r.evaluation.local_review_state !== 'REVIEWED') contractError(); admittedIds.add(r.id);
    }
    const confirmedFamilies = p.admitted.flatMap(r => r.family?.confirmed ? [r.family.id] : []);
    if (new Set(confirmedFamilies).size !== confirmedFamilies.length) contractError();
    // Recheck eligibility independently of the claimed decisions/totals; retain original family links in B.
    const reassessed = curateSourceBatch({ capture: p.capture, date_policy: p.date_policy, records: p.admitted.map(r => ({ ...r, family: null })) });
    if (reassessed.admitted.length !== p.admitted.length) contractError();
    for (const t of p.transformations) { exact(t, ['rule_ref', 'record_id', 'operation']); reference(t.rule_ref); reference(t.record_id); if (t.operation !== 'IMMUTABLE_REFERENCE_ADMISSION_ASSESSMENT' || !recordIds.has(t.record_id)) contractError(); }
    if (p.schema !== 'SOURCE_CURATION_PIPELINE_V1' || p.acquired !== p.decisions.length || p.acquired !== p.admitted.length + Object.values(p.excluded_counts).reduce((a, b) => a + b, 0) || p.admitted.length !== p.decisions.filter(d => d.admitted).length) contractError();
  }
  const allGaps = [...pipelines.flatMap(p => p.gaps), ...gaps];
  for (const g of allGaps) {
    exact(g, ['code', 'source', 'count', 'scope', 'consequence', 'verification', 'state']); reference(g.code);
    if (!['C5I', 'SCINCE', 'DENUE', 'OSINT', 'FIELD', 'STREET_VIEW', 'PANDILLAS', 'WA5'].includes(g.source) || g.state !== 'OPEN' || g.count !== null && (!Number.isSafeInteger(g.count) || g.count < 0)) contractError();
    ['scope', 'consequence', 'verification'].forEach(k => text(g[k as 'scope']));
  }
  const total = pipelines.reduce((n, p) => n + p.admitted.length, 0);
  return { schema: GATE_SCHEMA, status: !total ? 'BLOCKED' : allGaps.length || pipelines.some(p => p.admitted.length < p.acquired) ? 'PARTIAL' : 'READY', pipelines: structuredClone(pipelines), gaps: structuredClone(allGaps) };
}
