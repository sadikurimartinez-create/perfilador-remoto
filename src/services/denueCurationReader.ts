import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationReader } from '@/types/sourceCuration';
import { inegiDigest, type DenuePrepared, type DenueInventoryRow, type DenueCategoryEvidence, type InegiEvaluationReader } from '@/types/inegiCuration';
import { readDenueCurationSource, type DenueCurationPorts } from './denueCurationRepository';
import { prepareDenueCuration } from '@/utils/denueCuration';
import { curateSourceBatch } from '@/utils/sourceCurationPipeline';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';

export function createDenueCurationReader(deps: { custodian: string; session: unknown; authorize: typeof authorizeInstitutionalProjectAccess; ports: DenueCurationPorts; evaluationFor: InegiEvaluationReader; categoryFor: (row: DenueInventoryRow, tasking: IntelligenceTasking) => Promise<DenueCategoryEvidence | null>; spatialMatch: (row: DenueInventoryRow, tasking: IntelligenceTasking) => Promise<boolean | null>; sourceCurrent: (prepared: DenuePrepared) => Promise<boolean>; now: () => Date }) {
  let prepared: DenuePrepared | null = null;
  const reader: CurationReader = { source: 'DENUE', custodial_project_id: deps.custodian,
    async read(t) {
      prepared = null;
      const grant = await deps.authorize({ projectId: t.project_id, sessionToken: deps.session, action: 'GENERATE_REPORT' });
      if (!grant.allowed || grant.projectId !== t.project_id) throw Error('DENUE_CURATION_ACCESS_DENIED');
      const snapshot = await readDenueCurationSource(t.project_id, grant.project, deps.ports), spatial = new Map(), evaluations = new Map(), evidence = new Map();
      for (const row of snapshot.rows) { spatial.set(row.record_id, await deps.spatialMatch(structuredClone(row), structuredClone(t))); evidence.set(row.record_id, await deps.categoryFor(structuredClone(row), structuredClone(t))); }
      const pending = prepareDenueCuration(snapshot, t, deps.custodian, spatial, evaluations, evidence, deps.now().toISOString(), deps.now());
      for (const r of pending.batch.records) evaluations.set(r.source_record_ref, await deps.evaluationFor(r.source_record_ref, r.original_sha256, structuredClone(t)));
      const value = prepareDenueCuration(snapshot, t, deps.custodian, spatial, evaluations, evidence, pending.batch.capture.times.acquired_at.value!, deps.now());
      if (curateSourceBatch(value.batch, deps.now()).gaps.length + t.payload.collection_plan.length > 5000) throw Error('INEGI_CAPACITY_EXCEEDED');
      prepared = value; return structuredClone(value.batch);
    },
    async assertCurrent(capture) { return prepared !== null && inegiDigest(capture.binding) === inegiDigest(prepared.binding) && capture.original_sha256 === prepared.batch.capture.original_sha256 && await deps.sourceCurrent(structuredClone(prepared)); },
  };
  return { reader, privateSnapshot: () => prepared === null ? null : structuredClone(prepared) };
}
