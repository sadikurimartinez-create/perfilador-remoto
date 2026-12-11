import { C5I_SUMMARY_SCHEMA, type C5iAnalyticalSummary, type C5iPrepared } from '@/types/c5iCuration';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CleanAnalyticalProfile, PipelineResult } from '@/types/sourceCuration';
import { assertAnalyticalSafe, assertCleanAnalyticalBundle } from './cleanAnalyticalBundle';
import { contractError, exact, reference, text } from './collectionCaptureContract';
import { taskingCanonical, validTaskingDate } from './intelligenceTasking';
import { aggregateC5i } from './c5iTemporalAggregates';

const annexPattern = /^c5i-annex:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function assertC5iAnalyticalSummary(value: unknown): asserts value is C5iAnalyticalSummary {
  exact(value, ['schema', 'tasking_id', 'tasking_version', 'common_bundle_ref', 'technical_annex_ref', 'spatial_scope', 'requested_period', 'cutoff_date', 'timezone', 'acquired', 'admitted', 'excluded', 'coverage', 'metrics', 'limitations']);
  if (value.schema !== C5I_SUMMARY_SCHEMA || !Number.isSafeInteger(value.tasking_version) || value.tasking_version < 1 || !annexPattern.test(value.technical_annex_ref) || !/^analytical-annex:[a-f0-9-]{36}$/.test(value.common_bundle_ref) || !['RECTOR', 'CONTEXTUAL'].includes(value.spatial_scope) || !['COMPLETE', 'PARTIAL'].includes(value.coverage)) contractError();
  reference(value.tasking_id); text(value.timezone, 100); try { new Intl.DateTimeFormat('en', { timeZone: value.timezone }); } catch { contractError(); }
  exact(value.requested_period, ['date_from', 'date_to']);
  if (![value.requested_period.date_from, value.requested_period.date_to, value.cutoff_date].every(validTaskingDate) || value.requested_period.date_from > value.requested_period.date_to || value.requested_period.date_to > value.cutoff_date) contractError();
  const count = (n: unknown) => { if (!Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > 5000) contractError(); };
  for (const k of ['acquired', 'admitted', 'excluded']) count(value[k]); if (value.acquired !== value.admitted + value.excluded) contractError();
  const m = value.metrics;
  exact(m, ['admitted', 'selected_range', 'by_category', 'top_five', 'rest', 'by_year', 'by_iso_weekday', 'by_hour', 'by_band', 'known_hours', 'missing_hours', 'invalid_hours', 'ambiguous_midnight', 'hourly_coverage', 'critical_window']);
  for (const k of ['admitted', 'rest', 'known_hours', 'missing_hours', 'invalid_hours', 'ambiguous_midnight']) count(m[k]);
  if (m.admitted !== value.admitted || m.known_hours + m.missing_hours + m.invalid_hours + m.ambiguous_midnight !== m.admitted || m.hourly_coverage !== (m.admitted ? m.known_hours / m.admitted : null)) contractError();
  exact(m.selected_range, ['start', 'end']);
  if (!m.admitted) { if (m.selected_range.start !== null || m.selected_range.end !== null) contractError(); }
  else if (![m.selected_range.start, m.selected_range.end].every(validTaskingDate) || m.selected_range.start > m.selected_range.end || m.selected_range.start < '2015-01-01' || m.selected_range.start < value.requested_period.date_from || m.selected_range.end > value.requested_period.date_to) contractError();
  for (const key of ['by_category', 'by_year', 'by_iso_weekday', 'by_hour', 'by_band', 'top_five']) {
    const rows = m[key]; if (!Array.isArray(rows) || rows.length > (key === 'top_five' ? 5 : 5000)) contractError();
    const labels = new Set<string>(); let total = 0;
    for (const row of rows) { exact(row, ['value', 'records']); text(row.value, 200); count(row.records); if (!row.records || labels.has(row.value)) contractError(); labels.add(row.value); total += row.records;
      if (key === 'by_year' && (!/^\d{4}$/.test(row.value) || row.value < '2015' || row.value > value.cutoff_date.slice(0, 4))) contractError();
      if (key === 'by_iso_weekday' && !/^[1-7]$/.test(row.value) || key === 'by_hour' && !/^(?:[01]\d|2[0-3])$/.test(row.value)) contractError();
      if (key === 'by_band' && !['00:00–06:00', '06:00–12:00', '12:00–18:00', '18:00–24:00'].includes(row.value)) contractError();
    }
    if (total !== (key === 'top_five' ? m.admitted - m.rest : ['by_hour', 'by_band'].includes(key) ? m.known_hours : m.admitted)) contractError();
  }
  const ranked = [...m.by_category].sort((a, b) => b.records - a.records || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
  if (taskingCanonical(m.top_five) !== taskingCanonical(ranked.slice(0, 5))) contractError();
  exact(m.critical_window, ['state', 'records', 'denominator', 'percentage']); const w = m.critical_window;
  if (w.denominator !== m.known_hours || !['APPLIES', 'NOT_APPLICABLE'].includes(w.state)) contractError();
  if (w.state === 'NOT_APPLICABLE') { if (w.records !== null || w.percentage !== null) contractError(); }
  else { count(w.records); if (w.records > w.denominator || w.percentage !== (w.denominator ? w.records / w.denominator : null)) contractError(); }
  if (!Array.isArray(value.limitations) || value.limitations.length > 20) contractError(); value.limitations.forEach((v: unknown) => text(v));
  assertAnalyticalSafe(value);
}
export function projectC5iSummary(prepared: C5iPrepared, pipeline: PipelineResult, tasking: IntelligenceTasking, bundle: CleanAnalyticalProfile, annexRef: string, now = new Date()): C5iAnalyticalSummary {
  assertCleanAnalyticalBundle(bundle);
  const common = bundle.quantitative_summaries.find(s => s.source === 'C5I');
  if (!common || common.acquired !== pipeline.acquired || common.admitted !== pipeline.admitted.length || bundle.tasking.tasking_id !== tasking.tasking_id || bundle.tasking.version !== tasking.version || bundle.curated_evidence.filter(e => e.source === 'C5I').map(e => e.evidence_ref).sort().join('|') !== pipeline.admitted.map(r => 'C5I:' + r.id).sort().join('|')) contractError();
  const result: C5iAnalyticalSummary = { schema: C5I_SUMMARY_SCHEMA, tasking_id: tasking.tasking_id, tasking_version: tasking.version, common_bundle_ref: bundle.technical_annex_ref, technical_annex_ref: annexRef,
    spatial_scope: prepared.snapshot.scope.spatial_scope, requested_period: { ...tasking.payload.observation_period }, cutoff_date: tasking.payload.cutoff_date, timezone: tasking.payload.timezone,
    acquired: pipeline.acquired, admitted: pipeline.admitted.length, excluded: pipeline.acquired - pipeline.admitted.length, coverage: 'PARTIAL', metrics: aggregateC5i(prepared, pipeline, tasking, now),
    limitations: ['Distribuciones del subconjunto admitido y revisado; no representan todos los hechos del territorio.', 'Cobertura disponible del acervo; no se infiere ausencia de hechos ni duplicados históricos retirados.', 'Las horas desconocidas y 00:00 no corroboradas se excluyen del denominador horario.', 'La adquisición recorre datasets autorizados completos; la selección espacial y temporal se aplica después.'] };
  assertC5iAnalyticalSummary(result); return result;
}
