export type LaboratoryConfiguration = { projectId: string; host: '127.0.0.1'; port: number };
type Environment = Record<string, string | undefined>;
const reject = (): never => { throw new Error('FIREBASE_LAB_CONFIGURATION_REJECTED'); };

/** Public fields are bundled by Next.js; server fields must match that exact configuration. */
export function resolveFirebaseLaboratoryConfiguration(env: Environment, server: boolean): LaboratoryConfiguration | null {
  const flag = env.NEXT_PUBLIC_FIREBASE_LAB_ONLY;
  if (flag !== undefined && flag !== 'true' && flag !== 'false') reject();
  if (server && env.FIREBASE_LAB_ONLY !== undefined && env.FIREBASE_LAB_ONLY !== 'true' && env.FIREBASE_LAB_ONLY !== 'false') reject();
  if (flag !== 'true') {
    if (server && env.FIREBASE_LAB_ONLY === 'true') reject();
    return null;
  }
  if (env.NODE_ENV === 'production' || server && env.FIREBASE_LAB_ONLY !== 'true') reject();
  const projectId = env.NEXT_PUBLIC_FIREBASE_LAB_PROJECT_ID;
  const host = env.NEXT_PUBLIC_FIREBASE_LAB_HOST;
  const portText = env.NEXT_PUBLIC_FIREBASE_LAB_PORT;
  if (!projectId || !/^demo-[a-z0-9][a-z0-9-]{0,24}$/.test(projectId) || host !== '127.0.0.1'
      || !portText || !/^[1-9][0-9]{0,4}$/.test(portText) || Number(portText) > 65535) reject();
  if (server) {
    if (env.FIREBASE_LAB_PROJECT_ID !== projectId || env.FIRESTORE_EMULATOR_HOST !== `${host}:${portText}`) reject();
    // No service account, ADC file, institutional credential alias or storage configuration.
    for (const key of ['FIREBASE_ADMIN_PROJECT_ID', 'FIREBASE_ADMIN_CLIENT_EMAIL', 'FIREBASE_ADMIN_PRIVATE_KEY',
      'GOOGLE_APPLICATION_CREDENTIALS', 'GCP_PROJECT_ID', 'GCP_CLIENT_EMAIL', 'GCP_PRIVATE_KEY',
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET']) if (env[key] !== undefined) reject();
  }
  return {projectId: projectId!, host: '127.0.0.1', port: Number(portText)};
}

export function publicFirebaseLaboratoryEnvironment(): Environment {
  // Static accesses are required for browser-side Next.js substitution.
  return {NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_FIREBASE_LAB_ONLY: process.env.NEXT_PUBLIC_FIREBASE_LAB_ONLY,
    NEXT_PUBLIC_FIREBASE_LAB_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_LAB_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_LAB_HOST: process.env.NEXT_PUBLIC_FIREBASE_LAB_HOST,
    NEXT_PUBLIC_FIREBASE_LAB_PORT: process.env.NEXT_PUBLIC_FIREBASE_LAB_PORT};
}
