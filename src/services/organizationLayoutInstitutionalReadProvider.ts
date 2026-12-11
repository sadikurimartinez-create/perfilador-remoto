import {isInstitutionalDataGrant} from '@/utils/platformOperatorPolicy';
/** Inactive server-host contract. No default dependencies, credentials, SDK or route.
 * Production wiring requires separately authorized, session-bound selection and
 * complete consistent MASTER/R4 readers. Injected hints never grant READ.
 */
import type {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import type {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import type {createOrganizationLayoutTransactionAdapter} from '../modules/pandillas/organizationLayoutTransactionAdapter';
import {createOrganizationLayoutSimulation, type SimulatedSelection, type SimulatedAuthority} from '../modules/pandillas/organizationLayoutSimulationService';
import {validateOrganizationR4Batch} from '../modules/pandillas/organizationR4BatchValidation';
import {validateOrganizationInitialContext, type OrganizationInitialContext} from '../modules/pandillas/organizationLayoutInitialContext';
import type {OrganizationPersistenceContext, OrganizationErrorCode} from '../modules/pandillas/organizationLayoutPersistenceContract';

export interface VerifiedOrganizationSelection extends SimulatedSelection {
  actorId: string; sessionReference: string; gangId: string; custodyProjectId: string;
  masterRevision: number; state: 'ACTIVE'; expiresAt: number; sessionExpiresAt: number;
}
export type VerifiedOrganizationSnapshot = Omit<OrganizationPersistenceContext, 'designId' | 'currentRevision'> & {expectedMemberIds: string[]};
export interface OrganizationInstitutionalReadDependencies {
  identity: typeof resolveInstitutionalSessionIdentity;
  authorize: typeof authorizeInstitutionalProjectAccess;
  /** Must read the existing session-digest/tab-bound server selection, not browser scope. */
  selection: (session: unknown, reference: SimulatedSelection) => Promise<VerifiedOrganizationSelection>;
  /** Consistent canonical MASTER plus complete ACTIVE/reconciled R4, with real versions. */
  snapshot: (selection: VerifiedOrganizationSelection) => Promise<VerifiedOrganizationSnapshot>;
  /** Existing transaction adapter's canonical binding read; never HISTORY or arbitrary design IDs. */
  readLayout: ReturnType<typeof createOrganizationLayoutTransactionAdapter>['read'];
  digest: (canonical: string) => string;
  now: () => number;
}
class ReadRejected extends Error {constructor(readonly code: OrganizationErrorCode) {super(code);}}
const reject = (code: OrganizationErrorCode): never => {throw new ReadRejected(code);};
const id = (v: unknown): v is string => typeof v === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(v);
const same = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && new Set(b).size === b.length && a.every(v => b.includes(v));

export function createOrganizationLayoutInstitutionalReadProvider(deps: OrganizationInstitutionalReadDependencies) {
  if (!deps || ['identity', 'authorize', 'selection', 'snapshot', 'readLayout', 'digest', 'now'].some(k => typeof (deps as any)[k] !== 'function'))
    throw new ReadRejected('DEPENDENCY_UNAVAILABLE');
  return {
    async load(session: unknown, reference: SimulatedSelection) {
      try {
        if (typeof window !== 'undefined') reject('SESSION_REJECTED');
        if (typeof session !== 'string' || !session) reject('SESSION_REJECTED');
        if (!reference || Object.keys(reference).sort().join(',') !== 'contextId,generation,selectionRevision,tabId'
          || !id(reference.contextId) || !id(reference.tabId) || !Number.isSafeInteger(reference.selectionRevision) || reference.selectionRevision < 1
          || !Number.isSafeInteger(reference.generation) || reference.generation < 0) reject('INVALID_REQUEST');
        const ref = {...reference};
        async function grant(authority: SimulatedAuthority) {
          const access = await deps.authorize({sessionToken: session, projectId: authority.context.custodyProjectId, action: 'READ'});
          if (!access.allowed) reject(access.code === 'PROJECT_ACCESS_UNAVAILABLE' ? 'DEPENDENCY_UNAVAILABLE'
            : access.code === 'PROJECT_ACCESS_UNAUTHENTICATED' || access.code === 'PROJECT_ACCESS_IDENTITY_NOT_FOUND' ? 'SESSION_REJECTED' : 'READ_DENIED');
          if (!access.allowed) return false;
          if (access.actor.institutionalUserId !== authority.actorId || access.projectId !== authority.context.custodyProjectId
            || access.action !== 'READ' || !isInstitutionalDataGrant(access)) reject('READ_DENIED');
          return true;
        }
        async function authority(): Promise<SimulatedAuthority> {
          let actor;
          try {actor = await deps.identity(session);} catch {return reject('SESSION_REJECTED');}
          const selection = await deps.selection(session, ref), now = deps.now();
          if (selection.actorId !== actor.institutionalUserId || !selection.sessionReference) reject('SESSION_REJECTED');
          if (['contextId', 'tabId', 'selectionRevision', 'generation'].some(k => (selection as any)[k] !== (ref as any)[k])
            || selection.state !== 'ACTIVE' || !Number.isFinite(now) || !Number.isFinite(selection.expiresAt)
            || !Number.isFinite(selection.sessionExpiresAt) || selection.expiresAt <= now || selection.sessionExpiresAt <= now
            || selection.expiresAt > selection.sessionExpiresAt) reject('SELECTION_STALE');
          if (!id(selection.gangId) || !id(selection.custodyProjectId)) reject('CUSTODY_MISMATCH');
          const preliminary = {...ref, authenticated: true, active: true, actorId: actor.institutionalUserId,
            sessionReference: selection.sessionReference, expectedMemberIds: [], context: {custodyProjectId: selection.custodyProjectId}} as unknown as SimulatedAuthority;
          await grant(preliminary); // Authorize before reading any MASTER/R4 or layout.
          const snapshot = await deps.snapshot(selection);
          if (snapshot.gangId !== selection.gangId || snapshot.custodyProjectId !== selection.custodyProjectId) reject('CUSTODY_MISMATCH');
          if (!Number.isSafeInteger(selection.masterRevision) || selection.masterRevision < 0 || snapshot.masterRevision !== selection.masterRevision) reject('MASTER_STALE');
          if (!Array.isArray(snapshot.expectedMemberIds) || !snapshot.expectedMemberIds.length || !Array.isArray(snapshot.identities)
            || snapshot.identities.length > 200 || !Number.isSafeInteger(snapshot.identityCandidateCount)
            || snapshot.identityCandidateCount < snapshot.identities.length || snapshot.identityCandidateCount > 200
            || !Number.isSafeInteger(snapshot.associationCount) || snapshot.associationCount < 0 || snapshot.associationCount > 1000
            || !Array.isArray(snapshot.expectedPages) || !same(snapshot.expectedMemberIds, snapshot.expectedPages.map(p => p.memberIdentityId))
            || snapshot.expectedPages.some(p => !Number.isSafeInteger(p.page) || p.page < 0 || p.page >= snapshot.identities.length)
            || !same(snapshot.expectedMemberIds, snapshot.identities.map(i => i.memberIdentityId))
            || snapshot.identities.some(i => i.identityState !== 'VERIFIED_R4')
            || !validateOrganizationR4Batch({gangId: selection.gangId, custodyProjectId: selection.custodyProjectId,
              masterUpdatedAt: selection.masterRevision, expectedMemberIdentityIds: snapshot.expectedMemberIds}, snapshot.identities).valid) reject('R4_INCOMPATIBLE');
          const {expectedMemberIds, ...context} = snapshot;
          return {...preliminary, expectedMemberIds: [...expectedMemberIds], context};
        }
        let checked: SimulatedAuthority | undefined;
        let rejected: OrganizationErrorCode | undefined;
        async function preserve<T>(work: () => Promise<T>): Promise<T> {
          try {return await work();} catch (error) {if (error instanceof ReadRejected) rejected = error.code; throw error;}
        }
        const unavailable = (): never => reject('READ_DENIED');
        const engine = createOrganizationLayoutSimulation({selection: () => preserve(async () => {checked = await authority(); return checked;}),
          authorize: (a, action) => action === 'READ' ? preserve(() => grant(a)) : Promise.resolve(false), read: scope => deps.readLayout(scope),
          atomic: async () => unavailable(), designId: unavailable, time: unavailable, validateAudit: async () => unavailable(), digest: deps.digest});
        const outcome = await engine.load(ref);
        if (outcome.ok !== true) return {outcome: {ok: false as const, code: rejected ?? outcome.code}};
        if (outcome.result.status === 'ABSENT') {
          if (!checked) throw new ReadRejected('SELECTION_STALE');
          if (checked.generation !== ref.generation || outcome.result.selectionGeneration !== ref.generation) throw new ReadRejected('SELECTION_STALE');
          const validation = validateOrganizationInitialContext(checked.context);
          if (!validation.valid) reject(validation.error);
          // Detached verified evidence only; no design, revision or WRITE grant.
          const initialContext: OrganizationInitialContext = structuredClone(checked.context);
          return {outcome, initialContext};
        }
        if (outcome.result.status !== 'FOUND') return {outcome};
        const e = outcome.result.envelope;
        const validationContext: OrganizationPersistenceContext = {...checked!.context, designId: e.designId, currentRevision: e.revision};
        return {outcome, validationContext};
      } catch (error) {
        return {outcome: {ok: false as const, code: error instanceof ReadRejected ? error.code : 'DEPENDENCY_UNAVAILABLE' as const}};
      }
    },
  };
}
