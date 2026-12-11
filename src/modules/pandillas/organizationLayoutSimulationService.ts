/** E25.9 5A: isolated orchestration experiment, NOT an institutional service.
 * All authority, digest, time and atomic storage are supplied by a synthetic host.
 * No defaults, SDKs, network, authentication implementation or production wiring.
 * Atomicity below concerns only the injected repository, never PostgreSQL/Firestore.
 */
import {
  ORGANIZATION_GEOMETRY_VERSION, ORGANIZATION_RENDERER_VERSION,
  compareOrganizationRevision, classifyOrganizationOperation, validateOrganizationEnvelope,
  validateOrganizationCommitRecords, sanitizedOrganizationError,
  type OrganizationErrorCode, type OrganizationPersistenceContext, type OrganizationLayoutEnvelope,
  type OrganizationLayoutVersion, type OrganizationOperationMarker, type OrganizationTimestamp,
  type OrganizationSaveResult, type OrganizationLoadResult, type OrganizationSaveObservation,
  type OrganizationReasonCode,
} from './organizationLayoutPersistenceContract';
import {validateOrganizationR4Batch} from './organizationR4BatchValidation';
import {restoreOrganizationLayout, type OrganizationLayoutRestoreResult} from './organizationLayoutRestore';
import type {OrganizationLayoutPosition} from './organizationLayoutContract';

export interface SimulatedSelection {
  contextId: string; tabId: string; selectionRevision: number; generation: number;
}
export interface SimulatedAuthority extends SimulatedSelection {
  authenticated: boolean; active: boolean; actorId: string; sessionReference: string;
  /** Synthetic dependency must independently supply the complete MASTER set. */
  expectedMemberIds: string[];
  context: Omit<OrganizationPersistenceContext, 'designId' | 'currentRevision'>;
}
export interface SimulatedAudit {
  event: 'ORGANIZATION_LAYOUT_SAVED'; actorId: string; operationId: string;
  designId: string; previousRevision: number; revision: number; digest: string;
  gangId: string; custodyProjectId: string; reasonCode: OrganizationReasonCode;
  recordedAt: OrganizationTimestamp; policyVersion: 'EXPLICIT_ACTION_GRANT_V1';
}
export interface SimulatedLayoutState {
  binding: {designId: string; gangId: string; custodyProjectId: string} | null;
  envelope: OrganizationLayoutEnvelope | null;
  versions: OrganizationLayoutVersion[]; markers: OrganizationOperationMarker[]; audits: SimulatedAudit[];
}
export interface OrganizationSimulationDependencies {
  /** Must return detached authoritative fixtures; no client self-certification. */
  selection(reference: SimulatedSelection): Promise<SimulatedAuthority>;
  authorize(authority: SimulatedAuthority, action: 'READ' | 'WRITE'): Promise<boolean>;
  /** Serializes/CAS commits the entire detached draft; exception => no partial writes.
   * Retryable callbacks must not emit external effects. Implemented only in tests. */
  atomic<T>(scope: {gangId: string; custodyProjectId: string}, work: (draft: SimulatedLayoutState) => Promise<T>): Promise<T>;
  read(scope: {gangId: string; custodyProjectId: string}): Promise<SimulatedLayoutState>;
  designId(): string;
  time(): OrganizationTimestamp;
  /** SHA-256 of the canonical string, not an authentication/certification. */
  digest(canonical: string): string;
  /** Pure simulated audit validation only. Event is committed in the draft. */
  validateAudit(event: SimulatedAudit): Promise<void>;
}
export interface SimulatedSaveRequest {
  selection: SimulatedSelection; expectedRevision: number; expectedDesignReference?: string;
  operationId: string; expectedMasterRevision: number;
  expectedMembers: OrganizationLayoutEnvelope['members']; positions: OrganizationLayoutPosition[];
  reasonCode: OrganizationReasonCode;
}
type Failure = {ok: false; code: OrganizationErrorCode; observation?: OrganizationSaveObservation};
class Rejected extends Error { constructor(readonly code: OrganizationErrorCode) { super(code); } }
const fail = (code: OrganizationErrorCode): never => { throw new Rejected(code); };
const requireValid = (v: {valid: true} | {valid: false; code: OrganizationErrorCode}) => { if (!v.valid) fail(v.code); };
// Preserve plain-record prototypes in this runtime (including isolated Jest realms).
const copy = <T>(value: T): T => (Array.isArray(value) ? value.map(copy)
  : value !== null && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)])) : value) as T;
