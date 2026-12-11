import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { resolveFirebaseLaboratoryConfiguration } from './firebaseLaboratoryConfiguration';

let laboratoryDb: ReturnType<typeof getFirestore> | undefined;
let laboratoryBinding: string | undefined;
function laboratoryConfiguration() { return resolveFirebaseLaboratoryConfiguration(process.env, true); }
function forbidLaboratoryService() {
  if (laboratoryConfiguration() || laboratoryBinding) throw new Error('FIREBASE_LAB_FIRESTORE_ONLY');
}

const APP_NAME = "institutional-admin";
const EXPECTED_PROJECT_ID = "perfilador-remoto";
const EXPECTED_EMAIL_SUFFIX = `@${EXPECTED_PROJECT_ID}.iam.gserviceaccount.com`;

function matchesCredentialProject(email: string) {
  return email.endsWith(EXPECTED_EMAIL_SUFFIX)
    && email.length > EXPECTED_EMAIL_SUFFIX.length && !/\s|.*@.*@/.test(email);
}

function adminApp() {
  if (typeof window !== "undefined") throw new Error("FIREBASE_ADMIN_SERVER_ONLY");
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim();
  const explicitConfigured = [projectId, clientEmail, process.env.FIREBASE_ADMIN_PRIVATE_KEY]
    .some(value => value !== undefined);
  // Dedicated credentials are required in every environment; never infer a signer from ADC/GCP.
  if (!explicitConfigured) throw new Error("FIREBASE_ADMIN_EXPLICIT_CREDENTIALS_REQUIRED");
  if (!projectId?.trim() || !clientEmail?.trim() || !privateKey) {
    throw new Error("FIREBASE_ADMIN_EXPLICIT_CREDENTIALS_INCOMPLETE");
  }
  if (projectId !== EXPECTED_PROJECT_ID) throw new Error("FIREBASE_ADMIN_PROJECT_MISMATCH");
  if (!matchesCredentialProject(clientEmail)) throw new Error("FIREBASE_ADMIN_CREDENTIAL_PROJECT_MISMATCH");
  const existing = getApps().find(app => app.name === APP_NAME);
  if (existing) {
    const retainedCredential = existing.options.credential as { clientEmail?: unknown } | undefined;
    if (existing.options.projectId !== EXPECTED_PROJECT_ID) throw new Error("FIREBASE_ADMIN_PROJECT_MISMATCH");
    if (typeof retainedCredential?.clientEmail !== "string" || !matchesCredentialProject(retainedCredential.clientEmail)) {
      throw new Error("FIREBASE_ADMIN_CREDENTIAL_PROJECT_MISMATCH");
    }
    return existing;
  }
  try {
    // Only normalize the key in memory; never log or persist credential material.
    const credential = cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, "\n") });
    return initializeApp({
      credential,
      projectId,
    }, APP_NAME);
  } catch {
    throw new Error("FIREBASE_ADMIN_INITIALIZATION_FAILED");
  }
}

export function getInstitutionalAdminAuth() { forbidLaboratoryService(); return getAuth(adminApp()); }
export function getInstitutionalAdminDb() {
  const lab = laboratoryConfiguration();
  if (!lab) {
    if (laboratoryDb) throw new Error('FIREBASE_LAB_MODE_CHANGED');
    return getFirestore(adminApp());
  }
  if (typeof window !== 'undefined') throw new Error('FIREBASE_ADMIN_SERVER_ONLY');
  const binding = `${lab.projectId}/${lab.host}:${lab.port}`;
  if (laboratoryBinding && laboratoryBinding !== binding) throw new Error('FIREBASE_LAB_MODE_CHANGED');
  if (!laboratoryDb) {
    // Never reuse a pre-existing app or infer ADC. Auth/Storage are unavailable in this mode.
    const name = 'isolated-firestore-laboratory';
    if (getApps().some(app => app.name === name || app.name === APP_NAME)) throw new Error('FIREBASE_LAB_APP_CONFLICT');
    const app = initializeApp({projectId: lab.projectId, credential: {
      getAccessToken: async () => ({access_token: 'owner', expires_in: 3600}),
    }}, name);
    const db = getFirestore(app);
    db.settings({host: `${lab.host}:${lab.port}`, ssl: false});
    laboratoryBinding = binding;
    laboratoryDb = db;
  }
  return laboratoryDb;
}
export function getInstitutionalAdminBucket() {
  forbidLaboratoryService();
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "perfilador-remoto.firebasestorage.app";
  if (!["perfilador-remoto.firebasestorage.app", "perfilador-remoto.appspot.com"].includes(bucket)) throw new Error("FIREBASE_ADMIN_BUCKET_MISMATCH");
  return getStorage(adminApp()).bucket(bucket);
}
