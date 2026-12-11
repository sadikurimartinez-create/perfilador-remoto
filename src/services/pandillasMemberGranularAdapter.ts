import { createHash } from 'crypto';
import { createMemberGranularCore, MEMBER_POLICY, MemberGranularError,
  type MemberAggregate, type MemberGranularDependencies, type MemberProposal } from './pandillasMemberGranularCore';

type Actor = NonNullable<Awaited<ReturnType<MemberGranularDependencies['session']>>>;
type Version = MemberProposal['expectedVersion'];
export type MemberMutationReceipt = Readonly<{
  schema: 'PANDILLAS_MEMBER_RECEIPT_V1'; environment: 'SYNTHETIC_ONLY'; policy: typeof MEMBER_POLICY;
  key: string; payloadDigest: string; actorId: string; scope: MemberProposal['scope'];
  permission: MemberProposal['permission']; operationId: string; authorizationReference: string;
  beforeVersion: Version; afterVersion: Version; beforeDigest: string; afterDigest: string; recordedAt: number;
}>;
export type MemberAtomicUnit = {
  /** Implementations must provide one consistent/serialized snapshot and current authority. */
  core: MemberGranularDependencies;
  readOperation(key: string): Promise<MemberMutationReceipt | null>;
  authorizationReference(actor: Actor, request: MemberProposal): Promise<string>;
  nextRevision(): number;
  /** Stage data + operation record + audit receipt together; no split writes. */
  stageCompareAndSwap(command: { expectedVersion: Version; expectedDigest: string;
    after: MemberAggregate; receipt: MemberMutationReceipt }): Promise<'STAGED' | 'CAS_REJECTED'>;
};
export type MemberAdapterPorts = {
  /** Not a PostgreSQL/Firestore distributed transaction. No real implementation is supplied. */
  runAtomic<T>(inspect: (unit: MemberAtomicUnit) => Promise<T>): Promise<{ status: 'COMMITTED'; value: T }>;
};
export type MemberAdapterResult =
  | { status: 'CONFIRMED_SYNTHETIC'; replay: boolean; receipt: MemberMutationReceipt }
  | { status: 'REJECTED'; code: string }
  | { status: 'UNCERTAIN'; code: 'RECONCILIATION_REQUIRED' };
