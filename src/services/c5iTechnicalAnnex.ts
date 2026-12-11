import 'server-only';
import type { C5iTechnicalBacking } from '@/types/c5iCuration';
import type { CaptureBinding } from '@/types/sourceCuration';
import { assertBinding, contractError, digest, exact, reference, timestamp } from '@/utils/collectionCaptureContract';
import { assertC5iSnapshot, c5iDigest, c5iRecordRef } from '@/utils/c5iCuration';
import { assertCurationBatch, curateSourceBatch } from '@/utils/sourceCurationPipeline';
import { taskingCanonical } from '@/utils/intelligenceTasking';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export interface C5iBackingStore {
  save(value: C5iTechnicalBacking): Promise<void>;
  custodian(projectId: string, exportId: string): Promise<string>;
  read(projectId: string, exportId: string): Promise<C5iTechnicalBacking>;
}
/** Adapter contract must enforce private ACL, create-only and atomic metadata/body storage. No public URL. */
export interface C5iPrivateObjects {
  createOnly(key: string, bytes: Uint8Array, metadata: { project: string; custodian: string; sha256: string }): Promise<void>;
  headPrivate(key: string): Promise<{ project: string; custodian: string; sha256: string }>;
  readPrivate(key: string): Promise<{ bytes: Uint8Array; metadata: { project: string; custodian: string; sha256: string } }>;
}
export function assertC5iBacking(value: unknown): asserts value is C5iTechnicalBacking {
  exact(value, ['schema', 'export_id', 'project_id', 'actor_id', 'created_at', 'binding', 'common_annex_ref', 'common_clean_sha256', 'summary_sha256', 'snapshot', 'batch', 'pipeline', 'candidates']);
  if (value.schema !== 'C5I_TECHNICAL_ANNEX_V1' || !uuid.test(value.export_id) || !/^user:[A-Za-z0-9:._-]+$/.test(value.actor_id) || !/^analytical-annex:[a-f0-9-]{36}$/.test(value.common_annex_ref)) contractError();
  reference(value.project_id); timestamp(value.created_at); assertBinding(value.binding); digest(value.common_clean_sha256); digest(value.summary_sha256);
  assertC5iSnapshot(value.snapshot); assertCurationBatch(value.batch);
  if (value.batch.capture.source_kind !== 'C5I' || value.batch.capture.project_id !== value.project_id || value.batch.capture.custodial_project_id !== value.snapshot.scope.custodial_project_id || value.batch.capture.original_sha256 !== c5iDigest(value.snapshot) || c5iDigest(value.binding) !== c5iDigest(value.snapshot.scope.binding) || c5iDigest(value.binding) !== c5iDigest(value.batch.capture.binding) || c5iDigest(curateSourceBatch(value.batch)) !== c5iDigest(value.pipeline) || value.batch.records.length !== value.snapshot.rows.length) contractError();
  const raw = new Map(value.snapshot.rows.map(r => [c5iRecordRef(r), r]));
  for (const r of value.batch.records) if (!raw.has(r.id) || r.original_sha256 !== c5iDigest(raw.get(r.id))) contractError();
  if (!Array.isArray(value.candidates) || value.candidates.length > 5000) contractError();
  for (const c of value.candidates) { exact(c, ['members', 'reason', 'confirmed']); if (c.reason !== 'INCOMPLETE_IDENTITY' || c.confirmed !== false || !Array.isArray(c.members) || c.members.length < 2 || new Set(c.members).size !== c.members.length || c.members.some((id: string) => !raw.has(id))) contractError(); }
  if (/-----BEGIN|\bBearer\s|(?:access[_ -]?token|refresh[_ -]?token|private[_ -]?key|client[_ -]?secret|api[_ -]?key|password|cookie|authorization)\s*["']?\s*[:=]/i.test(JSON.stringify(value))) contractError();
}
function key(project: string, id: string) { reference(project); if (!uuid.test(id)) contractError(); return 'c5i-technical-annexes/' + project + '/' + id + '.json'; }
export function createC5iBackingStore(io: C5iPrivateObjects): C5iBackingStore {
  return {
    async custodian(projectId, id) {
      const metadata = await io.headPrivate(key(projectId, id));
      exact(metadata, ['project', 'custodian', 'sha256']); reference(metadata.custodian); digest(metadata.sha256);
      if (metadata.project !== projectId) throw Error('C5I_BACKING_INTEGRITY'); return metadata.custodian;
    },
    async save(value) {
      assertC5iBacking(value); const bytes = Buffer.from(taskingCanonical(value)); if (bytes.length > 18 * 1024 * 1024) throw Error('C5I_BACKING_CAPACITY');
      // createOnly conflicts are not silently accepted; independently compare immutable bytes.
      try { await io.createOnly(key(value.project_id, value.export_id), bytes, { project: value.project_id, custodian: value.snapshot.scope.custodial_project_id, sha256: c5iDigest(value) }); }
      catch { const previous = await this.read(value.project_id, value.export_id); if (c5iDigest(previous) !== c5iDigest(value)) throw Error('C5I_BACKING_IMMUTABLE_CONFLICT'); }
    },
    async read(projectId, id) {
      const blob = await io.readPrivate(key(projectId, id)); if (blob.bytes.length > 18 * 1024 * 1024 || !blob.bytes.length || blob.metadata.project !== projectId) throw Error('C5I_BACKING_INTEGRITY');
      const value: unknown = JSON.parse(Buffer.from(blob.bytes).toString('utf8')); assertC5iBacking(value);
      if (value.project_id !== projectId || value.export_id !== id || blob.metadata.custodian !== value.snapshot.scope.custodial_project_id || blob.metadata.sha256 !== c5iDigest(value) || Buffer.from(blob.bytes).toString('utf8') !== taskingCanonical(value)) throw Error('C5I_BACKING_INTEGRITY'); return structuredClone(value);
    },
  };
}
/** Caller supplies a live authorization/binding checkpoint; it runs before bytes are read and after. */
export async function resolveC5iBacking(input: { projectId: string; exportId: string; custodialProjectId: string; binding: CaptureBinding }, deps: { store: C5iBackingStore; checkpoint: () => Promise<void> }) {
  await deps.checkpoint();
  // Resolve custody from metadata before downloading the private body, rather than trusting a request identifier.
  if (await deps.store.custodian(input.projectId, input.exportId) !== input.custodialProjectId) throw Error('C5I_BACKING_ACCESS_DENIED');
  await deps.checkpoint(); const value = await deps.store.read(input.projectId, input.exportId); assertC5iBacking(value);
  if (value.project_id !== input.projectId || value.export_id !== input.exportId || value.snapshot.scope.custodial_project_id !== input.custodialProjectId || c5iDigest(value.binding) !== c5iDigest(input.binding)) throw Error('C5I_BACKING_BINDING_CHANGED');
  await deps.checkpoint(); return structuredClone(value);
}
