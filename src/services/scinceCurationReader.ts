import 'server-only';
import type { CurationReader } from '@/types/sourceCuration';
import type { ScincePrepared, InegiEvaluationReader } from '@/types/inegiCuration';
import { inegiBinding, inegiDigest } from '@/types/inegiCuration';
import { readScinceCurationSource, type ScinceCurationPorts } from './scinceCurationRepository';
import { deriveScinceMetrics, prepareScinceCuration } from '@/utils/scinceCuration';
import { curateSourceBatch } from '@/utils/sourceCurationPipeline';

export function createScinceCurationReader(deps: { custodian: string; session: unknown; ports: ScinceCurationPorts; evaluationFor: InegiEvaluationReader; sourceCurrent: (prepared: ScincePrepared) => Promise<boolean>; now: () => Date }) {
  let prepared: ScincePrepared | null = null;
  const reader: CurationReader = { source: 'SCINCE', custodial_project_id: deps.custodian,
    async read(t) {
      prepared = null;
      const acquired = await readScinceCurationSource(t, deps.session, deps.ports);
      const { metrics, urban } = deriveScinceMetrics(acquired.snapshot, acquired.context);
      const input = { snapshot: acquired.snapshot, metrics, urban, custodian: deps.custodian, acquiredAt: deps.now().toISOString() };
      const pending = prepareScinceCuration(input, t, new Map(), deps.now()), evaluations = new Map();
      for (const r of pending.batch.records) evaluations.set(r.source_record_ref, await deps.evaluationFor(r.source_record_ref, r.original_sha256, structuredClone(t)));
      const value = prepareScinceCuration(input, t, evaluations, deps.now());
      if (curateSourceBatch(value.batch, deps.now()).gaps.length + t.payload.collection_plan.length > 5000) throw Error('INEGI_CAPACITY_EXCEEDED');
      prepared = value; return structuredClone(value.batch);
    },
    async assertCurrent(capture) { return prepared !== null && inegiDigest(capture.binding) === inegiDigest(prepared.binding) && capture.original_sha256 === prepared.batch.capture.original_sha256 && await deps.sourceCurrent(structuredClone(prepared)); },
  };
  return { reader, privateSnapshot: () => prepared === null ? null : structuredClone(prepared) };
}
