import { createHash } from 'crypto';
import { MEMBER_POLICY, MemberGranularError, validateMemberMutation,
  type MemberAggregate, type MemberGranularDependencies, type MemberScope } from './pandillasMemberGranularCore';
import type { MemberAdapterPorts, MemberAtomicUnit, MemberMutationReceipt } from './pandillasMemberGranularAdapter';

type Reference = Readonly<{ path: string }>;
type Snapshot = { exists: boolean; data(): unknown };
/** Structural seam for get/update/create + runTransaction; no SDK/client initialization. */
export type MemberTransactionDriver = {
  environment: 'SYNTHETIC_ONLY';
  runTransaction<T>(body: (tx: {
    get(ref: Reference): Promise<Snapshot>;
    update(ref: Reference, fields: { integrantes: MemberAggregate['integrantes']; updatedAt: number }): void;
    create(ref: Reference, value: MemberMutationReceipt): void;
  }) => Promise<T>, options: { maxAttempts: 1 }): Promise<T>;
};
type Authority = Omit<MemberGranularDependencies, 'snapshot' | 'operationSeen'>;
export type MemberTransactionDependencies = {
  scope: MemberScope; driver: MemberTransactionDriver; authority: Authority;
  /** Server-owned verified session + READ/custody check before loading MASTER data. */
  preauthorize(scope: MemberScope): Promise<{ actorId: string; scope: MemberScope; readAllowed: boolean; custodyResolved: boolean } | null>;
  /** Explicit test-owned references, not approved institutional collection paths. */
  references: { master: Reference; custody: Reference; operation(key: string): Reference; audit(key: string): Reference };
};
function reject(code: string): never { throw new MemberGranularError(code); }
function ordered(v: unknown, stack = new Set<object>()): unknown {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (!v || typeof v !== 'object' || stack.has(v)) return reject('TRANSACTION_DATA_INVALID');
  if (!Array.isArray(v) && ![Object.prototype, null].includes(Object.getPrototypeOf(v))) return reject('TRANSACTION_DATA_INVALID');
  if (Reflect.ownKeys(v).some(k => typeof k !== 'string')) return reject('TRANSACTION_DATA_INVALID');
  const descriptors = Object.getOwnPropertyDescriptors(v);
  if (Object.entries(descriptors).some(([k,d]) => !(Array.isArray(v) && k === 'length') && (!d.enumerable || !('value' in d)))) reject('TRANSACTION_DATA_INVALID');
  stack.add(v);
  let result: unknown;
  if (Array.isArray(v)) {
    if (Object.keys(v).length !== v.length || Object.keys(v).some((k,i) => k !== String(i))) reject('TRANSACTION_DATA_INVALID');
    result = Array.from({length:v.length}, (_,i) => ordered(descriptors[String(i)].value, stack));
  } else result = Object.fromEntries(Object.keys(descriptors).sort().map(k => [k, ordered(descriptors[k].value, stack)]));
  stack.delete(v); return result;
}
function digest(v: unknown) { return createHash('sha256').update(JSON.stringify(ordered(v))).digest('hex'); }
function copy<T>(v: T): T { return JSON.parse(JSON.stringify(ordered(v))) as T; }
function equal(a: unknown, b: unknown) { return digest(a) === digest(b); }
function version(value: MemberAggregate) {
  const n = Object.hasOwn(value, 'updatedAt') ? value.updatedAt : null;
  if (n !== null && (typeof n !== 'number' || !Number.isFinite(n) || n < 0)) reject('VERSION_INVALID');
  return { strategy: 'LEGACY_UPDATED_AT' as const, updatedAt: n as number | null };
}
function ref(ref: Reference) {
  if (!ref || typeof ref.path !== 'string' || !ref.path.startsWith('synthetic-member-transactions/')
    || ref.path.split('/').length % 2 !== 0 || ref.path.split('/').some(s => !/^[A-Za-z0-9_-]+$/.test(s))) reject('SYNTHETIC_REFERENCE_REQUIRED');
  return ref;
}

