import 'server-only';

/** Preparation only. No env lookup, pg import, pool, grants or activation.
 * These are SQL capabilities, never institutional USER/ADMIN/SUPER_ADMIN roles.
 * P8.3-G/H still require independent verification of effective PostgreSQL rights.
 */
export const SQL_CAPABILITIES = ['RUNTIME_READ', 'AUTHENTICATED_SELF_SERVICE', 'RESTRICTED_ADMINISTRATION'] as const;
export type SqlCapability = typeof SQL_CAPABILITIES[number];
export interface SqlCapabilityConnectionInput {
  connectionString: string;
  expectedDatabaseRole: string;
}
export type SqlCapabilityConfigurationInput = Record<SqlCapability, SqlCapabilityConnectionInput>;
export interface SqlCapabilityPlan {
  readonly capability: SqlCapability;
  readonly activation: 'NOT_ACTIVATED';
  readonly effectivePrivileges: 'NOT_VERIFIED';
  readonly requiredAuthorityTableAccess: 'SELECT_ONLY';
}
const fail = (): never => { throw new Error('SQL_CAPABILITY_CONFIGURATION_REJECTED'); };
const privilegedNames = new Set(['postgres', 'root', 'rdsadmin', 'rds_superuser', 'cloudsqladmin',
  'cloudsqlsuperuser', 'azure_pg_admin', 'azuresu', 'supabase_admin', 'neon_superuser']);
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  if (Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) fail();
}

/** Validates explicit isolated inputs and returns only a non-secret preparation plan.
 * Missing capabilities never inherit DATABASE_URL or another capability's credentials.
 * Role names alone cannot establish absence of superuser/membership/DDL privileges.
 * No plan produced here authorizes execution, access to projects or provisioning.
 */
export function validateSqlCapabilityConfiguration(input: unknown): readonly SqlCapabilityPlan[] {
  if (!object(input)) return fail();
  exactKeys(input, SQL_CAPABILITIES);
  const roles = new Set<string>();
  let target: string | undefined;
  for (const capability of SQL_CAPABILITIES) {
    const entry = input[capability];
    if (!object(entry)) return fail();
    exactKeys(entry, ['connectionString', 'expectedDatabaseRole']);
    if (typeof entry.connectionString !== 'string' || !entry.connectionString
      || entry.connectionString.trim() !== entry.connectionString || /[\s\x00-\x1f\x7f]/.test(entry.connectionString)
      || typeof entry.expectedDatabaseRole !== 'string'
      || !/^[a-z_][a-z0-9_]{0,62}$/.test(entry.expectedDatabaseRole)) return fail();
    let url: URL;
    let role: string;
    let database: string;
    let password: string;
    try {
      url = new URL(entry.connectionString);
      role = decodeURIComponent(url.username);
      password = decodeURIComponent(url.password);
      database = decodeURIComponent(url.pathname.slice(1));
    } catch { return fail(); }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.hash
      || !password.trim() || !database || /[\/\x00-\x1f\x7f]/.test(database)
      || role !== entry.expectedDatabaseRole || privilegedNames.has(role)
      || roles.has(role) || (url.port && (!/^\d+$/.test(url.port) || +url.port < 1 || +url.port > 65535))) return fail();
    if (capability === 'RUNTIME_READ' ? role !== 'ceipol_app' : role === 'ceipol_app') return fail();
    // Reject options, service files, role switches, duplicate TLS settings and hidden overrides.
    const parameters = [...url.searchParams.entries()];
    if (parameters.length !== 1 || parameters[0][0] !== 'sslmode' || parameters[0][1] !== 'verify-full') return fail();
    const currentTarget = JSON.stringify([url.hostname.toLowerCase(), url.port || '5432', database]);
    if (target !== undefined && target !== currentTarget) return fail();
    target = currentTarget;
    roles.add(role);
  }
  return Object.freeze(SQL_CAPABILITIES.map(capability => Object.freeze({capability,
    activation: 'NOT_ACTIVATED' as const, effectivePrivileges: 'NOT_VERIFIED' as const,
    requiredAuthorityTableAccess: 'SELECT_ONLY' as const})));
}
