/**
 * E25.9 Fase 3B — pure contracts for a PROPOSED persistence envelope.
 * No authentication, grants, UUID generation, hashing, I/O or persistence.
 * Context must eventually come from an authorized server boundary. Passing a
 * structurally valid context does not establish R4 identity or authorize SAVE.
 */
import {validateOrganizationLayout, type OrganizationLayoutPosition} from './organizationLayoutContract';
import {matchOrganizationLayoutMembers, type CurrentOrganizationMember} from './organizationLayoutMemberMatch';
import {validateOrganizationR4Batch, type OrganizationR4Identity} from './organizationR4BatchValidation';

export const ORGANIZATION_PERSISTENCE_STATUS = 'PROPOSED_NOT_APPROVED_NOT_IMPLEMENTED' as const;
export const ORGANIZATION_GEOMETRY_VERSION = 'TACTICAL_930_554_V1' as const;
export const ORGANIZATION_RENDERER_VERSION = 'TACTICAL_E258R1_V1' as const;
export const ORGANIZATION_MAX_MEMBERS = 200;
export const ORGANIZATION_REASON_CODES = ['INITIAL_LAYOUT', 'MANUAL_LAYOUT_UPDATE', 'AUTHORIZED_CORRECTION'] as const;
export type OrganizationReasonCode = typeof ORGANIZATION_REASON_CODES[number];
export const ORGANIZATION_ERROR_CODES = [
  'INVALID_REQUEST', 'LIMIT_EXCEEDED', 'SESSION_REJECTED', 'READ_DENIED', 'WRITE_DENIED',
  'SELECTION_STALE', 'SELECTION_CLOSED', 'CUSTODY_MISMATCH', 'DESIGN_BINDING_INCONSISTENT',
  'MASTER_STALE', 'R4_INCOMPATIBLE', 'LAYOUT_INVALID', 'VERSION_UNSUPPORTED',
  'REVISION_CONFLICT', 'OPERATION_CONFLICT', 'HISTORY_POLICY_BLOCKED',
  'DEPENDENCY_UNAVAILABLE', 'AUTHORIZATION_CHANGED', 'RESULT_UNCERTAIN',
] as const;
export type OrganizationErrorCode = typeof ORGANIZATION_ERROR_CODES[number];
export type OrganizationValidation = {valid: true} | {valid: false; code: OrganizationErrorCode};
export interface OrganizationTimestamp {seconds: number; nanoseconds: number}
export interface OrganizationMemberVersion {memberIdentityId: string; identityVersion: number}
export interface OrganizationMemberPage {memberIdentityId: string; page: number}
export interface OrganizationLayoutEnvelope {
  schemaVersion: 1; designId: string; gangId: string; custodyProjectId: string;
  revision: number; masterRevision: number; members: OrganizationMemberVersion[];
  geometryVersion: typeof ORGANIZATION_GEOMETRY_VERSION;
  rendererVersion: typeof ORGANIZATION_RENDERER_VERSION;
  pageWidth: 930; pageHeight: 554; positions: OrganizationLayoutPosition[];
  canonicalDigest: string; lastOperationId: string;
  createdAt: OrganizationTimestamp; updatedAt: OrganizationTimestamp;
}
export interface OrganizationPersistenceContext {
  gangId: string; custodyProjectId: string; masterRevision: number;
  designId: string; currentRevision: number;
  identities: Array<OrganizationR4Identity & {identityState: CurrentOrganizationMember['identityState']}>;
  /** Complete mapping produced by the actual pagesFor renderer, not inferred here. */
  expectedPages: OrganizationMemberPage[];
  identityCandidateCount: number; associationCount: number;
}
export interface OrganizationLayoutVersion extends OrganizationLayoutEnvelope {
  actorInstitutionalId: string; recordedAt: OrganizationTimestamp; reasonCode: OrganizationReasonCode;
  previousRevision: number; newRevision: number; operationId: string;
  authorizationPolicyVersion: 'EXPLICIT_ACTION_GRANT_V1';
}
export interface OrganizationOperationAttempt {
  designId: string; operationId: string; gangId: string; custodyProjectId: string;
  actorInstitutionalId: string; expectedRevision: number; requestDigest: string;
}
export interface OrganizationOperationMarker extends OrganizationOperationAttempt {
  resultDigest: string; resultingRevision: number; committedAt: OrganizationTimestamp; result: 'COMMITTED';
}
export type OrganizationSaveResult = {
  status: 'SAVED' | 'REPLAYED'; designReference: string; revision: number;
  canonicalDigest: string; selectionGeneration: number;
};
export type OrganizationLoadResult =
  | {status: 'FOUND'; envelope: OrganizationLayoutEnvelope; selectionGeneration: number}
  | {status: 'ABSENT'; selectionGeneration: number}
  | {status: 'INCOMPATIBLE'; code: OrganizationErrorCode; selectionGeneration: number};