function deny(code: string): never { throw new MemberGranularError(code); }
/** Strict JSON, deterministic object order, preserved array order. No coercion/toJSON. */
function encode(v: unknown, stack = new Set<object>()): string {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number' && Number.isFinite(v)) return JSON.stringify(v);
  if (!v || typeof v !== 'object' || stack.has(v)) return deny('PAYLOAD_INVALID');
  if (!Array.isArray(v) && ![Object.prototype, null].includes(Object.getPrototypeOf(v))) return deny('PAYLOAD_INVALID');
  const desc = Object.getOwnPropertyDescriptors(v);
  if (Reflect.ownKeys(v).some(k => typeof k !== 'string') || Object.entries(desc).some(([k,d]) =>
    !(Array.isArray(v) && k === 'length') && (!d.enumerable || !('value' in d)))) return deny('PAYLOAD_INVALID');
  stack.add(v);
  let out: string;
  if (Array.isArray(v)) {
    if (Object.keys(v).length !== v.length || Object.keys(v).some((k,i) => k !== String(i))) return deny('PAYLOAD_INVALID');
    out = '[' + Array.from({length:v.length}, (_,i) => encode(desc[String(i)].value, stack)).join(',') + ']';
  } else out = '{' + Object.keys(desc).sort().map(k => JSON.stringify(k) + ':' + encode(desc[k].value, stack)).join(',') + '}';
  stack.delete(v); return out;
}
function digest(v: unknown) { return createHash('sha256').update(encode(v)).digest('hex'); }
function same(a: unknown, b: unknown) { return encode(a) === encode(b); }
function frozen<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(frozen); Object.freeze(v); } return v;
}
function capture(value: MemberProposal): MemberProposal {
  const r = JSON.parse(encode(value)) as MemberProposal;
  if (!r || Object.keys(r).sort().join(',') !== 'expectedVersion,operationId,permission,proposed,scope'
    || !['PANDILLAS.MEMBER.CREATE','PANDILLAS.MEMBER.UPDATE'].includes(r.permission)
    || !r.scope || !r.expectedVersion || !r.proposed || typeof r.operationId !== 'string') deny('PAYLOAD_INVALID');
  return frozen(r);
}
function keyFor(actor: Actor, request: MemberProposal) {
  return digest({ actorId: actor.institutionalUserId, scope: request.scope, permission: request.permission,
    expectedVersion: request.expectedVersion, operationId: request.operationId });
}
async function authority(unit: MemberAtomicUnit, token: unknown, request: MemberProposal, actor: Actor) {
  const current = await unit.core.session(token);
  if (!current || current.institutionalUserId !== actor.institutionalUserId) deny('SESSION_CHANGED');
  const selection = await unit.core.selection(current, request.scope);
  if (!selection?.active || !selection.readAllowed || !selection.custodyResolved || !same(selection.scope, request.scope)) deny('SELECTION_DENIED');
  const grant = await unit.core.grant(current, request.scope, request.permission), now = unit.core.now();
  if (!grant || grant.policy !== MEMBER_POLICY || grant.permission !== request.permission
    || grant.institutionalUserId !== current.institutionalUserId || !same(grant.scope, request.scope)
    || grant.state !== 'ACTIVE' || !Number.isFinite(now) || !Number.isFinite(grant.validFrom)
    || !Number.isFinite(grant.expiresAt) || now < grant.validFrom || now >= grant.expiresAt) deny('PERMISSION_DENIED');
}
async function verifyReceipt(unit: MemberAtomicUnit, token: unknown, request: MemberProposal,
  actor: Actor, key: string, receipt: MemberMutationReceipt) {
  await authority(unit, token, request, actor);
  if (!receipt || receipt.schema !== 'PANDILLAS_MEMBER_RECEIPT_V1' || receipt.environment !== 'SYNTHETIC_ONLY'
    || receipt.policy !== MEMBER_POLICY || receipt.key !== key || receipt.payloadDigest !== digest(request)
    || receipt.actorId !== actor.institutionalUserId || !same(receipt.scope, request.scope)
    || receipt.permission !== request.permission || receipt.operationId !== request.operationId
    || !same(receipt.beforeVersion, request.expectedVersion) || !receipt.authorizationReference
    || !Number.isFinite(receipt.recordedAt) || !/^[a-f0-9]{64}$/.test(receipt.beforeDigest)
    || !/^[a-f0-9]{64}$/.test(receipt.afterDigest)
    || receipt.afterVersion?.strategy !== 'LEGACY_UPDATED_AT' || !Number.isFinite(receipt.afterVersion.updatedAt)
    || receipt.afterVersion.updatedAt === null || receipt.afterVersion.updatedAt <= (request.expectedVersion.updatedAt ?? -1)) deny('RECEIPT_INVALID');
  if (receipt.afterDigest !== digest({ ...request.proposed, updatedAt: receipt.afterVersion.updatedAt })) deny('RECEIPT_INVALID');
  const snapshot = await unit.core.snapshot(request.scope);
  if (!same(snapshot.version, receipt.afterVersion) || digest(snapshot.original) !== receipt.afterDigest) deny('RECONCILIATION_CONFLICT');
  if (!await unit.core.revalidate(actor, request.scope, receipt.afterVersion)) deny('AUTHORITY_STALE');
  return frozen(JSON.parse(encode(receipt)) as MemberMutationReceipt);
}

