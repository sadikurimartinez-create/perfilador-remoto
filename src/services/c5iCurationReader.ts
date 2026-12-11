import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationReader } from '@/types/sourceCuration';
import type { C5iEvaluationReader, C5iPrepared, C5iReadScope, C5iSnapshot } from '@/types/c5iCuration';
import { assertC5iScope, assertC5iSnapshot, c5iBinding, c5iDigest, c5iRecordRef, prepareC5iBatch } from '@/utils/c5iCuration';
import { taskingCanonical } from '@/utils/intelligenceTasking';
import { curateSourceBatch } from '@/utils/sourceCurationPipeline';

/** Internal server composition only. Every dependency must be explicitly supplied; no live fallback. */
export function createC5iCurationReader(deps: {
  custodialProjectId: string; resolveScope: (tasking: IntelligenceTasking) => Promise<C5iReadScope>;
  readSnapshot: (scope: C5iReadScope) => Promise<C5iSnapshot>;
  sourceCurrent: (snapshot: C5iSnapshot) => Promise<boolean>;
  evaluationFor: C5iEvaluationReader; now: () => Date;
}) {
  let prepared: C5iPrepared | null = null;
  let failure: 'CAPACITY_EXCEEDED' | 'TEMPORAL_BASIS_UNSUPPORTED' | null = null;
  const reader: CurationReader = { source: 'C5I', custodial_project_id: deps.custodialProjectId,
    async read(tasking) {
      prepared = null;
      failure = null;
      // Stored civil event times have Mexico City basis. A different tasking zone requires an explicit future conversion contract.
      if (tasking.payload.timezone !== 'America/Mexico_City') { failure = 'TEMPORAL_BASIS_UNSUPPORTED'; throw Error('C5I_TEMPORAL_BASIS_UNSUPPORTED'); }
      const scope = await deps.resolveScope(structuredClone(tasking)); assertC5iScope(scope);
      if (scope.custodial_project_id !== deps.custodialProjectId || taskingCanonical(scope.binding) !== taskingCanonical(c5iBinding(tasking))) throw Error('C5I_SCOPE_CHANGED');
      let snapshot: C5iSnapshot;
      try { snapshot = await deps.readSnapshot(structuredClone(scope)); }
      catch (error) { if (error instanceof Error && error.message === 'C5I_CAPACITY_EXCEEDED') failure = 'CAPACITY_EXCEEDED'; throw error; }
      assertC5iSnapshot(snapshot);
      if (taskingCanonical(snapshot.scope) !== taskingCanonical(scope) || Date.parse(snapshot.acquired_at) > +deps.now()) throw Error('C5I_SCOPE_CHANGED');
      const evaluations = new Map();
      for (const row of snapshot.rows) evaluations.set(c5iRecordRef(row), await deps.evaluationFor(c5iRecordRef(row), c5iDigest(row), structuredClone(tasking)));
      prepared = prepareC5iBatch(snapshot, tasking, evaluations, deps.now());
      // The frozen common safety scanner also limits arrays to 5000. Never discard per-record gaps to fit.
      if (curateSourceBatch(prepared.batch, deps.now()).gaps.length + tasking.payload.collection_plan.length - 1 > 5000) {
        failure = 'CAPACITY_EXCEEDED'; prepared = null; throw Error('C5I_CAPACITY_EXCEEDED');
      }
      return structuredClone(prepared.batch);
    },
    async assertCurrent(capture) {
      return prepared !== null && capture.original_sha256 === c5iDigest(prepared.snapshot) && taskingCanonical(capture.binding) === taskingCanonical(prepared.snapshot.scope.binding) && await deps.sourceCurrent(structuredClone(prepared.snapshot));
    },
  };
  return { reader, privateSnapshot: () => prepared === null ? null : structuredClone(prepared), controlledFailure: () => failure };
}