export type OrganizationSaveObservation = 'REJECTED_BEFORE_COMMIT' | 'RESULT_UNCERTAIN'
  | 'COMMITTED' | 'REPLAYED' | 'COMMITTED_AUTHORIZATION_CHANGED'
  | 'COMMITTED_POSTCHECK_UNAVAILABLE' | 'OPERATION_CONFLICT';

const envelopeKeys = ['schemaVersion', 'designId', 'gangId', 'custodyProjectId', 'revision', 'masterRevision',
  'members', 'geometryVersion', 'rendererVersion', 'pageWidth', 'pageHeight', 'positions',
  'canonicalDigest', 'lastOperationId', 'createdAt', 'updatedAt'] as const;
const contextKeys = ['gangId', 'custodyProjectId', 'masterRevision', 'designId', 'currentRevision',
  'identities', 'expectedPages', 'identityCandidateCount', 'associationCount'];
const attemptKeys = ['designId', 'operationId', 'gangId', 'custodyProjectId', 'actorInstitutionalId', 'expectedRevision', 'requestDigest'];
const markerKeys = [...attemptKeys, 'resultDigest', 'resultingRevision', 'committedAt', 'result'];
const versionExtra = ['actorInstitutionalId', 'recordedAt', 'reasonCode', 'previousRevision',
  'newRevision', 'operationId', 'authorizationPolicyVersion'];
const ok: OrganizationValidation = {valid: true};
const reject = (code: OrganizationErrorCode): OrganizationValidation => ({valid: false, code});
const natural = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const positive = (value: unknown): value is number => natural(value) && value > 0;
const opaqueId = (value: unknown): value is string => typeof value === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(value);
export const isOrganizationDesignId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
export const isOrganizationOperationId = isOrganizationDesignId;
const digest = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const includes = (values: readonly string[], value: unknown): boolean => typeof value === 'string' && values.includes(value);

/** Strict plain JSON records: unknown, missing, symbol and accessor fields fail. */
function record(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const own = Reflect.ownKeys(value);
  return own.length === keys.length && own.every(key => typeof key === 'string' && keys.includes(key)
    && Object.getOwnPropertyDescriptor(value, key)?.enumerable === true
    && 'value' in Object.getOwnPropertyDescriptor(value, key)!);
}
function timestamp(value: unknown): value is OrganizationTimestamp {
  return record(value, ['seconds', 'nanoseconds']) && natural(value.seconds) && natural(value.nanoseconds) && value.nanoseconds < 1_000_000_000;
}
const timestampCompare = (a: OrganizationTimestamp, b: OrganizationTimestamp): number =>
  a.seconds === b.seconds ? a.nanoseconds - b.nanoseconds : a.seconds < b.seconds ? -1 : 1;

