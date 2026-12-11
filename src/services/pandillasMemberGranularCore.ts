import type { GangMember } from '../modules/pandillas/pandillas.mapper';
import type { PandillasMasterVersion } from '../modules/pandillas/pandillasMasterContracts';

/** P33: disconnected preparation only. No persistence, client, grant or default provider. */
export const MEMBER_POLICY = 'PANDILLAS_MEMBER_GRANULAR_V1' as const;
export const MEMBER_PERMISSIONS = ['PANDILLAS.MEMBER.CREATE', 'PANDILLAS.MEMBER.UPDATE'] as const;
export type MemberPermission = typeof MEMBER_PERMISSIONS[number];
// A conservative subset of existing GangMember fields. Evidence, role, geography,
// private addresses, derived scores and identity/version fields are deliberately excluded.
export const MEMBER_EDIT_FIELDS = ['nombre', 'alias', 'edad', 'fechaNacimiento', 'antecedentes', 'señasParticulares',
  'tatuajes', 'complexion', 'estatura', 'vestimentaUsual', 'cicatrices', 'marcasDistintivas',
  'lugarTrabajo', 'actividadEconomica', 'escuela'] as const satisfies readonly (keyof GangMember)[];
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type MemberAggregate = { [key: string]: Json; integrantes: { [key: string]: Json }[] };
export type MemberScope = Readonly<{ gangId: string; custodyProjectId: string; contextId: string;
  tabId: string; selectionRevision: number; generation: number; memberIdentityId: string }>;
export type MemberProposal = { permission: MemberPermission; scope: MemberScope;
  expectedVersion: PandillasMasterVersion; operationId: string; proposed: MemberAggregate };
