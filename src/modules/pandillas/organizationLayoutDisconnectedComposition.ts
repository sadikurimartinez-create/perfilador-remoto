/** Disconnected composition only. No default provider, transport or authority.
 * React connection remains pending at pandillas.ui.tsx's recovery/SAVE branch.
 * A caller must invalidate isCurrent on selection change and cancel on close.
 */
import type {OrganizationLoadProvider, OrganizationSaveProvider} from './pandillas.ui';
import type {OrganizationLayoutPosition} from './organizationLayoutContract';
import type {SimulatedSaveRequest} from './organizationLayoutSimulationService';
import {validateOrganizationInitialContext, type OrganizationInitialContext} from './organizationLayoutInitialContext';
import {validateOrganizationInitialPositions} from './organizationLayoutInitialPositions';
import {validateOrganizationEnvelope, validateOrganizationLoadResult, validateOrganizationSaveResult,
  isOrganizationOperationId, sanitizedOrganizationError} from './organizationLayoutPersistenceContract';

export type DisconnectedOrganizationDelivery = Awaited<ReturnType<OrganizationLoadProvider>> & {
  initialContext?: OrganizationInitialContext;
};
export type DisconnectedOrganizationStatus = {
  state: 'VALIDATED' | 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
  code?: string; confirmedPositions?: OrganizationLayoutPosition[];
};
// Keep plain-record prototypes in the caller's realm, including isolated React tests.
const copy = <T>(value: T): T => (Array.isArray(value) ? value.map(copy)
  : value !== null && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)])) : value) as T;

export function createDisconnectedOrganizationSaveCycle(input: {
  delivery: DisconnectedOrganizationDelivery;
  opening: Parameters<OrganizationLoadProvider>[0];
  provider?: OrganizationSaveProvider;
  isCurrent: () => boolean;
  operationId: () => string;
  status: (status: DisconnectedOrganizationStatus) => void;
}) {
  const {outcome} = input.delivery;
  if (!input.provider || outcome?.ok !== true || !input.isCurrent()
    || outcome.result.selectionGeneration !== input.opening.selectionGeneration
    || !Number.isSafeInteger(input.opening.selectionGeneration) || input.opening.selectionGeneration < 0) return undefined;
  const found = outcome.result.status === 'FOUND' ? outcome.result : undefined;
  if (!found && outcome.result.status !== 'ABSENT') return undefined;
  const context = found ? input.delivery.validationContext : input.delivery.initialContext;
  if (!context || context.gangId !== input.opening.gangId || context.custodyProjectId !== input.opening.custodyProjectId
    || context.masterRevision !== input.opening.masterRevision) return undefined;
  if (found && !validateOrganizationLoadResult(found, context).valid) return undefined;
  let initialContext: OrganizationInitialContext;
  if (found) {
    const {designId: ignoredDesign, currentRevision: ignoredRevision, ...initial} = input.delivery.validationContext!;
    if (!validateOrganizationInitialContext(initial).valid) return undefined;
    initialContext = copy(initial);
  } else {
    if (!validateOrganizationInitialContext(context).valid) return undefined;
    initialContext = copy(context);
  }
  const ids = initialContext.identities.map(i => i.memberIdentityId);
  if (input.opening.memberIdentityIds.length !== ids.length
    || new Set(input.opening.memberIdentityIds).size !== ids.length
    || !input.opening.memberIdentityIds.every(id => ids.includes(id))) return undefined;
  const opening = copy(input.opening), envelope = found ? copy(found.envelope) : undefined;
  const provider = input.provider;
  let designReference = envelope?.designId, revision = envelope?.revision ?? 0, digest = envelope?.canonicalDigest;
  let closed = false, pending = false, confirmed = '';
  let controller: AbortController | undefined;
  let attempt: {key: string; proposal: Omit<SimulatedSaveRequest, 'selection'>} | undefined;
  const current = () => !closed && input.isCurrent();
  return {
    cancel() {
      const notify = current() && pending; closed = true; controller?.abort();
      if (notify) input.status({state: 'CANCELLED'});
    },
    async submit(positions: OrganizationLayoutPosition[]) {
      if (!current() || pending) return;
      const validation = validateOrganizationInitialPositions(initialContext, positions);
      if (!validation.valid) {input.status({state: 'REJECTED', code: validation.error}); return;}
      const values = copy(positions);
      if (envelope) {
        const checked = validateOrganizationEnvelope({...envelope, revision, canonicalDigest: digest, positions: values},
          {...initialContext, designId: designReference, currentRevision: revision});
        if (!checked.valid) {input.status({state: 'REJECTED', code: checked.code}); return;}
      }
      const key = JSON.stringify(values);
      if (key === confirmed) return;
      pending = true;
      try {
        input.status({state: 'VALIDATED'});
        if (!attempt || attempt.key !== key) {
          const operationId = input.operationId();
          if (!isOrganizationOperationId(operationId)) {input.status({state: 'REJECTED', code: 'INVALID_REQUEST'}); return;}
          attempt = {key, proposal: {expectedRevision: revision, ...(designReference ? {expectedDesignReference: designReference} : {}),
            operationId, expectedMasterRevision: initialContext.masterRevision,
            expectedMembers: initialContext.identities.map(i => ({memberIdentityId: i.memberIdentityId, identityVersion: i.identityVersion})),
            positions: values, reasonCode: revision === 0 ? 'INITIAL_LAYOUT' : 'MANUAL_LAYOUT_UPDATE'}};
        }
        const ticket = attempt;
        controller = new AbortController(); const signal = controller.signal;
        input.status({state: 'PENDING'});
        const result = await provider(copy(opening), copy(ticket.proposal), {signal});
        if (!current() || signal.aborted) return;
        if (result?.ok !== true) {input.status({state: 'REJECTED', code: sanitizedOrganizationError(result?.code).code}); return;}
        if (!validateOrganizationSaveResult(result.result).valid
          || (designReference !== undefined && result.result.designReference !== designReference)
          || result.result.revision !== ticket.proposal.expectedRevision + 1
          || result.result.selectionGeneration !== opening.selectionGeneration) {
          input.status({state: 'REJECTED', code: 'INVALID_REQUEST'}); return;
        }
        designReference = result.result.designReference; revision = result.result.revision; digest = result.result.canonicalDigest;
        confirmed = ticket.key; attempt = undefined;
        input.status({state: 'CONFIRMED', confirmedPositions: copy(values)});
      } catch {if (current() && !controller?.signal.aborted) input.status({state: 'REJECTED', code: 'DEPENDENCY_UNAVAILABLE'});}
      finally {pending = false;}
    },
  };
}
