/** E25.9 5B.1: disconnected transaction-port experiment. No SDK or live host.
 * A host must supply consistent reads, conflict retries and indivisible commits.
 * This adapter neither authenticates a caller nor provides distributed atomicity.
 */
import {compareOrganizationRevision, classifyOrganizationOperation, isOrganizationDesignId,
  isOrganizationOperationId, validateOrganizationCommitRecords, type OrganizationPersistenceContext,
  type OrganizationOperationMarker, type OrganizationLayoutVersion} from './organizationLayoutPersistenceContract';
import type {SimulatedLayoutState, SimulatedAudit} from './organizationLayoutSimulationService';

export interface OrganizationDocumentTransaction {
  get(path: string): Promise<unknown | null>;
  /** Must fail if the document exists; never merge immutable documents. */
  create(path: string, value: unknown): void;
  /** Replace only a principal already read in this same transaction. */
  replace(path: string, value: unknown): void;
}
export interface OrganizationTransactionHost {
  /** No default implementation. Callback may retry; buffered writes commit together. */
  run<T>(mode: 'READ_ONLY' | 'READ_WRITE', callback: (tx: OrganizationDocumentTransaction) => Promise<T>): Promise<T>;
}
export interface OrganizationTransactionScope {gangId: string; custodyProjectId: string}
export interface OrganizationAtomicInput extends OrganizationTransactionScope {
  candidateDesignId: string; operationId: string;
  /** Authenticated synthetic host supplies full MASTER/R4 context, not a client body. */
  context: Omit<OrganizationPersistenceContext, 'designId' | 'currentRevision'>;
}
export class OrganizationAdapterRejection extends Error {
  constructor(readonly code: 'DESIGN_BINDING_INCONSISTENT' | 'CUSTODY_MISMATCH' | 'REVISION_CONFLICT' | 'OPERATION_CONFLICT' | 'INVALID_REQUEST') {super(code);}
}
function reject(code: ConstructorParameters<typeof OrganizationAdapterRejection>[0]): never {throw new OrganizationAdapterRejection(code);}
const copy = <T>(v: T): T => (Array.isArray(v) ? v.map(copy) : v !== null && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).map(([k, item]) => [k, copy(item)])) : v) as T;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function paths(scope: OrganizationTransactionScope) {
  if (![scope.gangId, scope.custodyProjectId].every(id => typeof id === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(id))) reject('INVALID_REQUEST');
  const root = `projects/${scope.custodyProjectId}`;
  return {binding: `${root}/pandillasOrganizationLayoutBindings/${scope.gangId}`,
    design: (id: string) => {if (!isOrganizationDesignId(id)) reject('INVALID_REQUEST'); return `${root}/pandillasOrganizationLayouts/${id}`;}};
}
const blank = (): SimulatedLayoutState => ({binding: null, envelope: null, versions: [], markers: [], audits: []});

/** Only exact document reads: no HISTORY scan or enumeration across custodias. */
async function snapshot(tx: OrganizationDocumentTransaction, scope: OrganizationTransactionScope, operationId?: string) {
  const p = paths(scope), state = blank();
  const binding = await tx.get(p.binding) as SimulatedLayoutState['binding'];
  if (!binding) return state;
  if (binding.gangId !== scope.gangId || binding.custodyProjectId !== scope.custodyProjectId) reject('CUSTODY_MISMATCH');
  const root = p.design(binding.designId);
  const envelope = await tx.get(root) as SimulatedLayoutState['envelope'];
  if (!envelope || envelope.designId !== binding.designId) reject('DESIGN_BINDING_INCONSISTENT');
  if (envelope.gangId !== scope.gangId || envelope.custodyProjectId !== scope.custodyProjectId) reject('CUSTODY_MISMATCH');
  if (!Number.isSafeInteger(envelope.revision) || envelope.revision < 1 || !isOrganizationOperationId(envelope.lastOperationId)) reject('DESIGN_BINDING_INCONSISTENT');
  state.binding = copy(binding); state.envelope = copy(envelope);
  for (const id of new Set([envelope.lastOperationId, ...(operationId ? [operationId] : [])])) {
    const marker = await tx.get(`${root}/operations/${id}`) as OrganizationOperationMarker | null;
    if (!marker) {if (id === envelope.lastOperationId) reject('DESIGN_BINDING_INCONSISTENT'); continue;}
    if (marker.operationId !== id || marker.designId !== binding.designId || marker.gangId !== scope.gangId
      || marker.custodyProjectId !== scope.custodyProjectId || !Number.isSafeInteger(marker.resultingRevision) || marker.resultingRevision < 1) reject('DESIGN_BINDING_INCONSISTENT');
    const version = await tx.get(`${root}/versions/${marker.resultingRevision}`) as OrganizationLayoutVersion | null;
    const audit = await tx.get(`${root}/audit/${id}`) as SimulatedAudit | null;
    if (!version || !audit || version.operationId !== id || audit.operationId !== id) reject('DESIGN_BINDING_INCONSISTENT');
    state.markers.push(copy(marker)); state.versions.push(copy(version)); state.audits.push(copy(audit));
  }
  return state;
}

