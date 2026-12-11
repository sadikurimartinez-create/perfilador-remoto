import 'server-only';
import { WA5_INSTITUTIONAL_SCHEMA, type WaInstitutionalPrepared, type WaInstitutionalSummary } from '@/types/wa5InstitutionalCuration';
import type { PipelineResult, CleanAnalyticalProfile } from '@/types/sourceCuration';
import { reconcileWaRemote, assertLocalPartition } from './multisourceCurationAccounting';
import { criticalTaskingSegments } from './intelligenceTasking';
import { curationGap } from './sourceCurationPipeline';
import { assertAnalyticalSafe } from './cleanAnalyticalBundle';
import { contractError, exact, reference, text } from './collectionCaptureContract';

export function buildWaOperationalSummary(p: WaInstitutionalPrepared, pipeline: PipelineResult, bundle: CleanAnalyticalProfile, annex: string): WaInstitutionalSummary {
  const totals = reconcileWaRemote(p.receipt.doc_b), admitted = new Set(pipeline.admitted.map(r => r.id));
  let known = 0, missing = 0, ambiguous = 0, invalid = 0, critical = 0;
  const hours = new Map<string,number>(), days = new Map<string,number>(), segments = criticalTaskingSegments(p.tasking.payload.critical_window);
  for (const a of p.receipt.doc_a.curated_evidence.filter(a => admitted.has(a.evidence_ref))) {
    const day = new Date(String(a.fecha_hecho)+'T00:00:00Z').getUTCDay() || 7; days.set(String(day),(days.get(String(day)) ?? 0)+1);
    const time = a.hora_hecho;
    if (a.hora_ambigua || typeof time === 'string' && /^00:00(?::00)?$/.test(time)) { ambiguous++; continue; }
    if (time === null || time === '') { missing++; continue; }
    if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) { invalid++; continue; }
    known++; const minute = Number(time.slice(0,2))*60+Number(time.slice(3,5)); hours.set(time.slice(0,2),(hours.get(time.slice(0,2)) ?? 0)+1);
    if (segments.some(s => s.iso_day === day && minute >= s.start_minute && minute < s.end_minute)) critical++;
  }
  const distribution = (m: Map<string,number>) => [...m].sort(([a],[b]) => a.localeCompare(b)).map(([value,records]) => ({value,records}));
  const remoteGaps = p.receipt.doc_a.intelligence_gaps.map(g => { reference(g.code); return curationGap('WA5','REMOTE_'+g.code,g.count ?? null); });
  const common = bundle.quantitative_summaries.find(s => s.source === 'WA5');
  if (!common || common.admitted !== admitted.size || common.acquired !== totals.remote_included) contractError();
  const result: WaInstitutionalSummary = {schema:WA5_INSTITUTIONAL_SCHEMA,tasking_id:p.tasking.tasking_id,tasking_version:p.tasking.version,common_bundle_ref:bundle.technical_annex_ref,technical_annex_ref:annex,...totals,local_admitted:admitted.size,local_excluded:totals.remote_included-admitted.size,
    temporal:{known_hours:known,missing_hours:missing,ambiguous_hours:ambiguous,invalid_hours:invalid,by_hour:distribution(hours),by_iso_weekday:distribution(days),critical_window:{applicable:p.tasking.payload.critical_window.state === 'APPLIES',records:segments.length ? critical : null,denominator:known,fraction:segments.length && known ? critical/known : null}},
    limitations:['Reportes operativos revisados; no constituyen hechos judiciales probados.','Conteos de reportes y filtros textuales; no equivalen a eventos únicos ni cobertura geométrica.','La revisión remota corresponde al momento de captura y no acredita vigencia posterior.'],gaps:[...pipeline.gaps,...remoteGaps,...(known < admitted.size ? [curationGap('WA5','HOUR_COVERAGE_LIMITED',admitted.size-known)] : [])]};
  assertWaOperationalSummary(result); return result;
}
export function assertWaOperationalSummary(v: unknown): asserts v is WaInstitutionalSummary {
  exact(v,['schema','tasking_id','tasking_version','common_bundle_ref','technical_annex_ref','remote_received','remote_included','remote_excluded','local_admitted','local_excluded','remote_primary_exclusions','temporal','limitations','gaps']);
  if (v.schema !== WA5_INSTITUTIONAL_SCHEMA || !Number.isSafeInteger(v.tasking_version) || v.tasking_version < 1) contractError(); reference(v.tasking_id);
  const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
  if (!new RegExp('^analytical-annex:'+uuid+'$').test(v.common_bundle_ref) || !new RegExp('^wa5-institutional-annex:'+uuid+'$').test(v.technical_annex_ref)) contractError();
  assertLocalPartition(v.remote_received,v.remote_included,v.remote_excluded,v.local_admitted,v.local_excluded);
  if (!Array.isArray(v.remote_primary_exclusions) || v.remote_primary_exclusions.length !== 4 || new Set(v.remote_primary_exclusions.map((r: any) => r.code)).size !== 4) contractError();
  let excluded = 0; for (const r of v.remote_primary_exclusions) { exact(r,['code','records']); if (!['CORRUPT_DATE','DUPLICATE','OUT_OF_SCOPE','NOT_VALIDATED'].includes(r.code) || !Number.isSafeInteger(r.records) || r.records < 0) contractError(); excluded += r.records; } if (excluded !== v.remote_excluded) contractError();
  const t = v.temporal; exact(t,['known_hours','missing_hours','ambiguous_hours','invalid_hours','by_hour','by_iso_weekday','critical_window']);
  for (const k of ['known_hours','missing_hours','ambiguous_hours','invalid_hours']) if (!Number.isSafeInteger(t[k]) || t[k] < 0) contractError();
  if (t.known_hours+t.missing_hours+t.ambiguous_hours+t.invalid_hours !== v.local_admitted) contractError();
  for (const k of ['by_hour','by_iso_weekday']) { if (!Array.isArray(t[k]) || t[k].length > 24 || new Set(t[k].map((r: any) => r.value)).size !== t[k].length) contractError(); let total = 0; for (const r of t[k]) { exact(r,['value','records']); if (!(k === 'by_hour' ? /^(?:[01]\d|2[0-3])$/ : /^[1-7]$/).test(r.value) || !Number.isSafeInteger(r.records) || r.records <= 0) contractError(); total += r.records; } if (total !== (k === 'by_hour' ? t.known_hours : v.local_admitted)) contractError(); }
  const w = t.critical_window; exact(w,['applicable','records','denominator','fraction']); if (typeof w.applicable !== 'boolean' || w.denominator !== t.known_hours) contractError();
  if (w.applicable ? !Number.isSafeInteger(w.records) || w.records < 0 || w.records > w.denominator || w.fraction !== (w.denominator ? w.records/w.denominator : null) : w.records !== null || w.fraction !== null) contractError();
  if (!Array.isArray(v.limitations) || v.limitations.length > 20 || !Array.isArray(v.gaps) || v.gaps.length > 5000) contractError(); v.limitations.forEach((s: unknown) => text(s)); assertAnalyticalSafe(v);
}