export class MemberGranularError extends Error {
  constructor(readonly code: string) { super(code); }
}
function fail(code: string): never { throw new MemberGranularError(code); }
function canonical(value: unknown, seen = new Set<object>()): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (!value || typeof value !== 'object' || seen.has(value)) return fail('PAYLOAD_INVALID');
  const proto = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) return fail('PAYLOAD_INVALID');
  if (Reflect.ownKeys(value).some(key => typeof key !== 'string')) return fail('PAYLOAD_INVALID');
  seen.add(value);
  let result: string;
  if (Array.isArray(value)) {
    if (Object.keys(value).length !== value.length) return fail('PAYLOAD_INVALID');
    result = '[' + value.map(v => canonical(v, seen)).join(',') + ']';
  } else {
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Object.values(descriptors).some(d => !d.enumerable || !('value' in d))) return fail('PAYLOAD_INVALID');
    result = '{' + Object.keys(descriptors).sort().map(k => JSON.stringify(k) + ':' + canonical(descriptors[k].value, seen)).join(',') + '}';
  }
  seen.delete(value); return result;
}
function equal(a: unknown, b: unknown) { return canonical(a) === canonical(b); }
function version(value: unknown): asserts value is PandillasMasterVersion {
  const v = value as PandillasMasterVersion;
  if (!v || Object.keys(v).sort().join(',') !== 'strategy,updatedAt' || v.strategy !== 'LEGACY_UPDATED_AT'
    || v.updatedAt !== null && (!Number.isFinite(v.updatedAt) || v.updatedAt < 0)) fail('VERSION_INVALID');
}
function aggregate(value: MemberAggregate) {
  canonical(value);
  if (!value || Array.isArray(value) || !Array.isArray(value.integrantes)
    || value.integrantes.some(m => !m || Array.isArray(m) || typeof m !== 'object')) fail('PAYLOAD_INVALID');
}
function fields(member: { [key: string]: Json }, changed: string[]) {
  for (const key of changed) {
    if (!(MEMBER_EDIT_FIELDS as readonly string[]).includes(key)) fail('MEMBER_FIELD_PROTECTED');
    const value = member[key];
    if (value === undefined) { if (key === 'nombre') fail('NAME_INVALID'); continue; }
    if (key === 'edad') {
      if (!(typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 130)
        && !(typeof value === 'string' && /^(?:[0-9]|[1-9][0-9]|1[0-2][0-9]|130)$/.test(value))) fail('MEMBER_FIELD_INVALID');
    } else if (key === 'fechaNacimiento') {
      if (typeof value !== 'string') fail('MEMBER_FIELD_INVALID');
      if (value !== '') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('MEMBER_FIELD_INVALID');
        const parsed = new Date(`${value}T00:00:00.000Z`);
        if (!Number.isFinite(parsed.getTime()) ||
            parsed.toISOString().slice(0, 10) !== value ||
            value > new Date().toISOString().slice(0, 10)) {
          fail('MEMBER_FIELD_INVALID');
        }
      }
    } else if (typeof value !== 'string' || value.length > 4000) fail('MEMBER_FIELD_INVALID');
    if (key === 'nombre' && (typeof value !== 'string' || !value.trim() || !/[\p{L}\p{N}]/u.test(value))) fail('NAME_INVALID');
  }
}
/** index is resolved by the server adapter, never by a client/name/fingerprint identity. */
export function validateMemberMutation(input: { original: MemberAggregate; proposed: MemberAggregate;
  permission: MemberPermission; memberIndex: number; r4Bound: boolean }): void {
  const { original, proposed, permission, memberIndex, r4Bound } = input;
  aggregate(original); aggregate(proposed);
  const { integrantes: before, ...gangBefore } = original;
  const { integrantes: after, ...gangAfter } = proposed;
  if (!equal(gangBefore, gangAfter)) fail('GANG_CHANGE_FORBIDDEN');
  if (permission === 'PANDILLAS.MEMBER.CREATE') {
    if (r4Bound) fail('R4_REBINDING_REQUIRED');
    if (memberIndex !== before.length || after.length !== before.length + 1
      || !equal(before, after.slice(0, -1))) fail('OTHER_MEMBER_CHANGE');
    const added = after[memberIndex];
    if (!Object.hasOwn(added, 'nombre')) fail('NAME_INVALID');
    fields(added, Object.keys(added)); return;
  }
  if (permission !== 'PANDILLAS.MEMBER.UPDATE') fail('PERMISSION_INVALID');
  if (!Number.isSafeInteger(memberIndex) || memberIndex < 0 || memberIndex >= before.length || before.length !== after.length) fail('MEMBER_TARGET_INVALID');
  for (let i = 0; i < before.length; i++) if (i !== memberIndex && !equal(before[i], after[i])) fail('OTHER_MEMBER_CHANGE');
  const old = before[memberIndex], next = after[memberIndex];
  const changed = [...new Set([...Object.keys(old), ...Object.keys(next)])].filter(k =>
    Object.hasOwn(old, k) !== Object.hasOwn(next, k) || Object.hasOwn(old, k) && !equal(old[k], next[k]));
  fields(next, changed);
  if (r4Bound && changed.length) fail('R4_REBINDING_REQUIRED');
}
type Actor = { institutionalUserId: string };
type Grant = { policy: typeof MEMBER_POLICY; permission: MemberPermission; scope: MemberScope;
  institutionalUserId: string; state: 'ACTIVE' | 'SUSPENDED' | 'REVOKED'; validFrom: number; expiresAt: number };