function validateContext(value: unknown): OrganizationValidation {
  if (!record(value, contextKeys)) return reject('INVALID_REQUEST');
  const c = value as unknown as OrganizationPersistenceContext;
  if (!opaqueId(c.gangId) || !opaqueId(c.custodyProjectId) || !isOrganizationDesignId(c.designId)) return reject('INVALID_REQUEST');
  if (!natural(c.masterRevision)) return reject('MASTER_STALE');
  if (!positive(c.currentRevision)) return reject('REVISION_CONFLICT');
  if (!Array.isArray(c.identities) || !Array.isArray(c.expectedPages)
    || c.identities.length === 0 || c.identities.length > ORGANIZATION_MAX_MEMBERS) return reject('LIMIT_EXCEEDED');
  if (!natural(c.identityCandidateCount) || c.identityCandidateCount < c.identities.length || c.identityCandidateCount > 200
    || !natural(c.associationCount) || c.associationCount > 1000) return reject('LIMIT_EXCEEDED');
  for (const identity of c.identities) {
    if (!record(identity, ['memberIdentityId', 'identityVersion', 'gangId', 'custodyProjectId', 'masterUpdatedAt', 'identityState'])
      || identity.identityState !== 'VERIFIED_R4') return reject('R4_INCOMPATIBLE');
  }
  const r4 = validateOrganizationR4Batch({gangId: c.gangId, custodyProjectId: c.custodyProjectId,
    masterUpdatedAt: c.masterRevision, expectedMemberIdentityIds: c.identities.map(i => i.memberIdentityId)}, c.identities);
  if (!r4.valid) return reject('R4_INCOMPATIBLE');
  if (c.expectedPages.length !== c.identities.length) return reject('LAYOUT_INVALID');
  const ids = new Set(c.identities.map(i => i.memberIdentityId)), seen = new Set<string>(), pages = new Set<number>();
  for (const item of c.expectedPages) {
    if (!record(item, ['memberIdentityId', 'page']) || !opaqueId(item.memberIdentityId) || !ids.has(item.memberIdentityId)
      || seen.has(item.memberIdentityId) || !natural(item.page) || item.page >= c.identities.length) return reject('LAYOUT_INVALID');
    seen.add(item.memberIdentityId); pages.add(item.page);
  }
  if ([...pages].some(page => page >= pages.size)) return reject('LAYOUT_INVALID');
  return ok;
}

/** Validates shape and compatibility only; digest syntax is not hash verification. */
export function validateOrganizationEnvelope(value: unknown, context: unknown): OrganizationValidation {
  const contextResult = validateContext(context);
  if (!contextResult.valid) return contextResult;
  const c = context as OrganizationPersistenceContext;
  if (!record(value, envelopeKeys)) return reject('INVALID_REQUEST');
  const e = value as unknown as OrganizationLayoutEnvelope;
  if (e.schemaVersion !== 1 || e.geometryVersion !== ORGANIZATION_GEOMETRY_VERSION
    || e.rendererVersion !== ORGANIZATION_RENDERER_VERSION) return reject('VERSION_UNSUPPORTED');
  if (!isOrganizationDesignId(e.designId) || !isOrganizationOperationId(e.lastOperationId) || !digest(e.canonicalDigest)) return reject('INVALID_REQUEST');
  if (e.gangId !== c.gangId || e.custodyProjectId !== c.custodyProjectId) return reject('CUSTODY_MISMATCH');
  if (e.designId !== c.designId) return reject('DESIGN_BINDING_INCONSISTENT');
  if (!positive(e.revision) || e.revision !== c.currentRevision) return reject('REVISION_CONFLICT');
  if (!natural(e.masterRevision) || e.masterRevision !== c.masterRevision) return reject('MASTER_STALE');
  if (!timestamp(e.createdAt) || !timestamp(e.updatedAt) || timestampCompare(e.createdAt, e.updatedAt) > 0) return reject('INVALID_REQUEST');
  if (!Array.isArray(e.members) || !Array.isArray(e.positions) || e.members.length === 0
    || e.members.length > 200 || e.positions.length === 0 || e.positions.length > 200) return reject('LIMIT_EXCEEDED');
  const versions = new Map(c.identities.map(i => [i.memberIdentityId, i.identityVersion]));
  for (const member of e.members) {
    if (!record(member, ['memberIdentityId', 'identityVersion']) || versions.get(member.memberIdentityId) !== member.identityVersion) return reject('R4_INCOMPATIBLE');
  }
  const r4 = validateOrganizationR4Batch({gangId: c.gangId, custodyProjectId: c.custodyProjectId,
    masterUpdatedAt: c.masterRevision, expectedMemberIdentityIds: c.identities.map(i => i.memberIdentityId)},
    e.members.map(m => ({...m, gangId: e.gangId, custodyProjectId: e.custodyProjectId, masterUpdatedAt: e.masterRevision})));
  if (!r4.valid) return reject('R4_INCOMPATIBLE');
  for (const position of e.positions) if (!record(position, ['memberIdentityId', 'page', 'x', 'y'])) return reject('LAYOUT_INVALID');
  const layout = {schemaVersion: 1, gangId: e.gangId, dossierVersion: String(e.masterRevision),
    pageWidth: e.pageWidth, pageHeight: e.pageHeight, positions: e.positions};
  if (e.pageWidth !== 930 || e.pageHeight !== 554 || !validateOrganizationLayout(layout).valid
    || !matchOrganizationLayoutMembers(layout, c.identities).matched) return reject('LAYOUT_INVALID');
  const pages = new Map(c.expectedPages.map(p => [p.memberIdentityId, p.page]));
  for (let i = 0; i < e.positions.length; i++) {
    const a = e.positions[i];
    if (pages.get(a.memberIdentityId) !== a.page) return reject('LAYOUT_INVALID');
    for (let j = i + 1; j < e.positions.length; j++) {
      const b = e.positions[j];
      if (a.page === b.page && Math.min(a.x + 172, b.x + 172) > Math.max(a.x, b.x)
        && Math.min(a.y + 144, b.y + 144) > Math.max(a.y, b.y)) return reject('LAYOUT_INVALID');
    }
  }
  return ok;
}

