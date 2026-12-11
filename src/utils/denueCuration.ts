import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationBatch, CurationRecord, SourceEvaluation } from '@/types/sourceCuration';
import { inegiBinding, inegiCapture, inegiDigest, type DenueSourceSnapshot, type DenueInventoryRow, type DenuePrepared, type DenueCategoryEvidence } from '@/types/inegiCuration';
import { assertCurationBatch } from './sourceCurationPipeline';
import { assessDenueCategory } from './denueOperationalCategories';
import { contractError, digest, exact, reference, text, timestamp } from './collectionCaptureContract';
import { validTaskingDate } from './intelligenceTasking';

export function assertDenueSourceSnapshot(value: unknown): asserts value is DenueSourceSnapshot {
  exact(value, ['schema', 'project_id', 'context_id', 'blob_sha256', 'geography_fingerprint', 'radius_meters', 'query_references', 'incorporated_at', 'rows', 'original_count', 'upstream_exclusions']);
  if (value.schema !== 'DENUE_CURATION_SOURCE_V1' || value.upstream_exclusions !== 'UNKNOWN' || !Number.isSafeInteger(value.radius_meters) || value.radius_meters < 1 || !Number.isSafeInteger(value.original_count) || value.original_count < 0 || !Array.isArray(value.rows) || value.rows.length > 5000 || value.rows.length !== value.original_count) contractError();
  reference(value.project_id); [value.context_id, value.blob_sha256, value.geography_fingerprint].forEach(digest); timestamp(value.incorporated_at);
  if (!Array.isArray(value.query_references) || value.query_references.length > 5000) contractError(); value.query_references.forEach(reference);
  const ids = new Set<string>();
  for (const r of value.rows) {
    exact(r, ['record_id', 'source_identity', 'strong_identity', 'name', 'activity_code', 'activity_label', 'address', 'latitude', 'longitude', 'observed_at', 'acquired_at']);
    reference(r.record_id); reference(r.source_identity); if (ids.has(r.record_id)) contractError(); ids.add(r.record_id);
    if (typeof r.strong_identity !== 'boolean' || r.strong_identity && r.source_identity.startsWith('denue:derived:') || r.activity_code !== null && !/^\d{6}$/.test(r.activity_code)) contractError();
    ['name', 'activity_label', 'address'].forEach(k => text(r[k], 1000));
    for (const [k, max] of [['latitude', 90], ['longitude', 180]] as const) if (r[k] !== null && (typeof r[k] !== 'number' || !Number.isFinite(r[k]) || Math.abs(r[k]) > max)) contractError();
    if ((r.latitude === null) !== (r.longitude === null)) contractError();
    for (const k of ['observed_at', 'acquired_at']) if (r[k] !== null) text(r[k], 100);
  }
}
export function denueOriginalHash(row: DenueInventoryRow, snapshot: DenueSourceSnapshot) { return inegiDigest({ row, original: snapshot.blob_sha256 }); }
export function denueObservationDate(value: string | null, timezone: string): string | null {
  if (value === null) return null;
  // The shared guard narrows to string rather than a branded date; avoid excluding timestamp strings in its false branch.
  if (validTaskingDate(value as unknown)) return value;
  try { timestamp(value); return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value)); } catch { return null; }
}
/** Spatial decisions come from a trusted canonical capability, never geocoding a name. */
export function prepareDenueCuration(snapshot: DenueSourceSnapshot, t: IntelligenceTasking, custodian: string, spatial: ReadonlyMap<string, boolean | null>, evaluations: ReadonlyMap<string, SourceEvaluation | null>, evidence: ReadonlyMap<string, DenueCategoryEvidence | null>, acquiredAt: string, now = new Date()): DenuePrepared {
  assertDenueSourceSnapshot(snapshot); if (snapshot.project_id !== t.project_id) contractError();
  const records: CurationRecord[] = snapshot.rows.map(row => {
    const day = denueObservationDate(row.observed_at, t.payload.timezone);
    const match = spatial.get(row.record_id), coordinates = row.latitude !== null && row.longitude !== null;
    // Inventory observation date is not evidence of hours/opening. Acquisition never fills a missing observation.
    const temporal = day && validTaskingDate(day) ? day <= t.payload.cutoff_date ? 'IN_SCOPE' : 'OUT_OF_SCOPE' : 'UNKNOWN';
    return { id: row.record_id, source_class: 'ESTABLECIMIENTO_DENUE_CONTEXTO', source_record_ref: row.record_id, original_ref: 'original:' + row.record_id, original_sha256: denueOriginalHash(row, snapshot),
      observation: { summary: 'Establecimiento del catálogo DENUE; su actividad y proximidad no son evidencia criminal.', category: row.activity_code ?? 'Giro no informado', place_label: null, occurred_on: null }, evaluation: structuredClone(evaluations.get(row.record_id) ?? null),
      eligibility: { temporal, spatial: coordinates ? match === true ? 'IN_SCOPE' : match === false ? 'OUT_OF_SCOPE' : 'UNKNOWN' : 'UNKNOWN', thematic: 'IN_SCOPE', requires_coordinates: true, coordinates_verified: coordinates },
      relevance: { level: 'MEDIA', rationale: 'Contexto económico de la geografía confirmada; categorización sustantiva requiere revisión PPC separada.', relevant: true }, family: null };
  });
  const families = new Map<string, DenueInventoryRow[]>();
  for (const row of snapshot.rows) if (row.strong_identity) families.set(row.source_identity, [...(families.get(row.source_identity) ?? []), row]);
  for (const members of families.values()) if (members.length > 1) {
    const same = members.every(r => inegiDigest([r.activity_code, r.latitude, r.longitude, r.observed_at]) === inegiDigest([members[0].activity_code, members[0].latitude, members[0].longitude, members[0].observed_at]));
    if (!same) { for (const row of members) records.find(r => r.id === row.record_id)!.eligibility.spatial = 'UNKNOWN'; continue; }
    const canonical = members.map(r => r.record_id).sort()[0];
    for (const row of members) records.find(r => r.id === row.record_id)!.family = { id: 'denue-family:' + inegiDigest(row.source_identity).slice(0, 24), canonical_record_id: canonical, confirmed: true, rule_ref: 'DENUE_STRONG_IDENTITY_V1' };
  }
  const assignments = snapshot.rows.map(row => assessDenueCategory(row, t, evidence.get(row.record_id) ?? null));
  const batch: CurationBatch = { capture: inegiCapture(t, 'DENUE', custodian, snapshot, acquiredAt, records.length > 0), records, date_policy: { basis: 'NOT_APPLICABLE', required: false, minimum: null, cutoff: null, rationale: 'Fecha del catálogo y adquisición separadas de un hecho; no aplicar límite operativo C5i.' } };
  assertCurationBatch(batch, now); return { source: 'DENUE', snapshot: structuredClone(snapshot), binding: inegiBinding(t), timezone: t.payload.timezone, batch, assignments, category_evidence: snapshot.rows.map(row => structuredClone(evidence.get(row.record_id) ?? null)) };
}
