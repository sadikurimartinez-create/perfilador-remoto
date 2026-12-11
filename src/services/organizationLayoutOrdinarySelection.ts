import {isInstitutionalDataGrant} from '@/utils/platformOperatorPolicy';
/** Inactive ordinary READ resolver. No SQL client, default host, route or role bypass. */
import {createHash} from 'crypto';
import type {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import type {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import type {VerifiedOrganizationSelection} from './organizationLayoutInstitutionalReadProvider';
import type {SimulatedSelection} from '../modules/pandillas/organizationLayoutSimulationService';

export interface OrdinarySelectionRow {
  context_id: string; session_digest: string; tab_id: string; revision: string | number;
  gang_id: string; custody_project_id: string; master_revision: string | number; state: string;
  session_issued_at: Date | string; session_expires_at: Date | string; expires_at: Date | string;
}
export interface OrdinarySelectionDependencies {
  identity: typeof resolveInstitutionalSessionIdentity;
  verify: (serverToken: string) => {createdAt?: number} | null;
  authorize: typeof authorizeInstitutionalProjectAccess;
  query: (sql: string, parameters: readonly unknown[]) => Promise<{rows: OrdinarySelectionRow[]}>;
  /** Canonical document ID, institutional custody and authentic updatedAt revision. */
  master: (gangId: string) => Promise<{gangId: string; projectId: string; revision: string | number}>;
  now: () => number;
}
export class OrdinarySelectionRejection extends Error {
  constructor(readonly code: 'INVALID_REQUEST' | 'SESSION_REJECTED' | 'READ_DENIED' | 'SELECTION_STALE' | 'CUSTODY_MISMATCH' | 'MASTER_STALE' | 'DEPENDENCY_UNAVAILABLE') {super(code);}
}
const fail = (code: OrdinarySelectionRejection['code']): never => {throw new OrdinarySelectionRejection(code);};
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const opaque = (v: unknown): v is string => typeof v === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(v);
function integer(v: unknown, code: OrdinarySelectionRejection['code']): number {
  if (typeof v !== 'number' && (typeof v !== 'string' || !/^(0|[1-9][0-9]*)$/.test(v))) return fail(code);
  const value = Number(v);
  if (!Number.isSafeInteger(value) || value < 0) return fail(code);
  return value;
}
const millis = (v: Date | string) => v instanceof Date ? v.getTime() : typeof v === 'string' ? Date.parse(v) : NaN;

/** Compatible with OrganizationInstitutionalReadDependencies.selection.
 * generation is response correlation only; the SQL revision authoritatively binds selection.
 */
export function createOrganizationLayoutOrdinarySelection(deps: OrdinarySelectionDependencies) {
  if (!deps || ['identity', 'verify', 'authorize', 'query', 'master', 'now'].some(k => typeof (deps as any)[k] !== 'function')) fail('DEPENDENCY_UNAVAILABLE');
  return async function resolveOrdinarySelection(session: unknown, reference: SimulatedSelection): Promise<VerifiedOrganizationSelection> {
    try {
      if (typeof window !== 'undefined' || typeof session !== 'string' || !session) fail('SESSION_REJECTED');
      const serverToken = typeof session === 'string' && session ? session : fail('SESSION_REJECTED');
      if (!reference || Object.keys(reference).sort().join(',') !== 'contextId,generation,selectionRevision,tabId'
        || !uuid(reference.contextId) || !uuid(reference.tabId) || !Number.isSafeInteger(reference.selectionRevision) || reference.selectionRevision < 1
        || !Number.isSafeInteger(reference.generation) || reference.generation < 0) fail('INVALID_REQUEST');
      const ref = {...reference};
      const digest = createHash('sha256').update(serverToken).digest('hex'); // Server token only, never caller-supplied digest.
      async function authenticated() {
        try {
          const actor = await deps.identity(serverToken), issued = deps.verify(serverToken)?.createdAt, now = deps.now();
          if (!actor.institutionalUserId || typeof issued !== 'number' || !Number.isFinite(issued) || !Number.isFinite(now)
            || issued > now || now - issued >= 7200000) return fail('SESSION_REJECTED');
          return {actor, issued, now};
        } catch (error) {if (error instanceof OrdinarySelectionRejection) throw error; return fail('SESSION_REJECTED');}
      }
      const initial = await authenticated();
      async function readSelection(now: number) {
        let result: Awaited<ReturnType<OrdinarySelectionDependencies['query']>>;
        try {result = await deps.query('SELECT * FROM public.pandillas_selection_read($1,$2,$3,$4)', [ref.contextId, digest, ref.tabId, ref.selectionRevision]);}
        catch (error) {
          if (error !== null && typeof error === 'object' && 'code' in error && 'message' in error
            && error.code === 'P0001' && error.message === 'SELECTION_UNAVAILABLE') return fail('SELECTION_STALE');
          throw error;
        }
        if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) return fail('SELECTION_STALE');
        const row = result.rows[0], expires = millis(row.expires_at), issued = millis(row.session_issued_at), sessionExpires = millis(row.session_expires_at);
        if (row.context_id !== ref.contextId || row.tab_id !== ref.tabId || row.session_digest !== digest
          || integer(row.revision, 'SELECTION_STALE') !== ref.selectionRevision || row.state !== 'ACTIVE'
          || !Number.isFinite(expires) || expires <= now || issued !== initial.issued || sessionExpires !== initial.issued + 7200000
          || expires > sessionExpires || sessionExpires <= now) return fail('SELECTION_STALE');
        if (!opaque(row.gang_id) || !opaque(row.custody_project_id)) return fail('CUSTODY_MISMATCH');
        return {...row, revision: ref.selectionRevision, master_revision: integer(row.master_revision, 'MASTER_STALE'), expires, sessionExpires};
      }
      async function grant(projectId: string) {
        const access = await deps.authorize({sessionToken: serverToken, projectId, action: 'READ'});
        if (!access.allowed) return fail(access.code === 'PROJECT_ACCESS_UNAVAILABLE' ? 'DEPENDENCY_UNAVAILABLE' : 'READ_DENIED');
        if (access.actor.institutionalUserId !== initial.actor.institutionalUserId || access.projectId !== projectId
          || access.action !== 'READ' || !isInstitutionalDataGrant(access)) fail('READ_DENIED');
      }
      async function master(row: Awaited<ReturnType<typeof readSelection>>) {
        const current = await deps.master(row.gang_id);
        if (!current || current.gangId !== row.gang_id || current.projectId !== row.custody_project_id) fail('CUSTODY_MISMATCH');
        if (integer(current.revision, 'MASTER_STALE') !== row.master_revision) fail('MASTER_STALE');
      }
      const row = await readSelection(initial.now);
      await grant(row.custody_project_id); await master(row);
      const finalSession = await authenticated();
      if (finalSession.actor.institutionalUserId !== initial.actor.institutionalUserId || finalSession.issued !== initial.issued) fail('SESSION_REJECTED');
      const final = await readSelection(finalSession.now);
      if (final.gang_id !== row.gang_id || final.custody_project_id !== row.custody_project_id || final.master_revision !== row.master_revision
        || final.expires !== row.expires || final.sessionExpires !== row.sessionExpires) fail('SELECTION_STALE');
      await master(final); await grant(final.custody_project_id);
      const returnedAt = deps.now();
      if (!Number.isFinite(returnedAt) || returnedAt < initial.issued || returnedAt >= final.sessionExpires) fail('SESSION_REJECTED');
      if (returnedAt >= final.expires) fail('SELECTION_STALE');
      return {...ref, actorId: initial.actor.institutionalUserId, sessionReference: digest, gangId: row.gang_id,
        custodyProjectId: row.custody_project_id, masterRevision: row.master_revision, state: 'ACTIVE', expiresAt: row.expires, sessionExpiresAt: row.sessionExpires};
    } catch (error) {if (error instanceof OrdinarySelectionRejection) throw error; return fail('DEPENDENCY_UNAVAILABLE');}
  };
}
