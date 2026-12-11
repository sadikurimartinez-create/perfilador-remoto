/** E25.9 5B.2 — inactive structural Firestore port, synthetic hosts only in tests.
 * No SDK, application, credentials, environment, network or default port.
 * The future host must supply consistent snapshots, create preconditions,
 * retries and atomic commits. This does NOT authenticate, grant or activate SAVE.
 * Contract timestamps are plain {seconds,nanoseconds}; SDK conversion is pending.
 */
import {compareOrganizationRevision, isOrganizationDesignId, isOrganizationOperationId,
  validateOrganizationCommitRecords, type OrganizationPersistenceContext,
  type OrganizationLayoutEnvelope, type OrganizationLayoutVersion, type OrganizationOperationMarker,
  type OrganizationErrorCode} from './organizationLayoutPersistenceContract';
import type {OrganizationTransactionHost, OrganizationTransactionScope} from './organizationLayoutTransactionAdapter';
import type {SimulatedAudit} from './organizationLayoutSimulationService';

export interface LayoutFirestoreReference {readonly path: string}
export interface LayoutFirestoreSnapshot {readonly id: string; readonly exists: boolean; data(): unknown}
export interface LayoutFirestoreTransaction {
  get(reference: LayoutFirestoreReference): Promise<LayoutFirestoreSnapshot>;
  create(reference: LayoutFirestoreReference, value: unknown): unknown;
  /** Full replacement, no merge. Only for an existing principal read in this attempt. */
  set(reference: LayoutFirestoreReference, value: unknown): unknown;
}
export interface LayoutFirestorePort {
  doc(path: string): LayoutFirestoreReference;
  runTransaction<T>(callback: (transaction: LayoutFirestoreTransaction) => Promise<T>, options: {readOnly: boolean}): Promise<T>;
}
export interface LayoutFirestoreConfiguration {
  /** Trusted synthetic host input, never a browser route or identity declaration. */
  scope: OrganizationTransactionScope; candidateDesignId: string;
  context: Omit<OrganizationPersistenceContext, 'designId' | 'currentRevision'>;
}
export class LayoutFirestoreRejection extends Error {
  constructor(readonly code: OrganizationErrorCode | 'PORT_UNAVAILABLE' | 'PORT_INVALID' | 'READ_ONLY' | 'READ_AFTER_WRITE' | 'TRANSACTION_CLOSED') {super(code);}
}
function stop(code: ConstructorParameters<typeof LayoutFirestoreRejection>[0]): never {throw new LayoutFirestoreRejection(code);}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const callable = (v: unknown, names: string[]) => object(v) && names.every(k => typeof v[k] === 'function');
// Detached plain JSON only, retaining strict keys/accessor and sensitive-field checks.
function json(v: unknown): unknown {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return Object.is(v, -0) ? 0 : v;
  if (Array.isArray(v)) return v.map(json);
  if (!object(v) || Object.getPrototypeOf(v) !== Object.prototype) stop('INVALID_REQUEST');
  const result: Record<string, unknown> = {};
  for (const k of Reflect.ownKeys(v)) {
    if (typeof k !== 'string' || !Object.getOwnPropertyDescriptor(v, k)?.enumerable
      || !('value' in Object.getOwnPropertyDescriptor(v, k)!)) stop('INVALID_REQUEST');
    Object.defineProperty(result, k, {value: json(v[k]), enumerable: true, writable: true, configurable: true});
  }
  return result;
}
const envelopeKeys = ['schemaVersion', 'designId', 'gangId', 'custodyProjectId', 'revision', 'masterRevision', 'members',
  'geometryVersion', 'rendererVersion', 'pageWidth', 'pageHeight', 'positions', 'canonicalDigest', 'lastOperationId', 'createdAt', 'updatedAt'];
const versionKeys = [...envelopeKeys, 'actorInstitutionalId', 'recordedAt', 'reasonCode', 'previousRevision', 'newRevision', 'operationId', 'authorizationPolicyVersion'];
const markerKeys = ['designId', 'operationId', 'gangId', 'custodyProjectId', 'actorInstitutionalId', 'expectedRevision', 'requestDigest', 'resultDigest', 'resultingRevision', 'committedAt', 'result'];
const auditKeys = ['event', 'actorId', 'operationId', 'designId', 'previousRevision', 'revision', 'digest', 'gangId', 'custodyProjectId', 'reasonCode', 'recordedAt', 'policyVersion'];
type Kind = 'binding' | 'principal' | 'versions' | 'operations' | 'audit';
type Location = {kind: Kind; designId?: string; key: string};
function exact(v: unknown, keys: string[]): asserts v is Record<string, unknown> {
  if (!object(v) || Object.keys(v).length !== keys.length || keys.some(k => !Object.hasOwn(v, k))) stop('INVALID_REQUEST');
}