/** Pure optimistic comparison, never a lock, a commit or authorization. */
export function compareOrganizationRevision(expectedRevision: unknown, currentRevision: unknown): OrganizationValidation {
  return natural(expectedRevision) && natural(currentRevision) && expectedRevision === currentRevision
    && currentRevision < Number.MAX_SAFE_INTEGER ? ok : reject('REVISION_CONFLICT');
}
function attemptValid(value: unknown): value is OrganizationOperationAttempt {
  return record(value, attemptKeys) && isOrganizationDesignId(value.designId) && isOrganizationOperationId(value.operationId)
    && opaqueId(value.gangId) && opaqueId(value.custodyProjectId) && opaqueId(value.actorInstitutionalId)
    && natural(value.expectedRevision) && value.expectedRevision < Number.MAX_SAFE_INTEGER && digest(value.requestDigest);
}
export function validateOrganizationOperationMarker(value: unknown): OrganizationValidation {
  if (!record(value, markerKeys)) return reject('INVALID_REQUEST');
  const attempt = Object.fromEntries(attemptKeys.map(key => [key, value[key]]));
  if (!attemptValid(attempt) || !digest(value.resultDigest) || !timestamp(value.committedAt)
    || value.result !== 'COMMITTED' || value.resultingRevision !== attempt.expectedRevision + 1) return reject('INVALID_REQUEST');
  return ok;
}
/** Caller supplies a marker and final binding-resolved designId from its future
 * authorized atomic snapshot, never a losing creation candidate; no store here. */
