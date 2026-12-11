/** Disconnected preparation only. D01 and operational D02–D07 remain pending.
 * Explicit ports have no defaults. No route, SDK, credential, environment flag
 * or UI wiring. Local transaction atomicity never covers PostgreSQL grants.
 */
import {createOrganizationLayoutOrdinarySelection, OrdinarySelectionRejection, type OrdinarySelectionDependencies} from '../../services/organizationLayoutOrdinarySelection';
import {createOrganizationLayoutMasterR4Snapshot, MasterR4SnapshotRejection, type MasterR4SnapshotDependencies} from '../../services/organizationLayoutMasterR4Snapshot';
import {createOrganizationLayoutTransactionAdapter, type OrganizationTransactionHost} from './organizationLayoutTransactionAdapter';
import {createOrganizationLayoutSimulation, type SimulatedAuthority, type SimulatedSaveRequest, type SimulatedAudit} from './organizationLayoutSimulationService';
import {isOrganizationDesignId, type OrganizationTimestamp, type OrganizationErrorCode} from './organizationLayoutPersistenceContract';

export interface OrganizationLayoutSaveHostDependencies extends OrdinarySelectionDependencies {
  readConsistent: MasterR4SnapshotDependencies['readConsistent'];
  transaction: OrganizationTransactionHost;
  designId: () => string;
  time: () => OrganizationTimestamp;
  digest: (canonical: string) => string;
  validateAudit: (event: SimulatedAudit) => Promise<void>;
}
class SaveHostRejected extends Error {constructor(readonly code: OrganizationErrorCode) {super(code);}}
const reject = (code: OrganizationErrorCode): never => {throw new SaveHostRejected(code);};

export function createOrganizationLayoutSaveHost(deps: OrganizationLayoutSaveHostDependencies) {
  if (!deps || ['identity', 'verify', 'authorize', 'query', 'master', 'now', 'readConsistent', 'designId', 'time', 'digest', 'validateAudit']
    .some(key => typeof (deps as any)[key] !== 'function') || typeof deps.transaction?.run !== 'function') reject('DEPENDENCY_UNAVAILABLE');
  const resolve = createOrganizationLayoutOrdinarySelection(deps);
  const adapter = createOrganizationLayoutTransactionAdapter(deps.transaction);
  return {
    async save(session: unknown, request: SimulatedSaveRequest) {
      // Client input remains strict. Internally the motor passes its complete
      // verified authority to selection() during rechecks; only its four opaque
      // references belong to the ordinary resolver's public contract.
      if (!request?.selection || Object.keys(request.selection).sort().join(',') !== 'contextId,generation,selectionRevision,tabId')
        return {ok: false as const, code: 'INVALID_REQUEST' as const, observation: 'REJECTED_BEFORE_COMMIT' as const};
      let rejection: OrganizationErrorCode | undefined, committed = false, candidate = '';
      const preserve = async <T>(work: () => Promise<T>): Promise<T> => {
        try {return await work();} catch (error) {
          if (error instanceof SaveHostRejected || error instanceof OrdinarySelectionRejection || error instanceof MasterR4SnapshotRejection) rejection = error.code;
          throw error;
        }
      };
      async function grant(actor: SimulatedAuthority, action: 'READ' | 'WRITE') {
        const result = await deps.authorize({sessionToken: session, projectId: actor.context.custodyProjectId, action});
        if (!result.allowed) reject(result.code === 'PROJECT_ACCESS_UNAVAILABLE' ? 'DEPENDENCY_UNAVAILABLE'
          : result.code === 'PROJECT_ACCESS_UNAUTHENTICATED' || result.code === 'PROJECT_ACCESS_IDENTITY_NOT_FOUND' ? 'SESSION_REJECTED'
          : action === 'WRITE' ? 'WRITE_DENIED' : 'READ_DENIED');
        if (!result.allowed) return false;
        if (result.actor.institutionalUserId !== actor.actorId || result.projectId !== actor.context.custodyProjectId
          || result.action !== action || result.policyVersion !== 'EXPLICIT_ACTION_GRANT_V1'
          || result.authorizationBasis !== 'EXPLICIT_ACTIVE_ACTION_GRANT') reject(action === 'WRITE' ? 'WRITE_DENIED' : 'READ_DENIED');
        return true;
      }
      const snapshot = createOrganizationLayoutMasterR4Snapshot({readConsistent: deps.readConsistent, now: deps.now,
        isCurrent: async expected => {
          const current = await resolve(session, {contextId: expected.contextId, tabId: expected.tabId,
            selectionRevision: expected.selectionRevision, generation: expected.generation});
          return Object.keys(expected).every(key => current[key as keyof typeof current] === expected[key as keyof typeof expected]);
        }});
      const engine = createOrganizationLayoutSimulation({
        selection: reference => preserve(async () => {
          const {contextId, tabId, selectionRevision, generation} = reference;
          const selected = await resolve(session, {contextId, tabId, selectionRevision, generation});
          const preliminary = {...selected, authenticated: true, active: true, expectedMemberIds: [],
            context: {custodyProjectId: selected.custodyProjectId}} as unknown as SimulatedAuthority;
          await grant(preliminary, 'WRITE'); // No complete R4/layout read before WRITE.
          const {expectedMemberIds, ...context} = await snapshot(selected);
          return {...selected, authenticated: true, active: true, expectedMemberIds, context};
        }),
        authorize: (actor, action) => preserve(() => grant(actor, action)),
        atomic: (scope, work) => preserve(async () => {
          // The existing engine validates the complete request before this port.
          const selected = await resolve(session, request.selection);
          const {expectedMemberIds: _, ...context} = await snapshot(selected);
          if (scope.gangId !== context.gangId || scope.custodyProjectId !== context.custodyProjectId) reject('CUSTODY_MISMATCH');
          const result = await adapter.atomic({...scope, context, candidateDesignId: candidate, operationId: request.operationId}, work);
          committed = true; return result;
        }),
        read: () => Promise.reject(new SaveHostRejected('READ_DENIED')),
        designId: () => {candidate = deps.designId(); if (!isOrganizationDesignId(candidate)) reject('INVALID_REQUEST'); return candidate;},
        time: deps.time, digest: deps.digest, validateAudit: deps.validateAudit,
      });
      const result = await engine.save(request);
      // Never erase the engine's uncertain/postcommit observation or imply rollback.
      return !result.ok && rejection && !committed
        ? {ok: false as const, code: rejection, observation: 'REJECTED_BEFORE_COMMIT' as const} : result;
    },
  };
}