export function createOrganizationLayoutFirestoreHost(port: unknown, configuration: LayoutFirestoreConfiguration): OrganizationTransactionHost {
  if (port == null) stop('PORT_UNAVAILABLE');
  if (!callable(port, ['doc', 'runTransaction'])) stop('PORT_INVALID');
  const injected = port as unknown as LayoutFirestorePort;
  const fixed = json(configuration) as unknown as LayoutFirestoreConfiguration;
  if (![fixed.scope.gangId, fixed.scope.custodyProjectId].every(id => typeof id === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(id))
    || !isOrganizationDesignId(fixed.candidateDesignId)) stop('INVALID_REQUEST');
  if (fixed.context.gangId !== fixed.scope.gangId || fixed.context.custodyProjectId !== fixed.scope.custodyProjectId) stop('CUSTODY_MISMATCH');
  const prefix = `projects/${fixed.scope.custodyProjectId}`;
  const bindingPath = `${prefix}/pandillasOrganizationLayoutBindings/${fixed.scope.gangId}`;
  return {run: async (mode, callback) => {
    if (mode !== 'READ_ONLY' && mode !== 'READ_WRITE') stop('INVALID_REQUEST');
    return injected.runTransaction(async transaction => {
      if (!callable(transaction, ['get', 'create', 'set'])) stop('PORT_INVALID');
      const allowed = new Set<string>(mode === 'READ_WRITE' ? [fixed.candidateDesignId] : []);
      const reads = new Map<string, unknown | null>();
      const writes: Array<{path: string; value: unknown; create: boolean; location: Location}> = [];
      let phase: 'READ' | 'WRITE' | 'CLOSED' = 'READ';
      let poisoned = false, fault: unknown;
      let bindingCreatedAt: unknown;
      const locate = (path: string): Location => {
        if (path === bindingPath) return {kind: 'binding', key: fixed.scope.gangId};
        const parts = typeof path === 'string' ? path.split('/') : [];
        if (parts[0] !== 'projects' || parts[1] !== fixed.scope.custodyProjectId) stop('CUSTODY_MISMATCH');
        if (parts[2] !== 'pandillasOrganizationLayouts' || !isOrganizationDesignId(parts[3]) || !allowed.has(parts[3])) stop('INVALID_REQUEST');
        if (parts.length === 4) return {kind: 'principal', designId: parts[3], key: parts[3]};
        if (parts.length !== 6 || !['versions', 'operations', 'audit'].includes(parts[4])) stop('INVALID_REQUEST');
        const key = parts[5];
        if (parts[4] === 'versions' ? !/^[1-9][0-9]*$/.test(key) || !Number.isSafeInteger(Number(key)) : !isOrganizationOperationId(key)) stop('INVALID_REQUEST');
        return {kind: parts[4] as Kind, designId: parts[3], key};
      };
      const reference = (path: string) => {
        const ref = injected.doc(path);
        if (!ref || ref.path !== path) stop('PORT_INVALID');
        return ref;
      };
      const checkDocument = (location: Location, value: unknown, storedBinding = false) => {
        exact(value, location.kind === 'binding' ? (storedBinding ? ['schemaVersion', 'designId', 'gangId', 'custodyProjectId', 'createdAt'] : ['designId', 'gangId', 'custodyProjectId'])
          : location.kind === 'principal' ? envelopeKeys : location.kind === 'versions' ? versionKeys : location.kind === 'operations' ? markerKeys : auditKeys);
        if (value.gangId !== fixed.scope.gangId || value.custodyProjectId !== fixed.scope.custodyProjectId) stop('CUSTODY_MISMATCH');
        if (!isOrganizationDesignId(value.designId) || (location.designId && value.designId !== location.designId)) stop('DESIGN_BINDING_INCONSISTENT');
        if (location.kind === 'binding' && storedBinding && value.schemaVersion !== 1) stop('VERSION_UNSUPPORTED');
        if (location.kind === 'versions' && value.revision !== Number(location.key)) stop('REVISION_CONFLICT');
        if ((location.kind === 'operations' || location.kind === 'audit') && value.operationId !== location.key) stop('OPERATION_CONFLICT');
        // Reject private nested fields also, even on reads preceding compatibility checks.
        if (location.kind === 'principal' || location.kind === 'versions') {
          if (!Array.isArray(value.members) || !Array.isArray(value.positions) || value.members.length > 200 || value.positions.length > 200) stop('LIMIT_EXCEEDED');
          value.members.forEach(m => exact(m, ['memberIdentityId', 'identityVersion']));
          value.positions.forEach(p => exact(p, ['memberIdentityId', 'page', 'x', 'y']));
        }
      };
      try {
        const result = await callback({
          get: async path => {
            try {
            if (phase === 'CLOSED') stop('TRANSACTION_CLOSED');
            if (phase !== 'READ') stop('READ_AFTER_WRITE');
            const location = locate(path), snapshot = await transaction.get(reference(path));
            if (!snapshot || typeof snapshot.exists !== 'boolean' || snapshot.id !== path.split('/').pop() || typeof snapshot.data !== 'function') stop('PORT_INVALID');
            if (!snapshot.exists) {reads.set(path, null); return null;}
            const value = json(snapshot.data()); checkDocument(location, value, location.kind === 'binding');
            if (location.kind === 'binding') {
              const b = value as Record<string, unknown>; allowed.add(b.designId as string); bindingCreatedAt = b.createdAt;
              const projected = {designId: b.designId, gangId: b.gangId, custodyProjectId: b.custodyProjectId};
              reads.set(path, projected); return json(projected);
            }
            if (location.kind === 'principal' && bindingCreatedAt !== undefined
              && JSON.stringify((value as Record<string, unknown>).createdAt) !== JSON.stringify(bindingCreatedAt)) stop('DESIGN_BINDING_INCONSISTENT');
            reads.set(path, value); return json(value);
            } catch (error) {poisoned = true; fault = error; throw error;}
          },
          create: (path, value) => stage(path, value, true),
          replace: (path, value) => stage(path, value, false),
        });
        if (poisoned) throw fault; // A caught integrity error cannot rehabilitate this attempt.
        if (writes.length) {
          const principal = writes.find(w => w.location.kind === 'principal');
          const version = writes.find(w => w.location.kind === 'versions');
          const marker = writes.find(w => w.location.kind === 'operations');
          const audit = writes.find(w => w.location.kind === 'audit');
          if (!principal || !version || !marker || !audit) stop('DESIGN_BINDING_INCONSISTENT');
          const e = principal.value as OrganizationLayoutEnvelope, v = version.value as OrganizationLayoutVersion;
          const m = marker.value as OrganizationOperationMarker, a = audit.value as SimulatedAudit;
          const previous = reads.get(principal.path) as OrganizationLayoutEnvelope | null;
          const createdBinding = writes.find(w => w.location.kind === 'binding');
          if (!reads.has(bindingPath) || (reads.get(bindingPath) === null) !== !!createdBinding
            || writes.length !== (createdBinding ? 5 : 4)) stop('DESIGN_BINDING_INCONSISTENT');
          const bound = (createdBinding?.value ?? reads.get(bindingPath)) as Record<string, unknown>;
          if (bound.designId !== e.designId) stop('DESIGN_BINDING_INCONSISTENT');
          if (!compareOrganizationRevision(m.expectedRevision, previous?.revision ?? 0).valid) stop('REVISION_CONFLICT');
          const checked = validateOrganizationCommitRecords(e, v, m, {...fixed.context, designId: e.designId, currentRevision: e.revision});
          if (!checked.valid) stop(checked.code);
          if (a.event !== 'ORGANIZATION_LAYOUT_SAVED' || a.actorId !== v.actorInstitutionalId || a.operationId !== m.operationId
            || a.designId !== e.designId || a.digest !== e.canonicalDigest || a.revision !== e.revision || a.previousRevision !== m.expectedRevision
            || a.reasonCode !== v.reasonCode || a.policyVersion !== v.authorizationPolicyVersion || JSON.stringify(a.recordedAt) !== JSON.stringify(v.recordedAt)) stop('INVALID_REQUEST');
          for (const w of writes) {
            const value = w.location.kind === 'binding' ? {schemaVersion: 1, ...(w.value as object), createdAt: json(e.createdAt)} : w.value;
            if (w.create) transaction.create(reference(w.path), value); else transaction.set(reference(w.path), value);
          }
        }
        return result;
      } finally {phase = 'CLOSED';}
      function stage(path: string, value: unknown, create: boolean) {
        try {
        if (phase === 'CLOSED') stop('TRANSACTION_CLOSED');
        if (mode === 'READ_ONLY') stop('READ_ONLY');
        const location = locate(path);
        if (!create && (location.kind !== 'principal' || !reads.has(path) || reads.get(path) === null)) stop('OPERATION_CONFLICT');
        if (create && (writes.some(w => w.path === path) || (reads.has(path) && reads.get(path) !== null))) stop('OPERATION_CONFLICT');
        if ((location.kind === 'binding' || location.kind === 'principal') && !reads.has(path)) stop('INVALID_REQUEST');
        if (writes.some(w => w.location.kind === location.kind)) stop('OPERATION_CONFLICT');
        const detached = json(value); checkDocument(location, detached);
        phase = 'WRITE'; writes.push({path, value: detached, create, location});
        } catch (error) {poisoned = true; fault = error; throw error;}
      }
    }, {readOnly: mode === 'READ_ONLY'});
  }};
}
