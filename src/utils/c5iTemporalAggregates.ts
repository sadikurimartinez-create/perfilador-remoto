import type { C5iMetrics, C5iPrepared, C5iRow, C5iDistribution } from '@/types/c5iCuration';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { PipelineResult } from '@/types/sourceCuration';
import { c5iDigest, c5iRecordRef, c5iTime } from './c5iCuration';
import { criticalTaskingSegments, validTaskingDate } from './intelligenceTasking';
import { curateSourceBatch } from './sourceCurationPipeline';
import { contractError } from './collectionCaptureContract';

function distribution(values: string[]): C5iDistribution {
  const counts = new Map<string, number>(); for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([value, records]) => ({ value, records }));
}
export const c5iIsoDay = (date: string) => { if (!validTaskingDate(date)) contractError(); return new Date(date + 'T12:00:00Z').getUTCDay() || 7; };
/** Only admitted, individually evaluated records contribute to analytical metrics. */
export function aggregateC5i(prepared: C5iPrepared, pipeline: PipelineResult, tasking: IntelligenceTasking, now = new Date()): C5iMetrics {
  if (c5iDigest(curateSourceBatch(prepared.batch, now)) !== c5iDigest(pipeline)) contractError();
  const originals = new Map(prepared.snapshot.rows.map(r => [c5iRecordRef(r), r]));
  const rows = pipeline.admitted.map(r => {
    const row = originals.get(r.id); if (!row || c5iDigest(row) !== r.original_sha256 || !validTaskingDate(row.occurred_on)) contractError(); return row;
  });
  const dates = rows.map(r => r.occurred_on!).sort();
  const known: { row: C5iRow; minute: number }[] = []; let missing = 0, invalid = 0, ambiguous = 0;
  for (const row of rows) { const time = c5iTime(row); if (time.state === 'KNOWN') known.push({ row, minute: time.minute! }); else if (time.state === 'MISSING') missing++; else if (time.state === 'INVALID') invalid++; else ambiguous++; }
  const byCategory = distribution(rows.map(r => r.category)), ranked = [...byCategory].sort((a, b) => b.records - a.records || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
  const segments = criticalTaskingSegments(tasking.payload.critical_window);
  const matches = known.filter(({ row, minute }) => segments.some(s => s.iso_day === c5iIsoDay(row.occurred_on!) && minute >= s.start_minute && minute < s.end_minute)).length;
  return { admitted: rows.length, selected_range: { start: dates[0] ?? null, end: dates[dates.length - 1] ?? null },
    by_category: byCategory, top_five: ranked.slice(0, 5), rest: ranked.slice(5).reduce((n, r) => n + r.records, 0),
    by_year: distribution(dates.map(d => d.slice(0, 4))), by_iso_weekday: distribution(dates.map(d => String(c5iIsoDay(d)))),
    by_hour: distribution(known.map(t => String(Math.floor(t.minute / 60)).padStart(2, '0'))),
    by_band: distribution(known.map(t => t.minute < 360 ? '00:00–06:00' : t.minute < 720 ? '06:00–12:00' : t.minute < 1080 ? '12:00–18:00' : '18:00–24:00')),
    known_hours: known.length, missing_hours: missing, invalid_hours: invalid, ambiguous_midnight: ambiguous,
    hourly_coverage: rows.length ? known.length / rows.length : null,
    critical_window: { state: tasking.payload.critical_window.state, records: tasking.payload.critical_window.state === 'APPLIES' ? matches : null, denominator: known.length, percentage: tasking.payload.critical_window.state === 'APPLIES' && known.length ? matches / known.length : null } };
}
