import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CleanAnalyticalProfile, PipelineResult } from '@/types/sourceCuration';
import { INEGI_SUMMARY_SCHEMA, inegiBinding, inegiDigest, DENUE_OPERATIONAL_CATEGORIES, type InegiAnalyticalSummary, type InegiPrepared } from '@/types/inegiCuration';
import { assertAnalyticalSafe, assertCleanAnalyticalBundle } from './cleanAnalyticalBundle';
import { assertScinceMetric } from './scinceCuration';
import { buildScinceDiagnosticCard } from './scinceDiagnosticCard';
import { buildDenueOperationalSummary } from './denueOperationalCategories';
import { contractError, exact, reference, text } from './collectionCaptureContract';
import { taskingAnalyticalProjection, validTaskingDate } from './intelligenceTasking';

export function assertInegiAnalyticalSummary(value: unknown): asserts value is InegiAnalyticalSummary {
  exact(value, ['schema', 'tasking_id', 'tasking_version', 'common_bundle_ref', 'technical_annex_ref', 'cutoff_date', 'timezone', 'scince', 'denue', 'source_gaps']);
  if (value.schema !== INEGI_SUMMARY_SCHEMA || !Number.isSafeInteger(value.tasking_version) || value.tasking_version < 1 || !/^analytical-annex:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.common_bundle_ref) || !/^inegi-annex:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.technical_annex_ref)) contractError(); reference(value.tasking_id);
  if (!validTaskingDate(value.cutoff_date) || typeof value.timezone !== 'string') contractError(); try { new Intl.DateTimeFormat('en', { timeZone: value.timezone }); } catch { contractError(); }
  const count = (n: unknown, max = 5000) => { if (!Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > max) contractError(); };
  const totals = (v: Record<string, any>) => { for (const k of ['acquired', 'admitted', 'excluded']) count(v[k]); if (v.acquired !== v.admitted + v.excluded) contractError(); };
  const limitations = (v: unknown) => { if (!Array.isArray(v) || v.length > 20) contractError(); v.forEach((s: unknown) => text(s)); };
  if (value.scince !== null) {
    const s = value.scince; exact(s, ['schema', 'year', 'counting_unit', 'acquired', 'admitted', 'excluded', 'metrics', 'units', 'spatial_scope', 'limitations']); totals(s);
    if (s.schema !== 'SCINCE_DIAGNOSTIC_CARD_V1' || s.year !== 2020 || s.counting_unit !== 'INDICATORS' || s.spatial_scope !== 'CONTEXTUAL' || !Array.isArray(s.metrics) || s.metrics.length > 6 || s.metrics.length !== s.admitted || new Set(s.metrics.map(m => m.code)).size !== s.metrics.length) contractError();
    s.metrics.forEach(assertScinceMetric);
    for (const m of s.metrics) if (m.level === 'MIXED' || m.value === null && (m.categories === null || m.coverage.available === 0)) contractError();
    exact(s.units, ['counting_basis', 'full', 'partial', 'touched', 'observations']); if (s.units.counting_basis !== 'MANZANAS') contractError(); for (const k of ['full', 'partial', 'touched', 'observations']) count(s.units[k], 2000); limitations(s.limitations);
  }
  if (value.denue !== null) {
    const d = value.denue; exact(d, ['schema', 'counting_unit', 'acquired', 'admitted', 'excluded', 'categories', 'unclassified', 'pending_categorization', 'top_five', 'rest', 'spatial_scope', 'limitations', 'reference_period']); totals(d);
    if (d.schema !== 'DENUE_OPERATIONAL_SUMMARY_V1' || d.counting_unit !== 'ESTABLISHMENTS' || d.spatial_scope !== 'CONTEXTUAL' || !Array.isArray(d.categories) || d.categories.length !== 3 || !Array.isArray(d.top_five) || d.top_five.length > 5) contractError();
    count(d.unclassified); count(d.pending_categorization); count(d.rest);
    const codes = new Set(); for (const c of d.categories) { exact(c, ['category', 'records']); if (!DENUE_OPERATIONAL_CATEGORIES.includes(c.category) || codes.has(c.category)) contractError(); codes.add(c.category); count(c.records); }
    if (d.categories.reduce((n, c) => n + c.records, 0) + d.unclassified !== d.admitted || d.pending_categorization !== d.unclassified) contractError();
    const activities = new Set(); for (const a of d.top_five) { exact(a, ['activity', 'records']); text(a.activity, 1100); if (activities.has(a.activity)) contractError(); activities.add(a.activity); count(a.records); if (!a.records) contractError(); }
    if (d.top_five.reduce((n, a) => n + a.records, 0) + d.rest !== d.admitted) contractError(); limitations(d.limitations);
    const period = d.reference_period; exact(period, ['start', 'end', 'known_observation_dates', 'unknown_observation_dates']); count(period.known_observation_dates); count(period.unknown_observation_dates);
    if (period.known_observation_dates + period.unknown_observation_dates !== d.admitted) contractError();
    if (!period.known_observation_dates) { if (period.start !== null || period.end !== null) contractError(); }
    else if (!validTaskingDate(period.start) || !validTaskingDate(period.end) || period.start > period.end || period.end > value.cutoff_date) contractError();
  }
  if (!Array.isArray(value.source_gaps) || value.source_gaps.length > 20) contractError();
  for (const g of value.source_gaps) { exact(g, ['source', 'code']); if (!['SCINCE', 'DENUE'].includes(g.source)) contractError(); reference(g.code); }
  assertAnalyticalSafe(value);
}
export function projectInegiAnalyticalSummary(t: IntelligenceTasking, bundle: CleanAnalyticalProfile, entries: { prepared: InegiPrepared; pipeline: PipelineResult }[], annexRef: string, gaps: InegiAnalyticalSummary['source_gaps'] = []): InegiAnalyticalSummary {
  assertCleanAnalyticalBundle(bundle);
  if (inegiDigest(bundle.tasking) !== inegiDigest(taskingAnalyticalProjection(t)) || entries.length > 2 || new Set(entries.map(e => e.prepared.source)).size !== entries.length) contractError();
  let scince: InegiAnalyticalSummary['scince'] = null, denue: InegiAnalyticalSummary['denue'] = null;
  for (const { prepared: p, pipeline } of entries) {
    const common = bundle.quantitative_summaries.find(s => s.source === p.source);
    if (!common || common.acquired !== pipeline.acquired || common.admitted !== pipeline.admitted.length || inegiDigest(p.binding) !== inegiDigest(inegiBinding(t)) || inegiDigest(bundle.curated_evidence.filter(e => e.source === p.source).map(e => e.evidence_ref).sort()) !== inegiDigest(pipeline.admitted.map(r => p.source + ':' + r.id).sort())) contractError();
    if (p.source === 'SCINCE') scince = buildScinceDiagnosticCard(p, pipeline); else denue = buildDenueOperationalSummary(p, pipeline);
  }
  const value: InegiAnalyticalSummary = { schema: INEGI_SUMMARY_SCHEMA, tasking_id: t.tasking_id, tasking_version: t.version, common_bundle_ref: bundle.technical_annex_ref, technical_annex_ref: annexRef, cutoff_date: t.payload.cutoff_date, timezone: t.payload.timezone, scince, denue, source_gaps: structuredClone(gaps) };
  assertInegiAnalyticalSummary(value); return value;
}