/** Can only use an explicitly injected synthetic driver. No LIVE gate or fallback. */
export function createMemberGranularTransactionPort(deps?: MemberTransactionDependencies): MemberAdapterPorts {
  return Object.freeze({ async runAtomic<T>(inspect: (unit: MemberAtomicUnit) => Promise<T>) {
    if (!deps || deps.driver?.environment !== 'SYNTHETIC_ONLY' || typeof deps.driver.runTransaction !== 'function'
      || !deps.authority || ['session','selection','grant','target','revalidate','now'].some(k =>
        typeof (deps.authority as unknown as Record<string, unknown>)[k] !== 'function') || !deps.references
      || typeof deps.preauthorize !== 'function') reject('TRANSACTION_PORT_DISABLED');
    const d = deps, scope = copy(d.scope), refs = d.references;
    ref(refs.master); ref(refs.custody);
    if (refs.master.path === refs.custody.path) reject('REFERENCE_COLLISION');
    if (refs.master.path.split('/').at(-1) !== scope.gangId || refs.custody.path.split('/').at(-1) !== scope.custodyProjectId) reject('REFERENCE_SCOPE_MISMATCH');
    const preflight = await d.preauthorize(scope);
    if (!preflight?.actorId || !preflight.readAllowed || !preflight.custodyResolved || !equal(preflight.scope, scope)) reject('READ_PREFLIGHT_DENIED');
    const value = await d.driver.runTransaction(async tx => {
      let writing = false, staged = false, actorId: string = preflight.actorId, token: unknown;
      const cache = new Map<string, unknown>();
      const operationPaths = new Set<string>();
      const read = async (reference: Reference) => {
        ref(reference); if (writing) reject('READ_AFTER_WRITE');
        if (!cache.has(reference.path)) {
          const snapshot = await tx.get(reference);
          cache.set(reference.path, snapshot.exists ? copy(snapshot.data()) : null);
        }
        return copy(cache.get(reference.path));
      };
      const stored = await read(refs.master) as MemberAggregate | null;
      // Existing Firestore writes omit id; derive it from the verified document reference.
      const original = stored ? { ...stored, id:stored.id ?? scope.gangId } as MemberAggregate : null;
      const custody = await read(refs.custody) as { deleted?: boolean; estado?: string; status?: string } | null;
      if (!original || original.id !== scope.gangId || original.projectId !== scope.custodyProjectId
        || !Array.isArray(original.integrantes)) reject('CUSTODY_MISMATCH');
      if (!custody || custody.deleted === true || custody.estado === 'ARCHIVADO' || custody.status === 'ARCHIVADO') reject('CUSTODY_UNAVAILABLE');
      const currentVersion = version(original);
      const sameScope = (s: MemberScope) => { if (!equal(s, scope)) reject('TRANSACTION_SCOPE_MISMATCH'); };
      const core: MemberGranularDependencies = {
        ...d.authority,
        session: async t => {
          const actor = await d.authority.session(t);
          if (actorId && actor?.institutionalUserId !== actorId) reject('SESSION_CHANGED');
          if (actor) { actorId = actor.institutionalUserId; token = t; } return actor;
        },
        snapshot: async s => { sameScope(s); if (writing) reject('READ_AFTER_WRITE'); return { original: copy(original), version: currentVersion }; },
        operationSeen: async (s, id) => {
          sameScope(s);
          // The exact hashed operation is checked by P34/readOperation and create-only
          // constraints below; this flag is not a process-memory replay ledger.
          return [...operationPaths].some(path => { const v = cache.get(path); return !!v && typeof v === 'object' && (v as MemberMutationReceipt).operationId === id; });
        },
        revalidate: async (a, s, expected) => {
          sameScope(s); if (writing) reject('READ_AFTER_WRITE');
          return equal(expected, currentVersion) && await d.authority.revalidate(a, s, expected);
        },
      };
      const operationRefs = (key: string) => {
        if (!/^[a-f0-9]{64}$/.test(key)) reject('OPERATION_KEY_INVALID');
        const operation = ref(refs.operation(key)), audit = ref(refs.audit(key));
        if (new Set([operation.path,audit.path,refs.master.path,refs.custody.path]).size !== 4) reject('REFERENCE_COLLISION');
        return {operation,audit};
      };
      const unit: MemberAtomicUnit = {
        core,
        readOperation: async key => {
          const pair = operationRefs(key), operation = await read(pair.operation), audit = await read(pair.audit);
          operationPaths.add(pair.operation.path);
          if ((operation === null) !== (audit === null) || operation && !equal(operation, audit)) reject('ATOMIC_RECEIPT_INCONSISTENT');
          return operation as MemberMutationReceipt | null;
        },
        authorizationReference: async (actor, request) => {
          sameScope(request.scope);
          // This source must be the server-verified grant, never the request.
          const grant = await d.authority.grant(actor, scope, request.permission);
          if (!grant || grant.state !== 'ACTIVE' || grant.institutionalUserId !== actor.institutionalUserId
            || grant.policy !== MEMBER_POLICY || grant.permission !== request.permission || !equal(grant.scope, scope)) reject('PERMISSION_DENIED');
          return digest(grant); // Private fingerprint of evaluated authority, not an invented mandate.
        },
        nextRevision: () => {
          const now = d.authority.now();
          if (!Number.isFinite(now) || now < 0) reject('VERSION_INVALID');
          return Math.max(now, (currentVersion.updatedAt ?? -1) + 1);
        },
        stageCompareAndSwap: async command => {
          if (writing || staged) reject('MULTIPLE_MUTATIONS_FORBIDDEN');
          if (!equal(command.expectedVersion, currentVersion) || command.expectedDigest !== digest(original)) return 'CAS_REJECTED';
          const r = command.receipt, pair = operationRefs(r.key);
          if (!cache.has(pair.operation.path) || !cache.has(pair.audit.path)
            || cache.get(pair.operation.path) !== null || cache.get(pair.audit.path) !== null) reject('OPERATION_READ_REQUIRED');
          if (!actorId || r.actorId !== actorId || r.schema !== 'PANDILLAS_MEMBER_RECEIPT_V1'
            || r.environment !== 'SYNTHETIC_ONLY' || r.policy !== MEMBER_POLICY || !equal(r.scope, scope)
            || !equal(r.beforeVersion, currentVersion) || r.beforeDigest !== digest(original)
            || r.afterDigest !== digest(command.after) || !Number.isFinite(r.recordedAt)
            || r.afterVersion.strategy !== 'LEGACY_UPDATED_AT' || r.afterVersion.updatedAt !== command.after.updatedAt
            || typeof command.after.updatedAt !== 'number' || command.after.updatedAt <= (currentVersion.updatedAt ?? -1)) reject('RECEIPT_INVALID');
          const proposed = copy(command.after);
          if (Object.hasOwn(original, 'updatedAt')) proposed.updatedAt = original.updatedAt; else delete proposed.updatedAt;
          const proposal = { permission:r.permission, scope, expectedVersion:currentVersion, operationId:r.operationId, proposed };
          if (r.payloadDigest !== digest(proposal) || r.key !== digest({actorId,scope,permission:r.permission,
            expectedVersion:currentVersion,operationId:r.operationId})) reject('RECEIPT_INVALID');
          const actor = await core.session(token);
          if (!actor) reject('SESSION_INVALID');
          const selection = await core.selection(actor, scope), grant = await core.grant(actor, scope, r.permission), now = core.now();
          if (!selection.active || !selection.readAllowed || !selection.custodyResolved || !equal(selection.scope, scope)
            || !grant || grant.policy !== MEMBER_POLICY || grant.permission !== r.permission || grant.state !== 'ACTIVE'
            || grant.institutionalUserId !== actorId || !equal(grant.scope, scope)
            || !Number.isFinite(grant.validFrom) || !Number.isFinite(grant.expiresAt) || !Number.isFinite(now)
            || now < grant.validFrom || now >= grant.expiresAt || r.authorizationReference !== digest(grant)) reject('PERMISSION_DENIED');
          const target = await core.target(actor, scope, r.permission);
          if (target.memberIdentityId !== scope.memberIdentityId || typeof target.r4Bound !== 'boolean') reject('IDENTITY_MISMATCH');
          validateMemberMutation({ original, proposed, permission:r.permission, memberIndex:target.memberIndex, r4Bound:target.r4Bound });
          if (!await core.revalidate(actor, scope, currentVersion)) reject('AUTHORITY_STALE');
          writing = true; staged = true;
          // Partial update preserves every unrelated MASTER field, including hidden data.
          tx.update(refs.master, { integrantes:copy(command.after.integrantes), updatedAt:command.after.updatedAt });
          tx.create(pair.operation, copy(r)); tx.create(pair.audit, copy(r));
          return 'STAGED';
        },
      };
      return inspect(unit);
    }, {maxAttempts:1});
    return { status:'COMMITTED' as const, value };
  } });
}