export function createOrganizationLayoutTransactionAdapter(host: OrganizationTransactionHost) {
  return {
    read(scope: OrganizationTransactionScope): Promise<SimulatedLayoutState> {
      const fixed = copy(scope);
      return host.run('READ_ONLY', tx => snapshot(tx, fixed));
    },
    atomic<T>(input: OrganizationAtomicInput, work: (draft: SimulatedLayoutState) => Promise<T>): Promise<T> {
      const fixed = copy(input);
      if (!isOrganizationOperationId(fixed.operationId) || !isOrganizationDesignId(fixed.candidateDesignId)) reject('INVALID_REQUEST');
      if (fixed.context.gangId !== fixed.gangId || fixed.context.custodyProjectId !== fixed.custodyProjectId) reject('CUSTODY_MISMATCH');
      return host.run('READ_WRITE', async tx => {
        const p = paths(fixed), before = await snapshot(tx, fixed, fixed.operationId);
        // Collision check is also a read, before any buffered write.
        if (!before.binding && await tx.get(p.design(fixed.candidateDesignId)) !== null) reject('DESIGN_BINDING_INCONSISTENT');
        const draft = copy(before), result = await work(draft);
        if (equal(before, draft)) return result; // Compatible replay has zero writes.
        if (!draft.binding || !draft.envelope) reject('DESIGN_BINDING_INCONSISTENT');
        if (before.binding && !equal(before.binding, draft.binding)) reject('DESIGN_BINDING_INCONSISTENT');
        if (draft.binding.gangId !== fixed.gangId || draft.binding.custodyProjectId !== fixed.custodyProjectId
          || draft.envelope.gangId !== fixed.gangId || draft.envelope.custodyProjectId !== fixed.custodyProjectId) reject('CUSTODY_MISMATCH');
        if (draft.binding.designId !== draft.envelope.designId
          || (!before.binding && draft.binding.designId !== fixed.candidateDesignId)) reject('DESIGN_BINDING_INCONSISTENT');
        for (const key of ['versions', 'markers', 'audits'] as const) {
          if (draft[key].length !== before[key].length + 1 || !equal(draft[key].slice(0, -1), before[key])) reject('OPERATION_CONFLICT');
        }
        const version = draft.versions[draft.versions.length - 1], marker = draft.markers[draft.markers.length - 1], audit = draft.audits[draft.audits.length - 1];
        const revision = before.envelope?.revision ?? 0;
        if (!compareOrganizationRevision(marker.expectedRevision, revision).valid || draft.envelope.revision !== revision + 1) reject('REVISION_CONFLICT');
        if (marker.operationId !== fixed.operationId || before.markers.some(m => m.operationId === marker.operationId)) reject('OPERATION_CONFLICT');
        const {resultDigest, resultingRevision, committedAt, result: outcome, ...attempt} = marker;
        if (classifyOrganizationOperation(null, attempt).status !== 'NEW_OPERATION') reject('INVALID_REQUEST');
        if (!validateOrganizationCommitRecords(draft.envelope, version, marker,
          {...fixed.context, designId: draft.binding.designId, currentRevision: draft.envelope.revision}).valid) reject('INVALID_REQUEST');
        if (audit.event !== 'ORGANIZATION_LAYOUT_SAVED' || audit.operationId !== marker.operationId || audit.designId !== marker.designId
          || audit.gangId !== fixed.gangId || audit.custodyProjectId !== fixed.custodyProjectId
          || audit.actorId !== marker.actorInstitutionalId || audit.digest !== marker.resultDigest
          || audit.previousRevision !== revision || audit.revision !== marker.resultingRevision
          || audit.reasonCode !== version.reasonCode || !equal(audit.recordedAt, version.recordedAt)
          || audit.policyVersion !== version.authorizationPolicyVersion) reject('INVALID_REQUEST');
        const root = p.design(draft.binding.designId);
        // No reads below. create is mandatory for every immutable object.
        if (!before.binding) tx.create(p.binding, copy(draft.binding));
        if (before.envelope) tx.replace(root, copy(draft.envelope)); else tx.create(root, copy(draft.envelope));
        tx.create(`${root}/versions/${version.revision}`, copy(version));
        tx.create(`${root}/operations/${marker.operationId}`, copy(marker));
        tx.create(`${root}/audit/${marker.operationId}`, copy(audit));
        return result;
      });
    },
  };
}
