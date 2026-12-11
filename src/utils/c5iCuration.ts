import { createHash } from 'node:crypto';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import { C5I_CAPACITY, type C5iRow, type C5iReadScope, type C5iSnapshot, type C5iPrepared } from '@/types/c5iCuration';
import type { CurationRecord, SourceEvaluation } from '@/types/sourceCuration';
import { assertBinding, digest, exact, reference, text, timestamp, contractError } from './collectionCaptureContract';
import { assertCurationBatch } from './sourceCurationPipeline';
import { taskingCanonical, validTaskingDate } from './intelligenceTasking';

export const c5iDigest = (v: unknown) => createHash('sha256').update(taskingCanonical(v)).digest('hex');
export const c5iRecordRef = (r: Pick<C5iRow, 'dataset_id' | 'id'>) => 'c5i:' + r.dataset_id + ':' + r.id;
export function c5iBinding(t: IntelligenceTasking) {
  return { tasking_id: t.tasking_id, tasking_version: t.version, tasking_sha256: t.content_sha256, geography_ref: t.bindings.geography_id, geography_revision: t.bindings.geography_revision, contextual_area_ref: t.bindings.contextual_area_ref };
}
export function assertC5iRow(value: unknown): asserts value is C5iRow {
  exact(value, ['id', 'dataset_id', 'source_fingerprint', 'occurred_on', 'occurred_time', 'midnight_confirmed', 'category', 'place_label', 'municipality', 'folio', 'latitude', 'longitude', 'spatial_match']);
  reference(value.id); reference(value.dataset_id); reference(c5iRecordRef(value as C5iRow)); digest(value.source_fingerprint); text(value.category, 200);
  for (const key of ['occurred_on', 'occurred_time', 'place_label', 'municipality', 'folio']) if (value[key] !== null) text(value[key], key === 'place_label' ? 300 : 100);
  if (typeof value.midnight_confirmed !== 'boolean' || ![true, false, null].includes(value.spatial_match)) contractError();
  for (const [key, limit] of [['latitude', 90], ['longitude', 180]] as const) if (value[key] !== null && (typeof value[key] !== 'number' || !Number.isFinite(value[key]) || Math.abs(value[key]) > limit)) contractError();
  if ((value.latitude === null) !== (value.longitude === null) || value.latitude === null && value.spatial_match !== null) contractError();
}
export function assertC5iScope(value: unknown): asserts value is C5iReadScope {
  exact(value, ['custodial_project_id', 'binding', 'dataset_ids', 'spatial_scope', 'geometry', 'radius_meters']);
  reference(value.custodial_project_id); assertBinding(value.binding);
  if (!Array.isArray(value.dataset_ids) || !value.dataset_ids.length || value.dataset_ids.length > 100 || new Set(value.dataset_ids).size !== value.dataset_ids.length) contractError(); value.dataset_ids.forEach(reference);
  if (!['RECTOR', 'CONTEXTUAL'].includes(value.spatial_scope)) contractError();
  exact(value.geometry, ['type', 'coordinates']);
  const pair = (p: unknown): p is number[] => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number' && Number.isFinite(n)) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  if (value.geometry.type === 'Point') {
    if (!pair(value.geometry.coordinates) || !Number.isSafeInteger(value.radius_meters) || value.radius_meters < 1 || value.radius_meters > 50000) contractError();
  } else if (value.geometry.type === 'Polygon') {
    if (value.radius_meters !== null || !Array.isArray(value.geometry.coordinates) || !value.geometry.coordinates.length || value.geometry.coordinates.length > 100) contractError();
    for (const ring of value.geometry.coordinates) if (!Array.isArray(ring) || ring.length < 4 || ring.length > 10000 || !ring.every(pair) || taskingCanonical(ring[0]) !== taskingCanonical(ring[ring.length - 1])) contractError();
  } else contractError();
}
export function assertC5iSnapshot(value: unknown): asserts value is C5iSnapshot {
  exact(value, ['rows', 'datasets', 'scope', 'acquired_at', 'complete']); assertC5iScope(value.scope); timestamp(value.acquired_at);
  if (value.complete !== true || !Array.isArray(value.rows) || value.rows.length > C5I_CAPACITY || !Array.isArray(value.datasets)) contractError();
  value.rows.forEach(assertC5iRow);
  if (new Set(value.rows.map(c5iRecordRef)).size !== value.rows.length) contractError();
  const ids: string[] = [];
  for (const d of value.datasets) { exact(d, ['id', 'revision', 'temporal_start', 'temporal_end']); reference(d.id); text(d.revision, 300); for (const k of ['temporal_start', 'temporal_end']) if (d[k] !== null) text(d[k], 100); ids.push(d.id); }
  if (new Set(ids).size !== ids.length || taskingCanonical([...ids].sort()) !== taskingCanonical([...value.scope.dataset_ids].sort()) || value.rows.some((r: C5iRow) => !ids.includes(r.dataset_id))) contractError();
}
export function c5iTime(row: C5iRow): { state: 'KNOWN' | 'MISSING' | 'INVALID' | 'AMBIGUOUS'; minute: number | null } {
  if (row.occurred_time === null) return { state: 'MISSING', minute: null };
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,6})?)?$/.exec(row.occurred_time);
  if (!match) return { state: 'INVALID', minute: null };
  if (Number(match[1]) === 0 && Number(match[2]) === 0 && Number(match[3] ?? 0) === 0 && !row.midnight_confirmed) return { state: 'AMBIGUOUS', minute: null };
  return { state: 'KNOWN', minute: Number(match[1]) * 60 + Number(match[2]) };
}
const normal = (s: string) => s.normalize('NFKC').trim().toLocaleLowerCase('es-MX').replace(/\s+/g, ' ');
/** Originals remain in the snapshot. Families require strong shared identity, not merely proximity/text. */
export function prepareC5iBatch(snapshotInput: C5iSnapshot, tasking: IntelligenceTasking, evaluations: ReadonlyMap<string, SourceEvaluation | null>, now = new Date()): C5iPrepared {
  assertC5iSnapshot(snapshotInput); const snapshot = structuredClone(snapshotInput), binding = c5iBinding(tasking);
  if (taskingCanonical(binding) !== taskingCanonical(snapshot.scope.binding) || !tasking.payload.collection_plan.some(p => p.source === 'C5I')) contractError();
  const p = tasking.payload, records: CurationRecord[] = snapshot.rows.map(row => {
    const ref = c5iRecordRef(row), coords = row.latitude !== null && row.longitude !== null;
    const validDate = validTaskingDate(row.occurred_on);
    const thematic = !p.event_keywords.length || p.event_keywords.some(k => normal(row.category).includes(normal(k)));
    const municipality = p.municipio_key === null ? 'IN_SCOPE' : row.municipality === null ? 'UNKNOWN' : row.municipality === p.municipio_key ? 'IN_SCOPE' : 'OUT_OF_SCOPE';
    const neighborhood = p.colonia === null ? 'IN_SCOPE' : row.place_label === null ? 'UNKNOWN' : normal(row.place_label) === normal(p.colonia) ? 'IN_SCOPE' : 'OUT_OF_SCOPE';
    const territorial = [municipality, neighborhood].includes('OUT_OF_SCOPE') ? 'OUT_OF_SCOPE' : [municipality, neighborhood].includes('UNKNOWN') ? 'UNKNOWN' : 'IN_SCOPE';
    return { id: ref, source_class: 'REGISTRO_OPERATIVO_C5I', source_record_ref: ref, original_ref: 'original:' + ref, original_sha256: c5iDigest(row),
      observation: { summary: 'Registro de ' + row.category + ' sujeto al alcance y evaluación declarados.', category: row.category, place_label: row.place_label, occurred_on: row.occurred_on },
      evaluation: structuredClone(evaluations.get(ref) ?? null),
      eligibility: { temporal: validDate && row.occurred_on! >= p.observation_period.date_from && row.occurred_on! <= p.observation_period.date_to ? 'IN_SCOPE' : validDate ? 'OUT_OF_SCOPE' : 'UNKNOWN', spatial: territorial === 'OUT_OF_SCOPE' || row.spatial_match === false ? 'OUT_OF_SCOPE' : coords && territorial === 'IN_SCOPE' && row.spatial_match === true ? 'IN_SCOPE' : 'UNKNOWN', thematic: thematic ? 'IN_SCOPE' : 'OUT_OF_SCOPE', requires_coordinates: true, coordinates_verified: coords },
      relevance: { level: 'MEDIA', rationale: 'Coincidencia territorial, temporal y temática determinista; no acredita causalidad ni hipótesis.', relevant: thematic }, family: null };
  });
  const strong = new Map<string, string[]>(), weak = new Map<string, string[]>();
  for (const row of snapshot.rows) {
    const ref = c5iRecordRef(row), time = c5iTime(row);
    if (!validTaskingDate(row.occurred_on) || row.latitude === null) continue;
    const features = [row.occurred_on, row.occurred_time, normal(row.category), row.latitude, row.longitude];
    const key = c5iDigest(features); weak.set(key, [...(weak.get(key) ?? []), ref]);
    if (time.state !== 'KNOWN') continue;
    // Shared original fingerprint OR an exact source folio, plus all event attributes.
    const identities = ['fingerprint:' + row.source_fingerprint, ...(row.folio ? ['folio:' + normal(row.folio)] : [])];
    for (const identity of identities) { const k = c5iDigest([identity, features]); strong.set(k, [...(strong.get(k) ?? []), ref]); }
  }
  // Connected components merge overlapping strong identities deterministically.
  const parent = new Map(records.map(r => [r.id, r.id]));
  const root = (id: string): string => { let x = id; while (parent.get(x) !== x) x = parent.get(x)!; return x; };
  for (const members of strong.values()) for (const id of members.slice(1)) { const roots = [root(members[0]), root(id)].sort(); parent.set(roots[1], roots[0]); }
  const groups = new Map<string, string[]>(); for (const r of records) { const id = root(r.id); groups.set(id, [...(groups.get(id) ?? []), r.id]); }
  for (const members of groups.values()) if (members.length > 1) for (const id of members) records.find(r => r.id === id)!.family = { id: 'c5i-family:' + c5iDigest([...members].sort()).slice(0, 24), canonical_record_id: [...members].sort()[0], confirmed: true, rule_ref: 'C5I_STRONG_EVENT_IDENTITY_V1' };
  const candidates = [...weak.values()].filter(m => m.length > 1 && new Set(m.map(root)).size > 1).map(members => ({ members: [...members].sort(), reason: 'INCOMPLETE_IDENTITY' as const, confirmed: false as const }));
  const valid = snapshot.rows.map(r => r.occurred_on).filter((d): d is string => validTaskingDate(d) && d >= '2015-01-01' && d <= p.cutoff_date).sort();
  const unknown = { state: 'UNKNOWN' as const, value: null, timezone: null }, range = valid.length ? { state: 'DECLARED' as const, from: valid[0], to: valid[valid.length - 1] } : { state: 'UNKNOWN' as const, from: null, to: null };
  const batch: C5iPrepared['batch'] = { capture: {
    schema: 'COLLECTION_CAPTURE_CONTRACT_V1', capture_id: 'c5i-capture:' + c5iDigest(snapshot).slice(0, 24), project_id: tasking.project_id, binding, source_kind: 'C5I', custodial_project_id: snapshot.scope.custodial_project_id,
    provider: 'C5i · incidencia institucional', dataset: 'INCIDENCE · datasets autorizados', revision: 'c5i-revision:' + c5iDigest(snapshot.datasets).slice(0, 24), source_record_ref: 'c5i-cohort:' + c5iDigest(snapshot.scope.dataset_ids).slice(0, 24), original_ref: 'c5i-original:' + c5iDigest(snapshot).slice(0, 24), original_sha256: c5iDigest(snapshot),
    times: { occurred_at: { ...unknown }, published_at: { ...unknown }, captured_at: { ...unknown }, acquired_at: { state: 'VERIFIED', value: snapshot.acquired_at, timezone: p.timezone }, reference_period: range },
    coverage: { requested_filters: ['Periodo, tema y geografía confirmados por tasking'], applied_filters: ['Adquisición íntegra de datasets autorizados; filtros analíticos posteriores por registro'], requested_window: { state: 'DECLARED', from: p.observation_period.date_from, to: p.observation_period.date_to }, effective_window: range, spatial_scope: snapshot.scope.spatial_scope, completeness: 'PARTIAL', limitations: ['Cobertura del acervo disponible; no acredita exhaustividad de hechos ni duplicados históricos retirados.'] },
    acquisition: { state: snapshot.rows.length ? 'SUCCESS' : 'NO_DATA', reason: 'AUTHORIZED_DATASET_COHORT_READ' }, evaluation_ref: null, origin_review_state: 'NOT_AUTOMATICALLY_VALIDATED' }, records,
    date_policy: { basis: 'OCCURRED_ON', required: true, minimum: '2015-01-01', cutoff: p.cutoff_date, rationale: 'Corte operativo y fecha del hecho; sin sustituir por adquisición o publicación.' } };
  assertCurationBatch(batch, now); return { batch, snapshot, candidates };
}
