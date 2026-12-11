import 'server-only';
import type { CaptureBinding } from '@/types/sourceCuration';
import { inegiDigest, type InegiTechnicalBacking, type DenuePrepared } from '@/types/inegiCuration';
import { assertBinding, contractError, digest, exact, reference, timestamp, object } from '@/utils/collectionCaptureContract';
import { assertCurationBatch, curateSourceBatch } from '@/utils/sourceCurationPipeline';
import { isScinceCompactSnapshotV2 } from '@/utils/scinceCompactSnapshot';
import { assertScinceMetric, scinceUrbanSourceProof } from '@/utils/scinceCuration';
import { assertDenueCategoryAssignments } from '@/utils/denueOperationalCategories';
import { catalog } from '@/lib/scinceCatalogCore.cjs';
import { assertDenueSourceSnapshot, denueOriginalHash } from '@/utils/denueCuration';
import { taskingCanonical } from '@/utils/intelligenceTasking';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
type Metadata = { project: string; custodians: string[]; sha256: string };
export interface InegiPrivateObjects { createOnly(key: string, bytes: Uint8Array, metadata: Metadata): Promise<void>; headPrivate(key: string): Promise<Metadata>; readPrivate(key: string): Promise<{ bytes: Uint8Array; metadata: Metadata }>; }
export interface InegiBackingStore { save(value: InegiTechnicalBacking): Promise<void>; custodians(projectId: string, id: string): Promise<string[]>; read(projectId: string, id: string): Promise<InegiTechnicalBacking>; }
export const inegiCustodians = (v: InegiTechnicalBacking) => [...new Set(v.entries.map(e => e.prepared.batch.capture.custodial_project_id))].sort();
function privateSafe(value: unknown, depth = 0): void {
  if (depth > 32) contractError();
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') { if (!Number.isFinite(value)) contractError(); return; }
  if (Array.isArray(value)) { if (value.length > 5000) contractError(); value.forEach(v => privateSafe(v, depth + 1)); return; }
  if (!object(value) || Object.getOwnPropertySymbols(value).length) contractError();
  for (const key of Object.getOwnPropertyNames(value)) {
    const normalized = key.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
    if (['__proto__', 'constructor', 'prototype'].includes(normalized) || /token|secret|password|credential|cookie|session|authorization|private.?key/i.test(normalized) || !('value' in Object.getOwnPropertyDescriptor(value, key)!)) contractError();
    privateSafe(value[key], depth + 1);
  }
}
/** Strict typed backing, not an arbitrary API dump; the materialized SCINCE context is not a member. */
export function assertInegiBacking(value: unknown): asserts value is InegiTechnicalBacking {
  exact(value, ['schema', 'export_id', 'project_id', 'actor_id', 'created_at', 'binding', 'common_annex_ref', 'common_clean_sha256', 'summary_sha256', 'entries', 'source_gaps']);
  if (value.schema !== 'INEGI_TECHNICAL_ANNEX_V1' || !uuid.test(value.export_id) || !/^user:[A-Za-z0-9:._-]+$/.test(value.actor_id) || !/^analytical-annex:[a-f0-9-]{36}$/.test(value.common_annex_ref)) contractError();
  reference(value.project_id); timestamp(value.created_at); assertBinding(value.binding); digest(value.common_clean_sha256); digest(value.summary_sha256);
  if (!Array.isArray(value.entries) || value.entries.length > 2 || !Array.isArray(value.source_gaps) || value.source_gaps.length > 20 || new Set(value.entries.map(e => e.prepared.source)).size !== value.entries.length) contractError();
  for (const entry of value.entries) {
    exact(entry, ['prepared', 'pipeline']); const p = entry.prepared;
    if (p.source === 'SCINCE') {
      exact(p, ['source', 'snapshot', 'urban', 'binding', 'batch', 'metrics', 'selected_codes']);
      if (!isScinceCompactSnapshotV2(p.snapshot) || p.snapshot.ppcReview.status !== 'INCORPORATED' || p.snapshot.freshness.status !== 'CURRENT' || p.snapshot.projectBinding.projectId !== value.project_id || p.snapshot.geographyBinding.geographyId !== value.binding.geography_ref || !Array.isArray(p.metrics) || p.metrics.length > 5000 || !Array.isArray(p.selected_codes) || p.selected_codes.length > 6 || new Set(p.metrics.map(m => m.code)).size !== p.metrics.length) contractError(); p.metrics.forEach(assertScinceMetric);
      exact(p.urban, ['source_url', 'package_sha256', 'dictionary_sha256', 'csv_sha256', 'selected_keys', 'matched_rows', 'columns']); [p.urban.package_sha256, p.urban.dictionary_sha256, p.urban.csv_sha256].forEach(digest);
      if (inegiDigest(p.urban) !== inegiDigest(scinceUrbanSourceProof(p.snapshot))) contractError();
      const variables = catalog.variables.filter(v => v.statisticalType !== 'IDENTIFIER');
      for (const m of p.metrics.filter(m => m.source === 'CPV2020')) {
        const index = variables.findIndex(v => v.variableCode === m.code);
        if (index < 0 || m.label !== variables[index].officialName || m.unit !== variables[index].unit || m.universe !== variables[index].universe || m.value !== null && (m.value !== p.snapshot.officialBaseProfile2020.aggregateValues[index] || m.method !== p.snapshot.officialBaseProfile2020.aggregateMethods[index])) contractError();
      }
      if (p.batch.capture.original_sha256 !== inegiDigest({ snapshot: p.snapshot, urban: p.urban }) || p.batch.records.length !== p.metrics.length) contractError();
      for (const r of p.batch.records) { const metric = p.metrics.find(m => 'scince-indicator:' + m.code === r.id); if (!metric || r.original_sha256 !== inegiDigest({ metric, source: p.batch.capture.original_sha256 })) contractError(); }
    } else if (p.source === 'DENUE') {
      exact(p, ['source', 'snapshot', 'binding', 'timezone', 'batch', 'assignments', 'category_evidence']); assertDenueSourceSnapshot(p.snapshot);
      try { new Intl.DateTimeFormat('en', { timeZone: p.timezone }); } catch { contractError(); }
      if (p.snapshot.project_id !== value.project_id || p.batch.capture.original_sha256 !== inegiDigest(p.snapshot) || p.batch.records.length !== p.snapshot.rows.length || !Array.isArray(p.assignments) || p.assignments.length !== p.snapshot.rows.length || !Array.isArray(p.category_evidence) || p.category_evidence.length !== p.snapshot.rows.length) contractError();
      for (const r of p.batch.records) { const row = p.snapshot.rows.find(row => row.record_id === r.id); if (!row || denueOriginalHash(row, p.snapshot) !== r.original_sha256) contractError(); }
      assertDenueCategoryAssignments(p as DenuePrepared, new Date(value.created_at));
    } else contractError();
    assertBinding(p.binding); assertCurationBatch(p.batch);
    if (p.batch.capture.source_kind !== p.source || p.batch.capture.project_id !== value.project_id || inegiDigest(p.binding) !== inegiDigest(value.binding) || inegiDigest(p.batch.capture.binding) !== inegiDigest(value.binding) || inegiDigest(curateSourceBatch(p.batch)) !== inegiDigest(entry.pipeline)) contractError();
  }
  for (const g of value.source_gaps) { exact(g, ['source', 'code']); if (!['SCINCE', 'DENUE'].includes(g.source)) contractError(); reference(g.code); }
  privateSafe(value);
  if (/-----BEGIN|\bBearer\s|(?:access[_ -]?token|refresh[_ -]?token|private[_ -]?key|client[_ -]?secret|api[_ -]?key|password|cookie|authorization|wa5_hmac_secret)\s*["']?\s*[:=]/i.test(JSON.stringify(value))) contractError();
}
function key(project: string, id: string) { reference(project); if (!uuid.test(id)) contractError(); return 'inegi-technical-annexes/' + project + '/' + id + '.json'; }
function metadata(m: Metadata, project: string) { exact(m, ['project', 'custodians', 'sha256']); if (m.project !== project || !Array.isArray(m.custodians) || m.custodians.length > 2 || new Set(m.custodians).size !== m.custodians.length) contractError(); m.custodians.forEach(reference); digest(m.sha256); }
export function createInegiBackingStore(io: InegiPrivateObjects): InegiBackingStore {
  return {
    async custodians(project, id) { const m = await io.headPrivate(key(project, id)); metadata(m, project); return [...m.custodians].sort(); },
    async save(value) {
      assertInegiBacking(value); const bytes = Buffer.from(taskingCanonical(value)); if (bytes.length > 18 * 1024 * 1024) throw Error('INEGI_BACKING_CAPACITY');
      try { await io.createOnly(key(value.project_id, value.export_id), bytes, { project: value.project_id, custodians: inegiCustodians(value), sha256: inegiDigest(value) }); }
      catch { const old = await this.read(value.project_id, value.export_id); if (inegiDigest(old) !== inegiDigest(value)) throw Error('INEGI_BACKING_IMMUTABLE_CONFLICT'); }
    },
    async read(project, id) {
      const blob = await io.readPrivate(key(project, id)); metadata(blob.metadata, project); if (!blob.bytes.length || blob.bytes.length > 18 * 1024 * 1024) throw Error('INEGI_BACKING_CAPACITY');
      const raw = Buffer.from(blob.bytes).toString('utf8'), value: unknown = JSON.parse(raw); assertInegiBacking(value);
      if (value.project_id !== project || value.export_id !== id || blob.metadata.sha256 !== inegiDigest(value) || inegiDigest([...blob.metadata.custodians].sort()) !== inegiDigest(inegiCustodians(value)) || raw !== taskingCanonical(value)) throw Error('INEGI_BACKING_INTEGRITY'); return structuredClone(value);
    },
  };
}
export async function resolveInegiBacking(input: { projectId: string; id: string; binding: CaptureBinding; custodians: string[] }, deps: { store: InegiBackingStore; checkpoint: () => Promise<void> }) {
  await deps.checkpoint(); const ids = await deps.store.custodians(input.projectId, input.id);
  if (inegiDigest([...ids].sort()) !== inegiDigest([...input.custodians].sort())) throw Error('INEGI_BACKING_ACCESS_DENIED');
  await deps.checkpoint(); const value = await deps.store.read(input.projectId, input.id); assertInegiBacking(value);
  if (value.project_id !== input.projectId || value.export_id !== input.id || inegiDigest(value.binding) !== inegiDigest(input.binding) || inegiDigest(inegiCustodians(value)) !== inegiDigest([...ids].sort())) throw Error('INEGI_BACKING_BINDING_CHANGED');
  await deps.checkpoint(); return structuredClone(value);
}
