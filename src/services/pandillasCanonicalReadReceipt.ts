import {createHash} from 'crypto';
import {diagnosePandillasWrite, DiagnosticDenied, type DiagnosticDependencies, type DiagnosticRequest} from './pandillasWriteDiagnostic';

/** Exact authenticated self-scope only. Private administrative download, never a grant.
 * Uses the existing P27 boundary and repositories, not an alternative authority.
 */
export async function createCanonicalReadReceipt(token: string, request: DiagnosticRequest, deps: DiagnosticDependencies) {
  let recipientId: string | undefined;
  let master: Awaited<ReturnType<DiagnosticDependencies['master']>> | undefined;
  let actions: string[] | undefined;
  const checked: DiagnosticDependencies = {...deps,
    identity: async t => {
      const actor = await deps.identity(t);
      if (recipientId !== undefined && recipientId !== actor.institutionalUserId) throw new DiagnosticDenied();
      recipientId = actor.institutionalUserId; return actor;
    },
    master: async id => {
      const current = await deps.master(id);
      if (master && (master.gangId !== current.gangId || master.projectId !== current.projectId || master.revision !== current.revision)) throw new DiagnosticDenied();
      master = {...current}; return current;
    },
    relation: async (project, actor) => {
      const r = await deps.relation(project, actor);
      if (r) actions = [...r.allowedActions];
      return r;
    }};
  const result = await diagnosePandillasWrite(token, request.gangId, checked, request);
  if (result.MASTER_CUSTODY_MATCH !== 'YES' || result.WRITE_PROJECT_MATCH !== 'YES' || result.INSTITUTIONAL_IDENTITY_MATCH !== 'YES'
    || result.RELATION_EXISTS !== 'YES' || result.RELATION_ASSIGNED !== 'YES' || result.RELATION_REVOKED !== 'NO'
    || !actions?.includes('READ') || !recipientId || !master || !deps.selection) throw new DiagnosticDenied();
  const actor = await deps.identity(token);
  if (actor.institutionalUserId !== recipientId || !['ADMIN','SUPER_ADMIN'].includes(actor.role)) throw new DiagnosticDenied();
  const now = (deps.now || Date.now)();
  if (!Number.isSafeInteger(now)) throw new DiagnosticDenied();
  const payload = {receiptVersion: 1, purpose: 'CAT148_EXACT_SELF_SCOPE', observedAtUtc: new Date(now).toISOString(),
    recipient_id: recipientId, custody_project_id: master.projectId, master_id: master.gangId, master_revision: master.revision,
    selection_revision: request.selection.selectionRevision, relation: 'ASSIGNED', revoked: false, allowed_actions: actions,
    proposal: 'NOT_QUERIED', mandate: 'NOT_QUERIED', WRITE_GRANTED: false,
    provenance: 'AUTHENTICATED_P27_READ_ONLY', consistency: 'REVALIDATED_NOT_DISTRIBUTED_ATOMIC'};
  return {...payload, sha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
}
export function validCanonicalReadReceipt(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const {sha256, ...payload} = value as Record<string, unknown>;
  const fields = 'WRITE_GRANTED,allowed_actions,consistency,custody_project_id,mandate,master_id,master_revision,observedAtUtc,provenance,proposal,purpose,receiptVersion,recipient_id,relation,revoked,selection_revision';
  return Object.keys(payload).sort().join(',') === fields.split(',').sort().join(',') && payload.purpose === 'CAT148_EXACT_SELF_SCOPE'
    && payload.WRITE_GRANTED === false && typeof sha256 === 'string'
    && sha256 === createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
