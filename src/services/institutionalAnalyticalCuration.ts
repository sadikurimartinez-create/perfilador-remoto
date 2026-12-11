import 'server-only';
import { randomUUID } from 'node:crypto';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { requireConfirmedIntelligenceTasking, checkedTasking } from './institutionalIntelligenceTasking';
import { analyticalBinding, analyticalDigest, analyticalTechnicalAnnexStore, assertAnalyticalAnnex, type AnalyticalAnnexStore } from './analyticalTechnicalAnnex';
import { taskingCanonical } from '@/utils/intelligenceTasking';
import { assertCurationBatch, curateSourceBatch, curationGap } from '@/utils/sourceCurationPipeline';
import { analyticalSiftingGate } from '@/utils/analyticalSiftingGate';
import { buildCleanAnalyticalBundle } from '@/utils/cleanAnalyticalBundle';
import { contractError, reference } from '@/utils/collectionCaptureContract';
import { CURATION_SOURCES, type AnalyticalAnnex, type CurationGap, type CurationReader, type PipelineResult } from '@/types/sourceCuration';

type Dependencies = { authorize: typeof authorizeInstitutionalProjectAccess; tasking: typeof requireConfirmedIntelligenceTasking; store: AnalyticalAnnexStore; now: () => Date; uuid: () => string };
/** Server entry point only. Readers are internal capabilities supplied by future authorized adapters, never JSON/client input. */
export async function executeInstitutionalAnalyticalCuration(input: { projectId: string; session: unknown; readers: readonly CurationReader[] }, overrides: Partial<Dependencies> = {}) {
  const deps = { authorize: authorizeInstitutionalProjectAccess, tasking: requireConfirmedIntelligenceTasking, store: analyticalTechnicalAnnexStore, now: () => new Date(), uuid: randomUUID, ...overrides };
  const access = await deps.authorize({ projectId: input.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
  if (!access.allowed) throw Error('CURATION_ACCESS_DENIED');
  const confirmed = checkedTasking(await deps.tasking(access.projectId, input.session), access.projectId, deps.now()), binding = analyticalBinding(confirmed);
  if (!Array.isArray(input.readers) || input.readers.length > 8 || new Set(input.readers.map(r => r.source)).size !== input.readers.length) contractError();
  const pipelines: PipelineResult[] = [], gaps: CurationGap[] = [], accepted: CurationReader[] = [];
  for (const source of new Set(confirmed.payload.collection_plan.map(p => p.source))) if (!input.readers.some(r => r.source === source)) gaps.push(curationGap(source, 'NOT_ACQUIRED'));
  const checkpoint = async () => {
    const fresh = await deps.authorize({ projectId: access.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
    if (!fresh.allowed || fresh.actor.institutionalUserId !== access.actor.institutionalUserId || fresh.actor.role !== access.actor.role) throw Error('CURATION_ACCESS_CHANGED');
    const current = checkedTasking(await deps.tasking(access.projectId, input.session), access.projectId, deps.now());
    if (taskingCanonical(analyticalBinding(current)) !== taskingCanonical(binding)) throw Error('CURATION_TASKING_CHANGED');
  };
  const sourceGrant = async (reader: CurationReader) => {
    const grant = await deps.authorize({ projectId: reader.custodial_project_id, sessionToken: input.session, action: 'READ' });
    return grant.allowed && grant.projectId === reader.custodial_project_id && grant.actor.institutionalUserId === access.actor.institutionalUserId && grant.actor.role === access.actor.role;
  };
  for (const reader of input.readers) {
    if (!CURATION_SOURCES.includes(reader.source) || !confirmed.payload.collection_plan.some(p => p.source === reader.source) || typeof reader.read !== 'function' || typeof reader.assertCurrent !== 'function') contractError(); reference(reader.custodial_project_id);
    await checkpoint();
    if (!await sourceGrant(reader)) { gaps.push(curationGap(reader.source, 'ACCESS_DENIED')); continue; }
    let raw: unknown;
    try { raw = await reader.read(structuredClone(confirmed)); } catch { gaps.push(curationGap(reader.source, 'API_UNAVAILABLE')); continue; }
    try { assertCurationBatch(raw, deps.now()); } catch { gaps.push(curationGap(reader.source, 'INVALID_CAPTURE')); continue; }
    raw = structuredClone(raw);
    assertCurationBatch(raw, deps.now());
    if (raw.capture.project_id !== access.projectId || raw.capture.source_kind !== reader.source || raw.capture.custodial_project_id !== reader.custodial_project_id || taskingCanonical(raw.capture.binding) !== taskingCanonical(binding)) throw Error('CURATION_SOURCE_BINDING_CHANGED');
    if (raw.date_policy.cutoff !== null && raw.date_policy.cutoff > confirmed.payload.cutoff_date) throw Error('CURATION_CUTOFF_CHANGED');
    await checkpoint(); if (!await sourceGrant(reader)) throw Error('CURATION_ACCESS_CHANGED');
    if (!await reader.assertCurrent(structuredClone(raw.capture))) throw Error('CURATION_ORIGINAL_CHANGED');
    pipelines.push(curateSourceBatch(raw, deps.now())); accepted.push(reader);
  }
  const gate = analyticalSiftingGate(pipelines, gaps), exportId = deps.uuid();
  const bundle = buildCleanAnalyticalBundle(confirmed, gate, 'analytical-annex:' + exportId);
  const annex: AnalyticalAnnex = { schema: 'ANALYTICAL_TECHNICAL_ANNEX_V1', export_id: exportId, project_id: access.projectId, actor_id: 'user:' + access.actor.institutionalUserId, created_at: deps.now().toISOString(), binding, clean_sha256: analyticalDigest(bundle), pipelines: gate.pipelines, gaps: gate.gaps };
  assertAnalyticalAnnex(annex);
  const verifySources = async () => {
    await checkpoint();
    for (const reader of accepted) {
      if (!await sourceGrant(reader)) throw Error('CURATION_ACCESS_CHANGED');
      if (!await reader.assertCurrent(structuredClone(pipelines.find(p => p.capture.source_kind === reader.source)!.capture))) throw Error('CURATION_ORIGINAL_CHANGED');
    }
  };
  await verifySources();
  // Persist and independently read back before exposing any clean evidence. Failure is never success/partial success.
  try { await deps.store.save(structuredClone(annex)); const stored = await deps.store.read(access.projectId, exportId); assertAnalyticalAnnex(stored); if (analyticalDigest(stored) !== analyticalDigest(annex)) throw Error('MISMATCH'); }
  catch { throw Error('CURATION_BACKING_NOT_PERSISTED'); }
  await verifySources();
  return { status: gate.status, bundle }; // No annex, bindings, originals, hashes or raw errors cross this return boundary.
}
