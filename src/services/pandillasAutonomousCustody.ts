import {isInstitutionalDataGrant} from '@/utils/platformOperatorPolicy';
import {authorizePandillasCatalogCreation,listPandillasCatalogCreateTargets} from './pandillasCatalogReadAccess';
import 'server-only';
import { getInstitutionalAccessPool } from '@/lib/db';
import { resolveInstitutionalSessionIdentity } from './institutionalSessionIdentityService';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { validAuthorizationId } from './institutionalAuthorizationProjectionService';
import { mutateInstitutionalGang } from './institutionalGangBoundary';

export type PandillasWriteCustody = Readonly<{ custodyProjectId: string; label: string }>;
export type PandillasCustodyResult = { status: 'AVAILABLE' | 'NO_AUTHORIZED_CUSTODY' | 'UNAVAILABLE'; custodies: PandillasWriteCustody[] };
type Dependencies = {
  identity: typeof resolveInstitutionalSessionIdentity;
  authorize: typeof authorizeInstitutionalProjectAccess;
  targets: (actorId: string, actor?: Awaited<ReturnType<typeof resolveInstitutionalSessionIdentity>>) => Promise<string[]>;
  mutate: typeof mutateInstitutionalGang;
};
const defaults: Dependencies = {
  identity: resolveInstitutionalSessionIdentity,
  authorize: input => authorizePandillasCatalogCreation(input),
  mutate: mutateInstitutionalGang,
  async targets(actorId, actor) {
    const result = await getInstitutionalAccessPool().query(
      `SELECT project_id FROM public.institutional_project_access
       WHERE institutional_user_id=$1 AND relation='ASSIGNED' AND revoked_at IS NULL
         AND allowed_actions @> ARRAY['READ','WRITE']::text[] ORDER BY project_id LIMIT 201`, [actorId]);
    return [...new Set([...result.rows.map(row => row.project_id),...(actor ? await listPandillasCatalogCreateTargets(actor) : [])])];
  },
};
/** Existing grant/project IDs are technical custody. No CASE, project creation or permission grant. */
export function createPandillasAutonomousCustody(overrides: Partial<Dependencies> = {}) {
  const d = { ...defaults, ...overrides };
  async function authorized(session: unknown, projectId: string) {
    if (!validAuthorizationId(projectId)) throw Error('PANDILLAS_CUSTODY_INVALID');
    const actor = await d.identity(session);
    for (const action of ['READ', 'WRITE'] as const) {
      const access = await d.authorize({ sessionToken: session, projectId, action });
      if (!access.allowed && access.code === 'PROJECT_ACCESS_UNAVAILABLE') throw Error('PANDILLAS_CUSTODY_UNAVAILABLE');
      if (!access.allowed || access.actor.institutionalUserId !== actor.institutionalUserId
        || access.projectId !== projectId || access.action !== action
        || !(isInstitutionalDataGrant(access)
          || access.authorizationBasis === 'EXPLICIT_PANDILLAS_CATALOG_GRANT' && access.policyVersion === 'PANDILLAS_CATALOG_CREATE_GRANT_V1')) throw Error('PANDILLAS_CUSTODY_ACCESS_DENIED');
    }
    return actor;
  }
  return Object.freeze({
    async list(session: unknown): Promise<PandillasCustodyResult> {
      try {
        const actor = await d.identity(session), ids = await d.targets(actor.institutionalUserId, actor);
        if (ids.length > 200 || new Set(ids).size !== ids.length || ids.some(id => !validAuthorizationId(id))) throw Error('PANDILLAS_CUSTODY_SOURCE_INVALID');
        const custodies: PandillasWriteCustody[] = [];
        for (const id of ids) {
          try { await authorized(session, id); custodies.push({ custodyProjectId: id, label: `Custodia autorizada ${custodies.length + 1}` }); }
          catch (error) { if (!(error instanceof Error) || error.message !== 'PANDILLAS_CUSTODY_ACCESS_DENIED') throw error; }
        }
        return { status: custodies.length ? 'AVAILABLE' : 'NO_AUTHORIZED_CUSTODY', custodies };
      } catch { return { status: 'UNAVAILABLE', custodies: [] }; }
    },
    async create(session: unknown, input: { custodyProjectId: string; operationId: string; influenceSelection?:import('@/modules/pandillas/pandillasInfluenceSelection').InfluenceChoice; data: Record<string, unknown> }): Promise<string> {
      if (!input || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.operationId)) throw Error('PANDILLAS_OPERATION_INVALID');
      await authorized(session, input.custodyProjectId);
      const source = input.data;
      if (!source || Array.isArray(source) || typeof source !== 'object'
        || source.id !== undefined || source.projectId !== undefined && source.projectId !== input.custodyProjectId
        || ['pandillasCustody', 'createdBy', 'createdAt', 'updatedBy', 'updatedAt'].some(k => Object.hasOwn(source, k))) throw Error('PANDILLAS_CREATE_METADATA_FORBIDDEN');
      if (!Array.isArray(source.integrantes) || source.integrantes.length) throw Error('PANDILLAS_CREATE_MASTER_FIRST');
      if (typeof source.nombre !== 'string' || !source.nombre.trim() || !/[\p{L}\p{N}]/u.test(source.nombre)) throw Error('PANDILLAS_NAME_INVALID');
      // The server sets registration time; client clock drift cannot change a retry digest.
      const { id: ignoredId, projectId: ignoredProject, fechaRegistro: ignoredDate, ...data } = source;
      const result = await d.mutate(session, { operation: 'SAVE', projectId: input.custodyProjectId,
        id: input.operationId, data: { ...data, projectId: input.custodyProjectId },
        options: { requireAbsent: true, operationId: input.operationId,...(input.influenceSelection?{influenceSelection:input.influenceSelection}:{}) } });
      if (typeof result !== 'string' || result !== input.operationId) throw Error('PANDILLAS_CREATION_UNCONFIRMED');
      // A denial after commit is uncertainty, not a fictitious distributed rollback.
      try { await authorized(session, input.custodyProjectId); }
      catch { throw Error('PANDILLAS_CREATION_AUTHORITY_UNCERTAIN'); }
      return result;
    },
  });
}
