import 'server-only';
import { Pool } from 'pg';
export type MutableSqlCapability = 'SELF_SERVICE' | 'USER_ADMINISTRATION';
const settings = {
  SELF_SERVICE: ['CEIPOL_SELF_SERVICE_DATABASE_URL', 'ceipol_self_service'],
  USER_ADMINISTRATION: ['CEIPOL_USER_ADMINISTRATION_DATABASE_URL', 'ceipol_user_administration'],
} as const;
const pools = new Map<MutableSqlCapability, Pool>();
const configurations = new Map<MutableSqlCapability, string>();
/** No DATABASE_URL fallback. Institutional authorization remains in each caller. */
export async function getSqlCapabilityPool(capability: MutableSqlCapability): Promise<Pool> {
  try {
    const [variable, role] = settings[capability];
    const raw = process.env[variable];
    if (!raw || raw.trim() !== raw) throw new Error();
    const url = new URL(raw);
    const runtime = new URL(process.env.DATABASE_URL || '');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || decodeURIComponent(url.username) !== role
      || !url.password || !url.pathname.slice(1) || url.hash
      || url.hostname !== runtime.hostname || (url.port || '5432') !== (runtime.port || '5432')
      || url.pathname !== runtime.pathname || [...url.searchParams.keys()].some(k => k !== 'sslmode')
      || url.searchParams.getAll('sslmode').length !== 1
      || !(url.searchParams.get('sslmode') === 'verify-full' || (local && url.searchParams.get('sslmode') === 'disable'))) throw new Error();
    if (configurations.has(capability) && configurations.get(capability) !== raw) throw new Error();
    let pool = pools.get(capability);
    if (!pool) { pool = new Pool({ connectionString: raw, max: 3, connectionTimeoutMillis: 2000 }); pools.set(capability, pool); configurations.set(capability, raw); }
    const client = await pool.connect();
    try {
      const result = await client.query(`SELECT current_user = $1 AND session_user = $1
        AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
        AND rolconfig IS NULL
        AND NOT (
  (r.rolname='ceipol_self_service' AND (has_table_privilege(r.oid,'public.users','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.oid,'public.users','INSERT,REFERENCES') OR EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid='public.users'::regclass AND a.attnum>0 AND NOT a.attisdropped AND a.attname NOT IN ('name','profile','password_hash') AND has_column_privilege(r.oid,a.attrelid,a.attnum,'UPDATE'))))
  OR (r.rolname='ceipol_user_administration' AND (has_table_privilege(r.oid,'public.users','INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.oid,'public.users','UPDATE,REFERENCES') OR has_column_privilege(r.oid,'public.users','password_hash','SELECT') OR EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid='public.users'::regclass AND a.attnum>0 AND NOT a.attisdropped AND a.attname NOT IN ('username','password_hash','role','name') AND has_column_privilege(r.oid,a.attrelid,a.attnum,'INSERT'))))
 )
        AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member = r.oid OR roleid = r.oid)
        AND NOT EXISTS (SELECT 1 FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass AND refobjid = r.oid AND deptype = 'o')
        AND NOT has_database_privilege(current_database(), 'CREATE')
        AND NOT has_schema_privilege('public', 'CREATE')
        AND NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
          AND c.relkind IN ('r','p','v','m','f') AND c.oid <> 'public.users'::regclass
          AND (has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(c.oid,'INSERT,UPDATE,REFERENCES')))
        AND NOT has_table_privilege('public.institutional_project_access', 'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
        AND NOT has_any_column_privilege('public.institutional_project_access', 'INSERT,UPDATE,REFERENCES') AS safe
        FROM pg_roles r WHERE rolname = current_user`, [role]);
      if (result.rows.length !== 1 || result.rows[0].safe !== true) throw new Error();
    } finally { client.release(); }
    return pool;
  } catch { throw new Error('SQL_CAPABILITY_UNAVAILABLE'); }
}
