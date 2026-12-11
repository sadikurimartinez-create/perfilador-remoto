import { Pool } from "pg";

let poolInstance: Pool | null = null;

/** Parse without passing URL TLS options to pg, which could override certificate validation. */
export function runtimeDatabaseConfiguration(raw: string, environment = process.env.NODE_ENV) {
  try {
    if (!raw || raw.trim() !== raw || /[\s\x00-\x1f\x7f]/.test(raw)) throw Error();
    const url = new URL(raw);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const modes = url.searchParams.getAll('sslmode');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username
      || !url.password || !url.pathname.slice(1) || url.hash
      || [...url.searchParams.keys()].some(key => key !== 'sslmode') || modes.length > 1) throw Error();
    const mode = modes[0];
    const localDevelopment = local && environment !== 'production';
    if (environment === 'production' && local) throw Error();
    if (!(mode === 'verify-full' || mode === 'require' || localDevelopment && (mode === undefined || mode === 'disable'))) throw Error();
    return {
      user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
      host: url.hostname.replace(/^\[|\]$/g, ''), port: Number(url.port || '5432'),
      database: decodeURIComponent(url.pathname.slice(1)),
      ssl: mode === 'verify-full' || mode === 'require' ? {rejectUnauthorized: true as const} : false as const,
      max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 3000,
    };
  } catch { throw new Error('DATABASE_CONFIGURATION_REJECTED'); }
}

/** Lazy pool: importing routes never connects or requires credentials during build. */
export function getPool(): Pool {
  const configuration = runtimeDatabaseConfiguration(process.env.DATABASE_URL || '');
  if (!poolInstance) poolInstance = new Pool(configuration);
  return poolInstance;
}

// Dedicated institutional reader. Missing configuration never inherits runtime credentials.
let institutionalAccessPool: Pool | null = null;
let institutionalAccessConfiguration: string | null = null;

export function getInstitutionalAccessPool(): Pool {
  const raw = process.env.INSTITUTIONAL_READ_DATABASE_URL;
  if (!raw) throw new Error("INSTITUTIONAL_READ_CONFIGURATION_REQUIRED");
  try {
    const url = new URL(raw);
    const runtime = new URL(process.env.DATABASE_URL || "");
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (raw.trim() !== raw || !["postgresql:", "postgres:"].includes(url.protocol)
      || decodeURIComponent(url.username) !== "ceipol_app" || !url.password
      || !url.pathname.slice(1) || url.hash
      || url.hostname !== runtime.hostname || (url.port || "5432") !== (runtime.port || "5432")
      || url.pathname !== runtime.pathname
      || [...url.searchParams.keys()].some(key => key !== "sslmode")
      || url.searchParams.getAll("sslmode").length !== 1
      || !(url.searchParams.get("sslmode") === "verify-full" || local && url.searchParams.get("sslmode") === "disable")
      || institutionalAccessConfiguration !== null && institutionalAccessConfiguration !== raw) throw new Error();
    if (!institutionalAccessPool) {
      institutionalAccessPool = new Pool({ connectionString: raw, max: 5,
        idleTimeoutMillis: 30000, connectionTimeoutMillis: 3000,
        options: "-c default_transaction_read_only=on -c statement_timeout=10000" });
      institutionalAccessConfiguration = raw;
    }
    return institutionalAccessPool;
  } catch { throw new Error("INSTITUTIONAL_READ_CONFIGURATION_REJECTED"); }
}