export function classifyOrganizationOperation(marker: unknown, attempt: unknown):
  {status: 'NEW_OPERATION' | 'COMPATIBLE_REPLAY'} | {status: 'REJECTED'; code: OrganizationErrorCode} {
  if (!attemptValid(attempt)) return {status: 'REJECTED', code: 'INVALID_REQUEST'};
  if (marker === null) return {status: 'NEW_OPERATION'};
  const valid = validateOrganizationOperationMarker(marker);
  if (!valid.valid) return {status: 'REJECTED', code: valid.code};
  const m = marker as OrganizationOperationMarker;
  return attemptKeys.every(key => m[key as keyof OrganizationOperationAttempt] === attempt[key as keyof OrganizationOperationAttempt])
    ? {status: 'COMPATIBLE_REPLAY'} : {status: 'REJECTED', code: 'OPERATION_CONFLICT'};
}
export function validateOrganizationVersion(value: unknown, context: unknown): OrganizationValidation {
  if (!record(value, [...envelopeKeys, ...versionExtra])) return reject('INVALID_REQUEST');
  const snapshot = Object.fromEntries(envelopeKeys.map(key => [key, value[key]]));
  const valid = validateOrganizationEnvelope(snapshot, context);
  if (!valid.valid) return valid;
  const v = value as unknown as OrganizationLayoutVersion;
  if (!opaqueId(v.actorInstitutionalId) || !timestamp(v.recordedAt) || timestampCompare(v.recordedAt, v.updatedAt) !== 0
    || !includes(ORGANIZATION_REASON_CODES, v.reasonCode) || !natural(v.previousRevision)
    || v.previousRevision !== v.revision - 1 || v.newRevision !== v.revision || v.operationId !== v.lastOperationId
    || v.authorizationPolicyVersion !== 'EXPLICIT_ACTION_GRANT_V1') return reject('INVALID_REQUEST');
  return ok;
}
/** Consistency of supplied records only: no commit, hash verification or audit emission. */
export function validateOrganizationCommitRecords(envelope: unknown, version: unknown, marker: unknown, context: unknown): OrganizationValidation {
  for (const valid of [validateOrganizationEnvelope(envelope, context), validateOrganizationVersion(version, context), validateOrganizationOperationMarker(marker)]) {
    if (!valid.valid) return valid;
  }
  const e = envelope as OrganizationLayoutEnvelope, v = version as OrganizationLayoutVersion, m = marker as OrganizationOperationMarker;
  const scalars = envelopeKeys.filter(key => !['members', 'positions', 'createdAt', 'updatedAt'].includes(key));
  const saved = new Map(v.positions.map(p => [p.memberIdentityId, p]));
  if (scalars.some(key => e[key] !== v[key]) || timestampCompare(e.createdAt, v.createdAt) !== 0
    || timestampCompare(e.updatedAt, v.updatedAt) !== 0 || e.positions.some(p => {
      const other = saved.get(p.memberIdentityId);
      return !other || other.page !== p.page || other.x !== p.x || other.y !== p.y;
    }) || m.designId !== e.designId || m.gangId !== e.gangId || m.custodyProjectId !== e.custodyProjectId
    || m.operationId !== e.lastOperationId || m.actorInstitutionalId !== v.actorInstitutionalId
    || m.expectedRevision !== v.previousRevision || m.resultingRevision !== e.revision
    || m.resultDigest !== e.canonicalDigest || timestampCompare(m.committedAt, e.updatedAt) !== 0) return reject('OPERATION_CONFLICT');
  return ok;
}
export function validateOrganizationSaveResult(value: unknown): OrganizationValidation {
  return record(value, ['status', 'designReference', 'revision', 'canonicalDigest', 'selectionGeneration'])
    && includes(['SAVED', 'REPLAYED'], value.status) && isOrganizationDesignId(value.designReference)
    && positive(value.revision) && digest(value.canonicalDigest) && natural(value.selectionGeneration) ? ok : reject('INVALID_REQUEST');
}
export function validateOrganizationLoadResult(value: unknown, context: unknown): OrganizationValidation {
  if (record(value, ['status', 'envelope', 'selectionGeneration']) && value.status === 'FOUND' && natural(value.selectionGeneration)) {
    return validateOrganizationEnvelope(value.envelope, context);
  }
  if (record(value, ['status', 'selectionGeneration']) && value.status === 'ABSENT' && natural(value.selectionGeneration)) return ok;
  if (record(value, ['status', 'code', 'selectionGeneration']) && value.status === 'INCOMPATIBLE'
    && natural(value.selectionGeneration) && includes(['MASTER_STALE', 'R4_INCOMPATIBLE', 'LAYOUT_INVALID', 'VERSION_UNSUPPORTED'], value.code)) return ok;
  return reject('INVALID_REQUEST');
}
/** No original error messages, IDs, payloads or stacks enter an error result. */
export function sanitizedOrganizationError(code: unknown): {code: OrganizationErrorCode} {
  return {code: includes(ORGANIZATION_ERROR_CODES, code) ? code as OrganizationErrorCode : 'DEPENDENCY_UNAVAILABLE'};
}
