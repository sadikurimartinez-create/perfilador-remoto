import { TASKING_PROFILE, LEGACY_TASKING_PROFILE, TASKING_AUDIENCES, TASKING_SOURCES, type TaskingProfile, type IntelligenceTasking, type TaskingBindings, type TaskingPayload } from '@/types/intelligenceTasking';
import { sanitizeVisibleDocumentText } from '@/utils/visibleDocumentSanitizer';
const fail = (): never => { throw Error('TASKING_INPUT_INVALID'); };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function keys(v: unknown, names: string[]): asserts v is Record<string, unknown> { if (!object(v) || Object.keys(v).some(k => !names.includes(k)) || names.some(k => !Object.hasOwn(v, k))) fail(); }
function text(v: unknown, min = 2, max = 2000): string { if (typeof v !== 'string' || v.trim().length < min || v.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)) return fail(); return v.trim(); }
function filterTerm(v: unknown, maximum: number): string {
  const raw = text(v, 1, maximum);
  if (/[\x00-\x1f\x7f]/.test(raw) || /\b[a-f0-9]{64}\b|[A-Za-z]:[\\/]|(?:^|\s)(?:\/opt\/|\/var\/|src\/|scripts\/)/i.test(raw)) return fail();
  const normalized = raw.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
  return normalized && normalized.length <= maximum ? normalized : fail();
}
const nullable = (v: unknown) => v === null ? null : filterTerm(v, 120);
function terms(v: unknown, minimum = 0, maximum = 120): string[] { if (!Array.isArray(v) || v.length < minimum || v.length > 20) return fail(); return [...new Set(v.map(x => filterTerm(x, maximum)))].sort(); }
export function taskingCanonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(taskingCanonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + taskingCanonical((value as Record<string, unknown>)[k])).join(',') + '}';
}
export function validTaskingDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z'); return Number.isFinite(+d) && d.toISOString().slice(0, 10) === v;
}
function minute(v: unknown, end = false): number {
  if (end && v === '24:00') return 1440;
  if (typeof v !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)) return fail();
  return Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
}
/** Weekly local half-open intervals; Sunday midnight wraps to Monday. */
export function criticalTaskingSegments(window: TaskingPayload['critical_window']) {
  if (window.state === 'NOT_APPLICABLE') { keys(window, ['state', 'reason']); text(window.reason, 10, 1000); return []; }
  keys(window, ['state', 'days', 'intervals']);
  if (window.state !== 'APPLIES' || !Array.isArray(window.days) || !window.days.length || window.days.length > 7 || new Set(window.days).size !== window.days.length || window.days.some(d => !Number.isInteger(d) || d < 1 || d > 7) || !Array.isArray(window.intervals) || !window.intervals.length || window.intervals.length > 8) return fail();
  const segments: { iso_day: number; start_minute: number; end_minute: number }[] = [];
  for (const day of window.days) for (const interval of window.intervals) {
    keys(interval, ['start', 'end']); const start = minute(interval.start), end = minute(interval.end, true); if (start === end) fail();
    if (end > start) segments.push({ iso_day: day, start_minute: start, end_minute: end });
    else { segments.push({ iso_day: day, start_minute: start, end_minute: 1440 }); if (end) segments.push({ iso_day: day % 7 + 1, start_minute: 0, end_minute: end }); }
  }
  segments.sort((a, b) => a.iso_day - b.iso_day || a.start_minute - b.start_minute);
  for (let i = 1; i < segments.length; i++) if (segments[i].iso_day === segments[i - 1].iso_day && segments[i].start_minute < segments[i - 1].end_minute) fail();
  return segments;
}
export function isTaskingProfile(value:unknown):value is TaskingProfile{return value===TASKING_PROFILE||value===LEGACY_TASKING_PROFILE;}
export function validateTaskingPayload(value: unknown, now = new Date(), profile:TaskingProfile=TASKING_PROFILE): TaskingPayload {
  if(!isTaskingProfile(profile))fail();
  const legacy=profile===LEGACY_TASKING_PROFILE;
  keys(value, ['question', 'decision_to_support', 'observation_period', 'cutoff_date', 'timezone', 'timezone_reason', 'critical_window', 'audience_destination', 'product_level', 'scope_tags', 'municipio_key', 'colonia', 'territorial_filter_origin', 'event_keywords', 'theme_not_applicable_reason', 'collection_plan', 'initial_hypotheses']);
  const v = value as unknown as TaskingPayload;
  const question = text(v.question, 10), decision_to_support = text(v.decision_to_support, 10);
  keys(v.observation_period, ['date_from', 'date_to']);
  if (![v.observation_period.date_from, v.observation_period.date_to, v.cutoff_date].every(validTaskingDate) || v.observation_period.date_from > v.observation_period.date_to || v.observation_period.date_to > v.cutoff_date) fail();
  const timezone = text(v.timezone, 2, 100);
  let today: string; try { const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now); const part = (name: string) => parts.find(p => p.type === name)!.value; today = `${part('year')}-${part('month')}-${part('day')}`; } catch { return fail(); }
  if (v.cutoff_date > today!) fail();
  const timezone_reason = v.timezone_reason === null ? null : text(v.timezone_reason, 10, 1000); if (timezone !== 'America/Mexico_City' && !timezone_reason) fail();
  if (!object(v.critical_window)) fail();
  if (v.critical_window.state === 'NOT_APPLICABLE') keys(v.critical_window, ['state', 'reason']);
  criticalTaskingSegments(v.critical_window);
  keys(v.audience_destination, ['profiles', 'unit', 'purpose']);
  const profiles = v.audience_destination.profiles;
  if (!Array.isArray(profiles) || !profiles.length || profiles.length > 4 || new Set(profiles).size !== profiles.length || profiles.some(p => !TASKING_AUDIENCES.includes(p))) fail();
  if (!['TACTICAL_OPERATIONAL', 'STRATEGIC_TERRITORIAL'].includes(v.product_level)) fail();
  const scope_tags = terms(v.scope_tags, 1, 40), event_keywords = terms(v.event_keywords);
  const municipio_key = nullable(v.municipio_key), colonia = nullable(v.colonia);
  if (!['ANALYST_DECLARED', 'UNKNOWN'].includes(v.territorial_filter_origin) || v.territorial_filter_origin === 'UNKNOWN' && (municipio_key !== null || colonia !== null)) fail();
  const theme_not_applicable_reason = v.theme_not_applicable_reason === null ? null : text(v.theme_not_applicable_reason, 10, 1000); if (!event_keywords.length && !theme_not_applicable_reason) fail();
  if (!Array.isArray(v.collection_plan) || legacy&&!v.collection_plan.length || v.collection_plan.length > 8) fail();
  const collection_plan = v.collection_plan.map(row => { keys(row, ['source', 'priority', 'question', 'expected_evidence', 'limitations', 'uses_confirmed_tasking_filters']); if (!TASKING_SOURCES.includes(row.source) || !Number.isInteger(row.priority) || row.priority < 1 || row.priority > 3 || row.uses_confirmed_tasking_filters !== true) fail(); return { source: row.source, priority: row.priority, question: text(row.question, 10), expected_evidence: text(row.expected_evidence, 10), limitations: text(row.limitations, 10), uses_confirmed_tasking_filters: true as const }; });
  if (!Array.isArray(v.initial_hypotheses) || legacy&&v.initial_hypotheses.length < 2 || v.initial_hypotheses.length > 3) fail();
  const initial_hypotheses = v.initial_hypotheses.map(h => { keys(h, ['kind', 'text', 'review_status']); if (!['MAIN', 'ALTERNATIVE', 'NULL'].includes(h.kind) || h.review_status !== 'PENDING_HUMAN_REVIEW') fail(); return { kind: h.kind, text: text(h.text, 10), review_status: 'PENDING_HUMAN_REVIEW' as const }; });
  if ((initial_hypotheses.length>0&&!initial_hypotheses.some(h => h.kind === 'MAIN')) || legacy&&!initial_hypotheses.some(h => h.kind !== 'MAIN') || new Set(initial_hypotheses.map(h => h.text.toLowerCase())).size !== initial_hypotheses.length) fail();
  return { question, decision_to_support, observation_period: { ...v.observation_period }, cutoff_date: v.cutoff_date, timezone, timezone_reason, critical_window: v.critical_window.state === 'NOT_APPLICABLE' ? { state: 'NOT_APPLICABLE', reason: v.critical_window.reason.trim() } : { state: 'APPLIES', days: [...v.critical_window.days].sort(), intervals: v.critical_window.intervals.map(i => ({ ...i })) }, audience_destination: { profiles: [...profiles], unit: text(v.audience_destination.unit), purpose: text(v.audience_destination.purpose, 10) }, product_level: v.product_level, scope_tags, municipio_key, colonia, territorial_filter_origin: v.territorial_filter_origin, event_keywords, theme_not_applicable_reason, collection_plan, initial_hypotheses };
}
export function validTaskingBindings(v: unknown): v is TaskingBindings {
  if (!object(v) || Object.keys(v).length !== 6) return false;
  return typeof v.objective_id === 'string' && /^analysis-objective-v[1-9]\d*$/.test(v.objective_id) && Number.isInteger(v.objective_version) && Number(v.objective_version) > 0 && v.objective_id === 'analysis-objective-v' + v.objective_version && typeof v.geography_id === 'string' && !!v.geography_id && ['objective_sha256', 'geography_revision', 'contextual_area_ref'].every(k => typeof v[k] === 'string' && /^[a-f0-9]{64}$/.test(v[k] as string));
}
export function isIntelligenceTasking(v: unknown): v is IntelligenceTasking {
  const r = v as IntelligenceTasking; return !!r && isTaskingProfile(r.schema) && r.review_status === 'HUMAN_CONFIRMED' && typeof r.project_id === 'string' && !!r.project_id && Number.isSafeInteger(r.version) && r.version > 0 && r.id === 'tasking-v' + r.version && typeof r.tasking_id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(r.tasking_id) && (r.version === 1 ? r.previous_version_ref === null : r.previous_version_ref === 'tasking-v' + (r.version - 1)) && typeof r.authored_by === 'string' && r.authored_by.startsWith('user:') && r.authored_by.length > 5 && r.authored_by === r.confirmed_by && Number.isFinite(Date.parse(r.confirmed_at)) && validTaskingBindings(r.bindings) && [r.confirmation_sha256, r.content_sha256].every(x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x));
}
/** Projection only, never a network call or an implicit confirmation. */
export function projectTaskingToWa(record: IntelligenceTasking) {
  if (!isIntelligenceTasking(record)) throw Error('TASKING_NOT_CONFIRMED');
  const p = validateTaskingPayload(record.payload,new Date(),record.schema);
  return { schema: 'INTELLIGENCE_TASKING_V1' as const, tasking_id: record.tasking_id, scope_tags: p.scope_tags, date_from: p.observation_period.date_from, date_to: p.observation_period.date_to, municipio_key: p.municipio_key, colonia: p.colonia, event_keywords: p.event_keywords, include_pending: false as const };
}
/** Analytical copy only; immutable original prose and private bindings stay in server storage. */
export function taskingAnalyticalProjection(record: Pick<IntelligenceTasking, 'schema' | 'tasking_id' | 'version' | 'payload'>) {
  const clean = (v: unknown): unknown => typeof v === 'string' ? sanitizeVisibleDocumentText(v).replace(/\b[a-f0-9]{64}\b/gi, '[huella reservada]') : Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([key, value]) => [key, clean(value)])) : v;
  return { schema: record.schema, tasking_id: record.tasking_id, version: record.version, ...(clean(record.payload) as TaskingPayload) };
}
