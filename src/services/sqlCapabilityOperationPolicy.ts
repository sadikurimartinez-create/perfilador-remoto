import 'server-only';
import type { InstitutionalActor } from '@/types/institutionalProjectAccess';
import type { SqlCapability } from '@/lib/sqlCapabilityConfiguration';

export function canManageInstitutionalUsers(actor: InstitutionalActor): boolean {
  return ['ADMIN', 'SUPER_ADMIN'].includes(actor.role);
}
export function canCreateInstitutionalRole(actor: InstitutionalActor, target: unknown): boolean {
  return canManageInstitutionalUsers(actor) && (target === 'USER' || target === 'ADMIN' && actor.role === 'SUPER_ADMIN');
}
const contracts = {
  LOGIN_READ: ['RUNTIME_READ', ['id','username','password_hash','role','name','profile']],
  SESSION_READ: ['RUNTIME_READ', ['id','username','role']],
  PROFILE_READ: ['RUNTIME_READ', ['id','name','profile']],
  AUTHORITY_READ: ['RUNTIME_READ', ['project_id','institutional_user_id','relation','allowed_actions','revoked_at']],
  PROFILE_UPDATE: ['AUTHENTICATED_SELF_SERVICE', ['name','profile']],
  PASSWORD_UPDATE: ['AUTHENTICATED_SELF_SERVICE', ['password_hash']],
  USERS_LIST: ['RESTRICTED_ADMINISTRATION', ['id','username','role','name','created_at']],
  USERS_CREATE: ['RESTRICTED_ADMINISTRATION', ['username','password_hash','role','name']],
  USERS_DELETE: ['RESTRICTED_ADMINISTRATION', ['id','role']],
} as const;
export type SqlInstitutionalOperation = keyof typeof contracts;

/** Declarative activation seam only. Existing routes keep getPool until separately
 * approved credentials, column grants and integration have been accredited.
 * No SELECT *, arbitrary SQL, connections, environment flags or fallback.
 */
export function prepareSqlCapabilityOperation(operation: SqlInstitutionalOperation, actor?: InstitutionalActor) {
  if (!Object.hasOwn(contracts, operation)) throw new Error('SQL_OPERATION_UNSUPPORTED');
  const [capability, columns] = contracts[operation];
  if (operation !== 'LOGIN_READ' && (!actor || !['USER','ADMIN','SUPER_ADMIN'].includes(actor.role)
    || !actor.institutionalUserId?.trim())) throw new Error('SQL_OPERATION_IDENTITY_REQUIRED');
  if (capability === 'RESTRICTED_ADMINISTRATION' && !canManageInstitutionalUsers(actor!)) throw new Error('SQL_OPERATION_DENIED');
  return Object.freeze({operation, capability: capability as SqlCapability, columns: Object.freeze([...columns]),
    subjectId: capability === 'AUTHENTICATED_SELF_SERVICE' ? actor!.institutionalUserId : null,
    activation: 'BLOCKED_PENDING_ADMINISTRATIVE_ACTIVATION' as const});
}
/** Deliberately no adapter/default pool. Prepared contracts cannot execute SQL. */
export function executePreparedSqlCapability(): never {
  throw new Error('SQL_CAPABILITY_NOT_ACTIVATED');
}
