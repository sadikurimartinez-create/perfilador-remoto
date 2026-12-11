import 'server-only';
import { createHash } from 'node:crypto';
import { getInstitutionalAdminBucket } from '@/lib/firebaseAdmin';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { requireConfirmedIntelligenceTasking } from './institutionalIntelligenceTasking';
import type { AnalyticalAnnex, CaptureBinding, CurationGap, PipelineResult } from '@/types/sourceCuration';
import { assertBinding, assertCollectionCapture, digest, exact, reference, timestamp, contractError } from '@/utils/collectionCaptureContract';
import { assertSourceEvaluation } from '@/utils/sourceEvaluation';
import { taskingCanonical } from '@/utils/intelligenceTasking';
import { analyticalSiftingGate } from '@/utils/analyticalSiftingGate';

export const analyticalDigest = (value: unknown) => createHash('sha256').update(taskingCanonical(value)).digest('hex');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function analyticalBinding(tasking: Awaited<ReturnType<typeof requireConfirmedIntelligenceTasking>>): CaptureBinding {
  return { tasking_id: tasking.tasking_id, tasking_version: tasking.version, tasking_sha256: tasking.content_sha256, geography_ref: tasking.bindings.geography_id, geography_revision: tasking.bindings.geography_revision, contextual_area_ref: tasking.bindings.contextual_area_ref };
}
export interface AnalyticalAnnexStore { save(value: AnalyticalAnnex): Promise<void>; custodians(projectId: string, exportId: string): Promise<string[]>; read(projectId: string, exportId: string): Promise<AnalyticalAnnex>; }
function artifactPath(projectId: string, exportId: string) { reference(projectId); if (!uuid.test(exportId)) contractError(); return 'analytical-technical-annexes/' + projectId + '/' + exportId + '.json'; }
/** B is a whitelist of typed provenance, never an arbitrary API response or credentials dump. */
export function assertAnalyticalAnnex(value: unknown): asserts value is AnalyticalAnnex {
  exact(value, ['schema', 'export_id', 'project_id', 'actor_id', 'created_at', 'binding', 'clean_sha256', 'pipelines', 'gaps']);
  if (value.schema !== 'ANALYTICAL_TECHNICAL_ANNEX_V1' || !uuid.test(value.export_id) || typeof value.actor_id !== 'string' || !/^user:[A-Za-z0-9:._-]+$/.test(value.actor_id)) contractError();
  reference(value.project_id); timestamp(value.created_at); assertBinding(value.binding); digest(value.clean_sha256);
  if (!Array.isArray(value.pipelines) || value.pipelines.length > 8 || !Array.isArray(value.gaps)) contractError();
  for (const p of value.pipelines as PipelineResult[]) {
    assertCollectionCapture(p.capture);
    if (p.capture.project_id !== value.project_id || taskingCanonical(p.capture.binding) !== taskingCanonical(value.binding)) contractError();
    for (const r of p.admitted) if (r.evaluation) assertSourceEvaluation(r.evaluation);
  }
  analyticalSiftingGate(value.pipelines, value.gaps);
  // Reject secret-bearing values even in fields otherwise permitted in B. Hashes and opaque refs are allowed here.
  if (/-----BEGIN|\bBearer\s|(?:access[_ -]?token|refresh[_ -]?token|private[_ -]?key|client[_ -]?secret|api[_ -]?key|password|cookie|authorization|wa5_hmac_secret)["'\s]*[:=]/i.test(JSON.stringify(value))) contractError();
}
/** Private deny-by-default namespace; no download token or signed public URL. */
export const analyticalTechnicalAnnexStore: AnalyticalAnnexStore = {
  async save(value) {
    assertAnalyticalAnnex(value); const bytes = Buffer.from(taskingCanonical(value)), hash = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length > 18 * 1024 * 1024) throw Error('ANALYTICAL_ANNEX_CAPACITY');
    const file = getInstitutionalAdminBucket().file(artifactPath(value.project_id, value.export_id));
    try { await file.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 }, metadata: { contentType: 'application/json', cacheControl: 'private, no-store', metadata: { sha256: hash, projectId: value.project_id, exportId: value.export_id, kind: 'ANALYTICAL_TECHNICAL_ANNEX', custodians: JSON.stringify([...new Set(value.pipelines.map(p => p.capture.custodial_project_id))].sort()) } } }); }
    catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || Number(error.code) !== 412) throw Error('ANALYTICAL_ANNEX_PERSISTENCE_FAILED');
      const existing = await this.read(value.project_id, value.export_id);
      if (analyticalDigest(existing) !== hash) throw Error('ANALYTICAL_ANNEX_IMMUTABLE_CONFLICT');
    }
  },
  async custodians(projectId, exportId) {
    const [metadata] = await getInstitutionalAdminBucket().file(artifactPath(projectId, exportId)).getMetadata();
    if (metadata.metadata?.projectId !== projectId || metadata.metadata?.exportId !== exportId || metadata.metadata?.kind !== 'ANALYTICAL_TECHNICAL_ANNEX') throw Error('ANALYTICAL_ANNEX_INTEGRITY');
    const ids: unknown = JSON.parse(String(metadata.metadata?.custodians));
    if (!Array.isArray(ids) || ids.length > 8 || new Set(ids).size !== ids.length) contractError(); ids.forEach(reference); return ids;
  },
  async read(projectId, exportId) {
    const file = getInstitutionalAdminBucket().file(artifactPath(projectId, exportId)), [metadata] = await file.getMetadata();
    const size = Number(metadata.size);
    if (!Number.isSafeInteger(size) || size <= 0 || size > 18 * 1024 * 1024 || metadata.metadata?.projectId !== projectId || metadata.metadata?.exportId !== exportId || metadata.metadata?.kind !== 'ANALYTICAL_TECHNICAL_ANNEX') throw Error('ANALYTICAL_ANNEX_INTEGRITY');
    const [bytes] = await file.download();
    if (bytes.length !== size || createHash('sha256').update(bytes).digest('hex') !== metadata.metadata?.sha256) throw Error('ANALYTICAL_ANNEX_INTEGRITY');
    const value: unknown = JSON.parse(bytes.toString('utf8')); assertAnalyticalAnnex(value);
    if (JSON.stringify([...new Set(value.pipelines.map(p => p.capture.custodial_project_id))].sort()) !== metadata.metadata?.custodians) throw Error('ANALYTICAL_ANNEX_INTEGRITY');
    if (value.project_id !== projectId || value.export_id !== exportId) throw Error('ANALYTICAL_ANNEX_INTEGRITY'); return value;
  },
};
type ResolveDependencies = { authorize: typeof authorizeInstitutionalProjectAccess; tasking: typeof requireConfirmedIntelligenceTasking; store: AnalyticalAnnexStore };
export async function resolveAnalyticalTechnicalAnnex(input: { projectId: string; exportId: string; session: unknown }, overrides: Partial<ResolveDependencies> = {}) {
  const deps = { authorize: authorizeInstitutionalProjectAccess, tasking: requireConfirmedIntelligenceTasking, store: analyticalTechnicalAnnexStore, ...overrides };
  const access = await deps.authorize({ projectId: input.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
  if (!access.allowed) throw Error('ANALYTICAL_ANNEX_ACCESS_DENIED');
  const tasking = await deps.tasking(access.projectId, input.session), expected = analyticalBinding(tasking);
  const ids = await deps.store.custodians(access.projectId, input.exportId);
  for (const id of ids) {
    const grant = await deps.authorize({ projectId: id, sessionToken: input.session, action: 'READ' });
    if (!grant.allowed || grant.actor.institutionalUserId !== access.actor.institutionalUserId) throw Error('ANALYTICAL_ANNEX_ACCESS_DENIED');
  }
  const value = await deps.store.read(access.projectId, input.exportId); assertAnalyticalAnnex(value);
  if (value.project_id !== access.projectId || value.export_id !== input.exportId || taskingCanonical(value.binding) !== taskingCanonical(expected) || taskingCanonical([...new Set(value.pipelines.map(p => p.capture.custodial_project_id))].sort()) !== taskingCanonical([...ids].sort())) throw Error('ANALYTICAL_ANNEX_BINDING_CHANGED');
  for (const id of ids) { const grant = await deps.authorize({ projectId: id, sessionToken: input.session, action: 'READ' }); if (!grant.allowed || grant.actor.institutionalUserId !== access.actor.institutionalUserId) throw Error('ANALYTICAL_ANNEX_ACCESS_DENIED'); }
  const fresh = await deps.authorize({ projectId: access.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
  if (!fresh.allowed || fresh.actor.institutionalUserId !== access.actor.institutionalUserId || fresh.actor.role !== access.actor.role || taskingCanonical(analyticalBinding(await deps.tasking(access.projectId, input.session))) !== taskingCanonical(expected)) throw Error('ANALYTICAL_ANNEX_ACCESS_DENIED');
  return structuredClone(value);
}
// Keep these types available to adapters without adding untyped backing fields.
export type AnalyticalBackingSources = { pipelines: PipelineResult[]; gaps: CurationGap[] };
