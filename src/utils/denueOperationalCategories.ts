import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { PipelineResult } from '@/types/sourceCuration';
import { DENUE_OPERATIONAL_CATEGORIES, inegiBinding, inegiDigest, type DenueCategoryAssessment, type DenueCategoryEvidence, type DenueInventoryRow, type DenueOperationalCategory, type DenueOperationalSummary, type DenuePrepared } from '@/types/inegiCuration';
import { assessDenueAnalyticalPublication } from './denueAnalyticalPublicationGate';
import { curateSourceBatch } from './sourceCurationPipeline';
import { assertBinding, contractError, exact, timestamp } from './collectionCaptureContract';
import type { CaptureBinding } from '@/types/sourceCuration';
import { denueObservationDate } from './denueCuration';

/** A catalogue match proposes a functional interaction, not measured flow, obstruction, visibility or risk. */
export function proposeDenueCategories(row: DenueInventoryRow): DenueOperationalCategory[] {
  const code = row.activity_code ?? '', result: DenueOperationalCategory[] = [];
  if (/^(46|61|72)/.test(code)) result.push('AFFLUENCE_CANDIDATE');
  if (/^(43|467|811)/.test(code)) result.push('MOBILITY_FRICTION_CANDIDATE');
  if (/^46/.test(code)) result.push('NATURAL_SURVEILLANCE_CANDIDATE');
  return result;
}
export function assessDenueCategory(row: DenueInventoryRow, t: IntelligenceTasking, evidence: DenueCategoryEvidence | null): DenueCategoryAssessment {
  return assessDenueCategoryForBinding(row, t.project_id, inegiBinding(t), evidence);
}
export function assessDenueCategoryForBinding(row: DenueInventoryRow, projectId: string, binding: CaptureBinding, evidence: DenueCategoryEvidence | null, now = new Date()): DenueCategoryAssessment {
  const pending: DenueCategoryAssessment = { record_id: row.record_id, primary: null, secondary: [], proposed: proposeDenueCategories(row), state: 'PENDING', review_ref: null };
  if (evidence === null) return pending;
  exact(evidence, ['binding', 'primary', 'secondary', 'publication']); assertBinding(evidence.binding);
  if (inegiDigest(evidence.binding) !== inegiDigest(binding) || !DENUE_OPERATIONAL_CATEGORIES.includes(evidence.primary) || !Array.isArray(evidence.secondary) || new Set([evidence.primary, ...evidence.secondary]).size !== evidence.secondary.length + 1 || evidence.secondary.some(c => !DENUE_OPERATIONAL_CATEGORIES.includes(c))) contractError();
  const relation = evidence.publication.relation;
  // The accepted relation must explicitly contain the category claim under its reviewed fingerprint.
  if (relation.expedienteId !== projectId || relation.geographyId !== binding.geography_ref || relation.sourceEvidenceId !== row.source_identity || !relation.proposedInterpretations.some(p => p.text === 'DENUE_OPERATIONAL_CATEGORY:' + evidence.primary) || evidence.secondary.some(c => !relation.proposedInterpretations.some(p => p.text === 'DENUE_SECONDARY_CATEGORY:' + c))) return pending;
  const decision = assessDenueAnalyticalPublication(evidence.publication);
  if (!decision.eligible) return pending;
  timestamp(relation.humanValidation.validatedAt);
  if (Date.parse(relation.humanValidation.validatedAt!) > +now) return pending;
  return { ...pending, primary: evidence.primary, secondary: [...evidence.secondary], state: 'ACCEPTED', review_ref: relation.relationId };
}
export function buildDenueOperationalSummary(prepared: DenuePrepared, pipeline: PipelineResult): DenueOperationalSummary {
  if (inegiDigest(curateSourceBatch(prepared.batch)) !== inegiDigest(pipeline)) contractError();
  assertDenueCategoryAssignments(prepared);
  const admitted = new Set(pipeline.admitted.map(r => r.id)), rows = prepared.snapshot.rows.filter(r => admitted.has(r.record_id));
  const categories = DENUE_OPERATIONAL_CATEGORIES.map(category => ({ category, records: prepared.assignments.filter(a => admitted.has(a.record_id) && a.state === 'ACCEPTED' && a.primary === category).length }));
  const activities = new Map<string, { code: string | null; labels: Set<string>; records: number }>();
  for (const r of rows) {
    const key = r.activity_code ? 'SCIAN:' + r.activity_code : 'LABEL:' + r.activity_label.normalize('NFKC').trim().toLocaleLowerCase('es-MX');
    const group = activities.get(key) ?? { code: r.activity_code, labels: new Set<string>(), records: 0 };
    group.labels.add(r.activity_label); group.records++; activities.set(key, group);
  }
  const ranked = [...activities.values()].map(g => ({ activity: g.labels.size === 1 ? (g.code && ![...g.labels][0].startsWith('SCIAN ') ? g.code + ' · ' : '') + [...g.labels][0] : (g.code ? 'SCIAN ' + g.code + ' · etiquetas de fuente discrepantes' : [...g.labels].sort()[0]), records: g.records })).sort((a, b) => b.records - a.records || a.activity.localeCompare(b.activity));
  const unclassified = rows.length - categories.reduce((n, c) => n + c.records, 0);
  const dates = rows.map(row => denueObservationDate(row.observed_at, prepared.timezone)).filter((d): d is string => d !== null).sort();
  return { schema: 'DENUE_OPERATIONAL_SUMMARY_V1', counting_unit: 'ESTABLISHMENTS', acquired: pipeline.acquired, admitted: rows.length, excluded: pipeline.acquired - rows.length, categories, unclassified, pending_categorization: unclassified, top_five: ranked.slice(0, 5), rest: ranked.slice(5).reduce((n, r) => n + r.records, 0), spatial_scope: 'CONTEXTUAL',
    reference_period: { start: dates[0] ?? null, end: dates[dates.length - 1] ?? null, known_observation_dates: dates.length, unknown_observation_dates: rows.length - dates.length },
    limitations: ['DENUE describe establecimientos del inventario; no acredita operación, horario ni afluencia actual.', 'Las categorías requieren interpretación PPC aceptada; sin ella permanecen sin clasificación aceptada.', 'Las etiquetas secundarias no se suman a las categorías primarias.', 'Los descartes anteriores al inventario persistido son desconocidos y no se reconstruyen.', 'Proximidad y actividad económica no implican participación delictiva, vulnerabilidad ni riesgo.'] };
}
export function assertDenueCategoryAssignments(prepared: DenuePrepared, now = new Date()) {
  if (prepared.assignments.length !== prepared.snapshot.rows.length || prepared.category_evidence.length !== prepared.snapshot.rows.length) contractError();
  prepared.snapshot.rows.forEach((row, i) => {
    const expected = assessDenueCategoryForBinding(row, prepared.snapshot.project_id, prepared.binding, prepared.category_evidence[i], now);
    if (inegiDigest(expected) !== inegiDigest(prepared.assignments[i])) contractError();
  });
}
