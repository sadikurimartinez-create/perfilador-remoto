import 'server-only';
import { GoogleAuth } from 'google-auth-library';

export function createGoogleWebRuntime() {
  const project = process.env.GCP_PROJECT_ID?.trim();
  const model = (process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite').replace(/^models\//, '');
  if (!project || !/^[a-z0-9-]+$/.test(project) || !/^[a-zA-Z0-9_.-]+$/.test(model))
    throw new Error('GOOGLE_WEB_NOT_CONFIGURED');
  const email = process.env.GCP_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GCP_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!!email !== !!privateKey) throw new Error('GOOGLE_WEB_CREDENTIAL_PAIR_INCOMPLETE');
  if (email && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.gserviceaccount\.com$/.test(email))
    throw new Error('GOOGLE_WEB_SERVICE_ACCOUNT_INVALID');
  const auth = new GoogleAuth({ projectId: project, scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    ...(email && privateKey ? { credentials: { client_email: email, private_key: privateKey } } : {}) });
  return { auth, project, model, configuredEmail: email ?? null,
    authenticationMode: email && privateKey ? 'EXPLICIT_SERVICE_ACCOUNT' : 'APPLICATION_DEFAULT_CREDENTIALS' };
}

export async function inspectGoogleWebRuntime() {
  const runtime = createGoogleWebRuntime();
  const credentials = await runtime.auth.getCredentials();
  const email = credentials.client_email;
  const effectiveEmail = typeof email === 'string' && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.gserviceaccount\.com$/.test(email)
    ? email : null;
  return { projectId: runtime.project, model: runtime.model, authenticationMode: runtime.authenticationMode,
    configuredClientEmail: runtime.configuredEmail, effectiveClientEmail: effectiveEmail,
    status: effectiveEmail ? 'IDENTITY_RESOLVED_ACCESS_NOT_TESTED' : 'IDENTITY_NOT_RESOLVED',
    vertexAccessTested: false, credentialsExported: false };
}
