import { CAPTURE_SCHEMA, CURATION_SOURCES, type CollectionCapture, type CaptureBinding, type CoverageWindow, type TimeValue } from '@/types/sourceCuration';
import { validTaskingDate } from './intelligenceTasking';

export function contractError(): never { throw Error('CURATION_CONTRACT_INVALID'); }
export function object(value: unknown): value is Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  // Native structuredClone/SDK JSON can cross realms. Accept only plain record prototypes, not class instances or custom chains.
  return proto === null || Object.getPrototypeOf(proto) === null && Object.getOwnPropertyDescriptor(proto, 'constructor')?.value?.name === 'Object';
}
export function exact(value: unknown, keys: readonly string[]): asserts value is Record<string, any> {
  if (!object(value) || Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k)) || Object.getOwnPropertyNames(value).some(k => !keys.includes(k) || !('value' in Object.getOwnPropertyDescriptor(value, k)!)) || Object.getOwnPropertySymbols(value).length) contractError();
}
export function text(value: unknown, maximum = 4000): asserts value is string { if (typeof value !== 'string' || !value.trim() || value.length > maximum || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) contractError(); }
export function reference(value: unknown): asserts value is string { if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:._-]{0,149}$/.test(value)) contractError(); }
export function digest(value: unknown): asserts value is string { if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) contractError(); }
export function strings(value: unknown, max = 50): asserts value is string[] { if (!Array.isArray(value) || value.length > max) contractError(); value.forEach(v => text(v)); }
export function timestamp(value: unknown): asserts value is string { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(value) || !validTaskingDate(value.slice(0, 10)) || !Number.isFinite(Date.parse(value))) contractError(); }
export function assertBinding(value: unknown): asserts value is CaptureBinding {
  exact(value, ['tasking_id', 'tasking_version', 'tasking_sha256', 'geography_ref', 'geography_revision', 'contextual_area_ref']);
  reference(value.tasking_id); reference(value.geography_ref); if (!Number.isSafeInteger(value.tasking_version) || value.tasking_version < 1) contractError();
  [value.tasking_sha256, value.geography_revision, value.contextual_area_ref].forEach(digest);
}
function time(value: unknown): asserts value is TimeValue {
  exact(value, ['state', 'value', 'timezone']);
  if (value.state === 'UNKNOWN') { if (value.value !== null || value.timezone !== null) contractError(); return; }
  if (!['DECLARED', 'VERIFIED'].includes(value.state)) contractError();
  if (!validTaskingDate(value.value)) timestamp(value.value);
  if (typeof value.timezone !== 'string') contractError();
  try { new Intl.DateTimeFormat('en', { timeZone: value.timezone }).format(); } catch { contractError(); }
}
export function window(value: unknown): asserts value is CoverageWindow {
  exact(value, ['state', 'from', 'to']);
  if (value.state === 'UNKNOWN') { if (value.from !== null || value.to !== null) contractError(); return; }
  if (!['DECLARED', 'VERIFIED'].includes(value.state) || !validTaskingDate(value.from) || !validTaskingDate(value.to) || value.from > value.to) contractError();
}
export function assertCollectionCapture(value: unknown): asserts value is CollectionCapture {
  exact(value, ['schema', 'capture_id', 'project_id', 'binding', 'source_kind', 'custodial_project_id', 'provider', 'dataset', 'revision', 'source_record_ref', 'original_ref', 'original_sha256', 'times', 'coverage', 'acquisition', 'evaluation_ref', 'origin_review_state']);
  if (value.schema !== CAPTURE_SCHEMA || !CURATION_SOURCES.includes(value.source_kind)) contractError();
  ['capture_id', 'project_id', 'custodial_project_id', 'source_record_ref', 'original_ref'].forEach(k => reference(value[k]));
  ['provider', 'dataset', 'revision', 'origin_review_state'].forEach(k => text(value[k], 300)); digest(value.original_sha256); assertBinding(value.binding);
  if (value.evaluation_ref !== null) reference(value.evaluation_ref);
  exact(value.times, ['occurred_at', 'published_at', 'captured_at', 'acquired_at', 'reference_period']);
  ['occurred_at', 'published_at', 'captured_at', 'acquired_at'].forEach(k => time(value.times[k])); window(value.times.reference_period);
  exact(value.coverage, ['requested_filters', 'applied_filters', 'requested_window', 'effective_window', 'spatial_scope', 'completeness', 'limitations']);
  ['requested_filters', 'applied_filters', 'limitations'].forEach(k => strings(value.coverage[k])); window(value.coverage.requested_window); window(value.coverage.effective_window);
  if (!['RECTOR', 'CONTEXTUAL', 'NON_SPATIAL', 'UNKNOWN'].includes(value.coverage.spatial_scope) || !['COMPLETE', 'PARTIAL', 'UNKNOWN'].includes(value.coverage.completeness)) contractError();
  exact(value.acquisition, ['state', 'reason']); if (!['SUCCESS', 'NO_DATA', 'FAILED', 'NOT_CONFIGURED', 'UNAVAILABLE'].includes(value.acquisition.state)) contractError(); reference(value.acquisition.reason);
}
