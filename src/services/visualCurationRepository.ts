import 'server-only';
import type { IntelligenceTasking } from '@/types/intelligenceTasking';
import type { CurationReader } from '@/types/sourceCuration';
import { assertContextualSnapshot, contextualBinding, contextualDigest, type ContextualSnapshot, type ContextualSource, type ContextualPrepared } from '@/types/contextualSourceCuration';
import type { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';

/** Capabilities must resolve persisted native data/reviews in server custody. No browser payload or live acquisition fallback. */
export type ContextualReadPorts = { authorize: typeof authorizeInstitutionalProjectAccess; readSnapshot: (tasking: IntelligenceTasking, source: ContextualSource, custodian: string) => Promise<unknown> };
export async function readContextualSource(t: IntelligenceTasking, source: ContextualSource, custodian: string, session: unknown, ports: ContextualReadPorts, now = new Date()): Promise<ContextualSnapshot> {
  const context = await ports.authorize({ sessionToken: session, projectId: t.project_id, action: 'GENERATE_REPORT' });
  const check = async () => {
    const c = await ports.authorize({ sessionToken: session, projectId: t.project_id, action: 'GENERATE_REPORT' });
    const s = await ports.authorize({ sessionToken: session, projectId: custodian, action: 'READ' });
    if (!context.allowed || !c.allowed || !s.allowed || context.projectId !== t.project_id || c.projectId !== t.project_id || s.projectId !== custodian || [c,s].some(x => x.actor.institutionalUserId !== context.actor.institutionalUserId || x.actor.role !== context.actor.role)) throw Error('CONTEXTUAL_ACCESS_DENIED');
  };
  await check();
  const raw = await ports.readSnapshot(structuredClone(t), source, custodian); assertContextualSnapshot(raw, now);
  if (raw.source !== source || raw.project_id !== t.project_id || raw.custodian !== custodian || contextualDigest(raw.binding) !== contextualDigest(contextualBinding(t))) throw Error('CONTEXTUAL_SOURCE_STALE');
  if (!t.payload.collection_plan.some(p => p.source === source)) throw Error('CONTEXTUAL_SOURCE_NOT_TASKED');
  const value = structuredClone(raw); await check(); return value;
}
export const readVisualCurationSource = (t: IntelligenceTasking, source: 'FIELD' | 'STREET_VIEW', custodian: string, session: unknown, ports: ContextualReadPorts, now = new Date()) => readContextualSource(t, source, custodian, session, ports, now);
export type ContextualReaderDependencies = { custodian: string; session: unknown; ports: ContextualReadPorts; now: () => Date };
export function createContextualReader(source: ContextualSource, deps: ContextualReaderDependencies, prepare: (s: ContextualSnapshot, t: IntelligenceTasking, now: Date) => ContextualPrepared) {
  let prepared: ContextualPrepared | null = null, tasking: IntelligenceTasking | null = null;
  const reader: CurationReader = { source, custodial_project_id: deps.custodian,
    async read(t) { prepared = null; tasking = structuredClone(t); const s = await readContextualSource(t, source, deps.custodian, deps.session, deps.ports, deps.now()); const p = prepare(s,t,deps.now()); prepared = p; return structuredClone(p.batch); },
    async assertCurrent(capture) {
      if (!prepared || !tasking || contextualDigest(capture) !== contextualDigest(prepared.batch.capture)) return false;
      const fresh = await readContextualSource(tasking, source, deps.custodian, deps.session, deps.ports, deps.now());
      return contextualDigest(fresh) === contextualDigest(prepared.snapshot);
    },
  };
  return { reader, privateSnapshot: () => prepared === null ? null : structuredClone(prepared) };
}