/** Canonical structural ordering; only allowlisted, validated records reach hashes.
 * Uses ECMAScript finite number encoding; not an institutional certification. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])).join(',') + '}';
  const encoded = JSON.stringify(value);
  if (encoded === undefined) fail('INVALID_REQUEST');
  return encoded;
}
function sameSelection(a: SimulatedAuthority, b: SimulatedAuthority) {
  return ['actorId', 'sessionReference', 'contextId', 'tabId', 'selectionRevision', 'generation']
    .every(k => a[k as keyof SimulatedAuthority] === b[k as keyof SimulatedAuthority])
    && a.context.gangId === b.context.gangId && a.context.custodyProjectId === b.context.custodyProjectId
    && canonical(a.context) === canonical(b.context) && canonical(a.expectedMemberIds) === canonical(b.expectedMemberIds);
}
async function authority(d: OrganizationSimulationDependencies, ref: SimulatedSelection, action: 'READ' | 'WRITE') {
  const a = copy(await d.selection(ref));
  if (!a.authenticated || !a.actorId || !a.sessionReference) fail('SESSION_REJECTED');
  if (!a.active) fail('SELECTION_CLOSED');
  if (!Number.isSafeInteger(ref.generation) || ref.generation < 0
    || ['contextId', 'tabId', 'selectionRevision', 'generation'].some(k => a[k as keyof SimulatedSelection] !== ref[k as keyof SimulatedSelection])) fail('SELECTION_STALE');
  if (!await d.authorize(a, action)) fail(action === 'READ' ? 'READ_DENIED' : 'WRITE_DENIED');
  return a;
}
async function recheck(d: OrganizationSimulationDependencies, a: SimulatedAuthority, action: 'READ' | 'WRITE') {
  const current = await authority(d, a, action);
  if (!sameSelection(a, current)) fail('SELECTION_STALE');
}
function checkedScope(a: SimulatedAuthority, state: SimulatedLayoutState) {
  if (state.binding && (state.binding.gangId !== a.context.gangId || state.binding.custodyProjectId !== a.context.custodyProjectId)) fail('CUSTODY_MISMATCH');
  if (!!state.binding !== !!state.envelope || (!state.binding && (state.versions.length || state.markers.length || state.audits.length))) fail('DESIGN_BINDING_INCONSISTENT');
  if (state.binding && state.envelope && state.binding.designId !== state.envelope.designId) fail('DESIGN_BINDING_INCONSISTENT');
}
function completeSet(a: SimulatedAuthority) {
  const c = a.context;
  const result = validateOrganizationR4Batch({gangId: c.gangId, custodyProjectId: c.custodyProjectId,
    masterUpdatedAt: c.masterRevision, expectedMemberIdentityIds: a.expectedMemberIds}, c.identities);
  if (!result.valid) fail(result.reason === 'SCOPE_MISMATCH' ? 'CUSTODY_MISMATCH' : 'R4_INCOMPATIBLE');
}
function envelopeDigest(d: OrganizationSimulationDependencies, e: OrganizationLayoutEnvelope) {
  const {canonicalDigest, lastOperationId, createdAt, updatedAt, ...content} = e;
  return d.digest(canonical({...content,
    members: [...e.members].sort((x, y) => x.memberIdentityId < y.memberIdentityId ? -1 : x.memberIdentityId > y.memberIdentityId ? 1 : 0),
    positions: [...e.positions].sort((x, y) => x.memberIdentityId < y.memberIdentityId ? -1 : x.memberIdentityId > y.memberIdentityId ? 1 : 0)}));
}
function committedRecords(d: OrganizationSimulationDependencies, state: SimulatedLayoutState, context: OrganizationPersistenceContext) {
  const e = state.envelope!;
  const versions = state.versions.filter(v => v.revision === e.revision);
  const markers = state.markers.filter(m => m.operationId === e.lastOperationId);
  const audits = state.audits.filter(a => a.operationId === e.lastOperationId);
  if (versions.length !== 1 || markers.length !== 1 || audits.length !== 1) fail('DESIGN_BINDING_INCONSISTENT');
  requireValid(validateOrganizationCommitRecords(e, versions[0], markers[0], context));
  if (envelopeDigest(d, e) !== e.canonicalDigest || audits[0].digest !== e.canonicalDigest
    || audits[0].designId !== e.designId || audits[0].revision !== e.revision
    || audits[0].previousRevision !== versions[0].previousRevision || audits[0].actorId !== versions[0].actorInstitutionalId
    || audits[0].gangId !== e.gangId || audits[0].custodyProjectId !== e.custodyProjectId
    || audits[0].reasonCode !== versions[0].reasonCode || canonical(audits[0].recordedAt) !== canonical(e.updatedAt)
    || audits[0].policyVersion !== 'EXPLICIT_ACTION_GRANT_V1'
    || audits[0].event !== 'ORGANIZATION_LAYOUT_SAVED') fail('DESIGN_BINDING_INCONSISTENT');
}
const errorResult = (e: unknown, uncertain = false): Failure => e instanceof Rejected
  ? {ok: false, code: e.code, observation: e.code === 'OPERATION_CONFLICT' ? 'OPERATION_CONFLICT' : 'REJECTED_BEFORE_COMMIT'}
  : {ok: false, ...sanitizedOrganizationError(uncertain ? 'RESULT_UNCERTAIN' : undefined), observation: uncertain ? 'RESULT_UNCERTAIN' : 'REJECTED_BEFORE_COMMIT'};

export function createOrganizationLayoutSimulation(d: OrganizationSimulationDependencies) {
  return {
    async save(input: SimulatedSaveRequest): Promise<{ok: true; result: OrganizationSaveResult} | Failure> {
      let committing = false;
      try {
        // Exact request boundary prevents unknown/private fields being hashed or stored.
        const keys = ['selection', 'expectedRevision', 'operationId', 'expectedMasterRevision', 'expectedMembers', 'positions', 'reasonCode'];
        if (!input || Object.keys(input).some(k => ![...keys, 'expectedDesignReference'].includes(k)) || keys.some(k => !(k in input))) fail('INVALID_REQUEST');
        if (new TextEncoder().encode(JSON.stringify(input)).length > 256 * 1024) fail('LIMIT_EXCEEDED');
        const r = copy(input), a = await authority(d, r.selection, 'WRITE');
        completeSet(a);
        if (r.expectedMasterRevision !== a.context.masterRevision) fail('MASTER_STALE');
        const candidate = d.designId(), at = copy(d.time());
        // Sort hash arrays without changing documentary or rendering order.
        const semantic = {...r, selection: undefined};
        const {selection: ignored, ...payload} = semantic;
        const requestDigest = d.digest(canonical({...payload, actorId: a.actorId, gangId: a.context.gangId,
          custodyProjectId: a.context.custodyProjectId,
          expectedMembers: [...r.expectedMembers].sort((x, y) => x.memberIdentityId.localeCompare(y.memberIdentityId)),
          positions: [...r.positions].sort((x, y) => x.memberIdentityId.localeCompare(y.memberIdentityId))}));
        committing = true;
        const result = await d.atomic(a.context, async state => {
          checkedScope(a, state);
          const designId = state.binding?.designId ?? candidate;
          const attempt = {designId, operationId: r.operationId, gangId: a.context.gangId,
            custodyProjectId: a.context.custodyProjectId, actorInstitutionalId: a.actorId,
            expectedRevision: r.expectedRevision, requestDigest};
          const matches = state.markers.filter(m => m.operationId === r.operationId);
          if (matches.length > 1) fail('DESIGN_BINDING_INCONSISTENT');
          const classification = classifyOrganizationOperation(matches[0] ?? null, attempt);
          if (classification.status === 'REJECTED') fail(classification.code);
          if (classification.status === 'COMPATIBLE_REPLAY') {
            const marker = matches[0];
            const historic = state.versions.find(v => v.revision === marker.resultingRevision)
              ?? fail('DESIGN_BINDING_INCONSISTENT');
            const {actorInstitutionalId, recordedAt, reasonCode, previousRevision, newRevision, operationId, authorizationPolicyVersion, ...envelope} = historic;
            requireValid(validateOrganizationCommitRecords(envelope, historic, marker, {...a.context, designId, currentRevision: historic.revision}));
            await recheck(d, a, 'WRITE');
            return {status: 'REPLAYED' as const, designReference: designId, revision: marker.resultingRevision,
              canonicalDigest: marker.resultDigest, selectionGeneration: a.generation};
          }
          const previous = state.envelope?.revision ?? 0;
          requireValid(compareOrganizationRevision(r.expectedRevision, previous));
          if (state.envelope) committedRecords(d, state, {...a.context, designId, currentRevision: previous});
          if ((previous === 0 && r.expectedDesignReference !== undefined)
            || (previous > 0 && r.expectedDesignReference !== designId)) fail('DESIGN_BINDING_INCONSISTENT');
          const context = {...a.context, designId, currentRevision: previous + 1};
          const envelope: OrganizationLayoutEnvelope = {schemaVersion: 1, designId, gangId: a.context.gangId,
            custodyProjectId: a.context.custodyProjectId, revision: previous + 1, masterRevision: r.expectedMasterRevision,
            members: copy(r.expectedMembers), geometryVersion: ORGANIZATION_GEOMETRY_VERSION,
            rendererVersion: ORGANIZATION_RENDERER_VERSION, pageWidth: 930, pageHeight: 554, positions: copy(r.positions),
            canonicalDigest: '0'.repeat(64), lastOperationId: r.operationId,
            createdAt: state.envelope?.createdAt ?? at, updatedAt: at};
          requireValid(validateOrganizationEnvelope(envelope, context));
          envelope.canonicalDigest = envelopeDigest(d, envelope);
          const version: OrganizationLayoutVersion = {...copy(envelope), actorInstitutionalId: a.actorId,
            recordedAt: at, reasonCode: r.reasonCode, previousRevision: previous, newRevision: previous + 1,
            operationId: r.operationId, authorizationPolicyVersion: 'EXPLICIT_ACTION_GRANT_V1'};
          const marker: OrganizationOperationMarker = {...attempt, resultDigest: envelope.canonicalDigest,
            resultingRevision: previous + 1, committedAt: at, result: 'COMMITTED'};
          requireValid(validateOrganizationCommitRecords(envelope, version, marker, context));
          if (state.versions.some(v => v.revision === envelope.revision)) fail('REVISION_CONFLICT');
          const audit: SimulatedAudit = {event: 'ORGANIZATION_LAYOUT_SAVED', actorId: a.actorId,
            operationId: r.operationId, designId, previousRevision: previous, revision: envelope.revision, digest: envelope.canonicalDigest,
            gangId: a.context.gangId, custodyProjectId: a.context.custodyProjectId, reasonCode: r.reasonCode,
            recordedAt: at, policyVersion: 'EXPLICIT_ACTION_GRANT_V1'};
          try { await d.validateAudit(copy(audit)); } catch { fail('DEPENDENCY_UNAVAILABLE'); }
          await recheck(d, a, 'WRITE');
          state.binding = {designId, gangId: a.context.gangId, custodyProjectId: a.context.custodyProjectId};
          state.envelope = copy(envelope); state.versions.push(copy(version)); state.markers.push(copy(marker)); state.audits.push(copy(audit));
          return {status: 'SAVED' as const, designReference: designId, revision: envelope.revision,
            canonicalDigest: envelope.canonicalDigest, selectionGeneration: a.generation};
        });
        try { await recheck(d, a, 'WRITE'); }
        catch (e) { return {ok: false, code: e instanceof Rejected ? 'AUTHORIZATION_CHANGED' : 'RESULT_UNCERTAIN',
          observation: e instanceof Rejected ? 'COMMITTED_AUTHORIZATION_CHANGED' : 'COMMITTED_POSTCHECK_UNAVAILABLE'}; }
        return {ok: true, result};
      } catch (e) { return errorResult(e, committing); }
    },
    async load(reference: SimulatedSelection): Promise<{ok: true; result: OrganizationLoadResult; mode: 'RESTORED' | 'AUTOMATIC'; recovery: OrganizationLayoutRestoreResult | null} | Failure> {
      try {
        const ref = copy(reference), a = await authority(d, ref, 'READ');
        const state = copy(await d.read(a.context)); checkedScope(a, state);
        let result: OrganizationLoadResult = {status: 'ABSENT', selectionGeneration: a.generation};
        let recovery: OrganizationLayoutRestoreResult | null = null;
        if (state.envelope && state.binding) {
          let code: OrganizationErrorCode | undefined;
          try { completeSet(a); } catch (e) { if (e instanceof Rejected) code = e.code; else throw e; }
          const context = {...a.context, designId: state.binding.designId, currentRevision: state.envelope.revision};
          const checked = validateOrganizationEnvelope(state.envelope, context);
          if (!checked.valid) code ??= checked.code;
          if (code) {
            if (!['MASTER_STALE', 'R4_INCOMPATIBLE', 'LAYOUT_INVALID', 'VERSION_UNSUPPORTED'].includes(code)) fail(code);
            result = {status: 'INCOMPATIBLE', code, selectionGeneration: a.generation};
          } else {
            const e = state.envelope;
            committedRecords(d, state, context);
            recovery = restoreOrganizationLayout({schemaVersion: 1, gangId: e.gangId, dossierVersion: String(e.masterRevision),
              pageWidth: e.pageWidth, pageHeight: e.pageHeight, positions: e.positions}, a.context.identities, String(a.context.masterRevision));
            if (!recovery.restored) fail('LAYOUT_INVALID');
            result = {status: 'FOUND', envelope: e, selectionGeneration: a.generation};
          }
        }
        await recheck(d, a, 'READ');
        return {ok: true, result, mode: recovery?.restored ? 'RESTORED' : 'AUTOMATIC', recovery};
      } catch (e) { return errorResult(e); }
    },
  };
}