export type MemberGranularDependencies = {
  session(token: unknown): Promise<Actor | null>;
  selection(actor: Actor, scope: MemberScope): Promise<{ scope: MemberScope; active: boolean; readAllowed: boolean; custodyResolved: boolean }>;
  grant(actor: Actor, scope: MemberScope, permission: MemberPermission): Promise<Grant | null>;
  snapshot(scope: MemberScope): Promise<{ original: MemberAggregate; version: PandillasMasterVersion }>;
  target(actor: Actor, scope: MemberScope, permission: MemberPermission): Promise<{ memberIdentityId: string; memberIndex: number; r4Bound: boolean }>;
  operationSeen(scope: MemberScope, operationId: string): Promise<boolean>;
  revalidate(actor: Actor, scope: MemberScope, expectedVersion: PandillasMasterVersion): Promise<boolean>;
  now(): number;
};
/** Explicit synthetic-only gate. PREPARED is neither a grant nor a saved result. */
export function createMemberGranularCore(deps?: MemberGranularDependencies, options?: { syntheticPreparation: true }) {
  return Object.freeze({ activation: 'DISABLED' as const, async prepare(token: unknown, proposal: MemberProposal) {
    if (!deps || options?.syntheticPreparation !== true || ['session', 'selection', 'grant', 'snapshot', 'target', 'operationSeen', 'revalidate', 'now']
      .some(k => typeof (deps as unknown as Record<string, unknown>)[k] !== 'function')) fail('GRANULAR_DISABLED');
    // Snapshot the untrusted request before asynchronous dependencies run.
    const request = JSON.parse(canonical(proposal)) as MemberProposal;
    if (Object.keys(request).sort().join(',') !== 'expectedVersion,operationId,permission,proposed,scope'
      || !MEMBER_PERMISSIONS.includes(request.permission)) fail('PAYLOAD_INVALID');
    const s = request.scope;
    if (!s || Object.keys(s).sort().join(',') !== 'contextId,custodyProjectId,gangId,generation,memberIdentityId,selectionRevision,tabId'
      || ['gangId','custodyProjectId','contextId','tabId','memberIdentityId'].some(k => typeof (s as unknown as Record<string, unknown>)[k] !== 'string'
        || !/^[A-Za-z0-9_-]{1,1500}$/.test(String((s as unknown as Record<string, unknown>)[k])))
      || !Number.isSafeInteger(s.generation) || s.generation < 0 || !Number.isSafeInteger(s.selectionRevision) || s.selectionRevision < 0
      || !/^[A-Za-z0-9_-]{1,150}$/.test(request.operationId)) fail('SCOPE_INVALID');
    version(request.expectedVersion);
    const actor = await deps.session(token);
    if (!actor?.institutionalUserId) fail('SESSION_INVALID');
    const selected = await deps.selection(actor, s);
    if (!selected?.active || !selected.readAllowed || !selected.custodyResolved || !equal(selected.scope, s)) fail('SELECTION_DENIED');
    const grant = await deps.grant(actor, s, request.permission), now = deps.now();
    if (!grant || grant.policy !== MEMBER_POLICY || grant.permission !== request.permission || !equal(grant.scope, s)
      || grant.institutionalUserId !== actor.institutionalUserId || grant.state !== 'ACTIVE'
      || !Number.isFinite(now) || !Number.isFinite(grant.validFrom) || !Number.isFinite(grant.expiresAt)
      || now < grant.validFrom || now >= grant.expiresAt) fail('PERMISSION_DENIED');
    if (await deps.operationSeen(s, request.operationId)) fail('OPERATION_REPLAY');
    const state = await deps.snapshot(s); version(state.version);
    if (!equal(state.version, request.expectedVersion)) fail('VERSION_STALE');
    if (state.original.id !== s.gangId || state.original.projectId !== s.custodyProjectId
      || (Object.hasOwn(state.original, 'updatedAt') ? state.original.updatedAt : null) !== state.version.updatedAt) fail('CUSTODY_MISMATCH');
    const target = await deps.target(actor, s, request.permission);
    if (!target || target.memberIdentityId !== s.memberIdentityId || typeof target.r4Bound !== 'boolean') fail('IDENTITY_MISMATCH');
    validateMemberMutation({ original: state.original, proposed: request.proposed, permission: request.permission,
      memberIndex: target.memberIndex, r4Bound: target.r4Bound });
    if (!await deps.revalidate(actor, s, request.expectedVersion)) fail('AUTHORITY_STALE');
    // Provider must revalidate session, selection, exact grant and CAS. No write callback exists here.
    return Object.freeze({ status: 'PREPARED_SYNTHETIC_ONLY' as const, policy: MEMBER_POLICY,
      permission: request.permission, operationId: request.operationId, persistenceAuthorized: false as const });
  } });
}