/** Only a synthetic host can invoke this disconnected adapter; no default ports. */
export function createMemberGranularAdapter(ports?: MemberAdapterPorts, options?: { syntheticOnly: true }) {
  async function perform(token: unknown, proposal: MemberProposal, reconciliation: boolean): Promise<MemberAdapterResult> {
    let staged = false;
    try {
      if (!ports || typeof ports.runAtomic !== 'function' || options?.syntheticOnly !== true) deny('ADAPTER_DISABLED');
      const request = capture(proposal);
      const outcome = await ports.runAtomic(async unit => {
        const actor = await unit.core.session(token);
        if (!actor?.institutionalUserId) deny('SESSION_INVALID');
        await authority(unit, token, request, actor);
        const key = keyFor(actor, request), prior = await unit.readOperation(key);
        if (prior) return { receipt: await verifyReceipt(unit, token, request, actor, key, prior), replay: true };
        if (reconciliation) deny('RECEIPT_NOT_FOUND');
        const captured = frozen(JSON.parse(encode(await unit.core.snapshot(request.scope))) as Awaited<ReturnType<MemberGranularDependencies['snapshot']>>);
        const target = frozen(JSON.parse(encode(await unit.core.target(actor, request.scope, request.permission))) as Awaited<ReturnType<MemberGranularDependencies['target']>>);
        // P33 validates the exact captured snapshot. Its replay rejection is retained;
        // completed replays were handled above, before attempting a new preparation.
        const core = createMemberGranularCore({ ...unit.core,
          session: async t => { const a = await unit.core.session(t); if (!a || a.institutionalUserId !== actor.institutionalUserId) deny('SESSION_CHANGED'); return a; },
          snapshot: async () => captured, target: async () => target,
        }, { syntheticPreparation: true });
        await core.prepare(token, request);
        await authority(unit, token, request, actor);
        if (!await unit.core.revalidate(actor, request.scope, request.expectedVersion)) deny('AUTHORITY_STALE');
        const reference = await unit.authorizationReference(actor, request), next = unit.nextRevision(), now = unit.core.now();
        if (!reference || typeof reference !== 'string' || !Number.isFinite(next) || next <= (request.expectedVersion.updatedAt ?? -1)
          || !Number.isFinite(now)) deny('RECEIPT_INVALID');
        const after = JSON.parse(encode(request.proposed)) as MemberAggregate;
        after.updatedAt = next; // Authoritative persistence revision, never a client change.
        const receipt: MemberMutationReceipt = frozen({ schema: 'PANDILLAS_MEMBER_RECEIPT_V1', environment: 'SYNTHETIC_ONLY',
          policy: MEMBER_POLICY, key, payloadDigest: digest(request), actorId: actor.institutionalUserId,
          scope: request.scope, permission: request.permission, operationId: request.operationId,
          authorizationReference: reference, beforeVersion: request.expectedVersion,
          afterVersion: { strategy: 'LEGACY_UPDATED_AT', updatedAt: next },
          beforeDigest: digest(captured.original), afterDigest: digest(after), recordedAt: now });
        await authority(unit, token, request, actor);
        if (!await unit.core.revalidate(actor, request.scope, request.expectedVersion)) deny('AUTHORITY_STALE');
        staged = true;
        const result = await unit.stageCompareAndSwap({ expectedVersion: request.expectedVersion,
          expectedDigest: receipt.beforeDigest, after: frozen(after), receipt });
        if (result === 'CAS_REJECTED') { staged = false; deny('VERSION_STALE'); }
        if (result !== 'STAGED') deny('ATOMIC_UNIT_INVALID');
        return { receipt, replay: false };
      });
      if (outcome?.status !== 'COMMITTED' || !outcome.value?.receipt) return { status: 'UNCERTAIN', code: 'RECONCILIATION_REQUIRED' };
      // No confirmation until a fresh transaction finds both the receipt and exact persisted state.
      const confirmed = await ports.runAtomic(async unit => {
        const actor = await unit.core.session(token); if (!actor?.institutionalUserId) deny('SESSION_INVALID');
        const key = keyFor(actor, request), receipt = await unit.readOperation(key);
        if (!receipt) deny('RECEIPT_NOT_FOUND');
        if (!same(receipt, outcome.value.receipt)) deny('RECEIPT_INVALID');
        return verifyReceipt(unit, token, request, actor, key, receipt);
      });
      if (confirmed?.status !== 'COMMITTED' || !confirmed.value) return { status: 'UNCERTAIN', code: 'RECONCILIATION_REQUIRED' };
      return { status: 'CONFIRMED_SYNTHETIC', replay: outcome.value.replay, receipt: confirmed.value };
    } catch (error) {
      if (staged || !(error instanceof MemberGranularError)) return { status: 'UNCERTAIN', code: 'RECONCILIATION_REQUIRED' };
      return { status: 'REJECTED', code: error.code };
    }
  }
  return Object.freeze({ activation: 'DISABLED' as const,
    execute: (token: unknown, proposal: MemberProposal) => perform(token, proposal, false),
    reconcile: (token: unknown, proposal: MemberProposal) => perform(token, proposal, true) });
}
