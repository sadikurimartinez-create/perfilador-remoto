import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";
import { getAnalytics, type Analytics } from "firebase/analytics";
import { getAuth, type Auth } from "firebase/auth";
import {publicFirebaseLaboratoryEnvironment, resolveFirebaseLaboratoryConfiguration} from './firebaseLaboratoryConfiguration';

let laboratoryBinding: string | undefined;
function laboratoryConfiguration() {
  const lab = resolveFirebaseLaboratoryConfiguration(publicFirebaseLaboratoryEnvironment(), false);
  if (lab && typeof window !== 'undefined' && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    throw new Error('FIREBASE_LAB_BROWSER_NOT_LOCAL');
  }
  return lab;
}
function forbidLaboratoryService() {
  if (laboratoryConfiguration()) throw new Error('FIREBASE_LAB_FIRESTORE_ONLY');
}

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: "perfilador-remoto.firebaseapp.com",
  databaseURL: "https://perfilador-remoto-default-rtdb.firebaseio.com",
  projectId: "perfilador-remoto",
  storageBucket: "perfilador-remoto.firebasestorage.app",
  messagingSenderId: "1062636354921",
  appId: "1:1062636354921:web:89ebc4ad940d93015e91f8",
  measurementId: "G-WLKXSYNJJ9"
};

let appInstance: FirebaseApp | undefined;
let dbInstance: Firestore | undefined;
let storageInstance: FirebaseStorage | undefined;
let authInstance: Auth | undefined;
let analyticsInstance: Analytics | null = null;

function initFirebase(): FirebaseApp {
  const lab = laboratoryConfiguration();
  if (lab) {
    const binding = `${lab.projectId}/${lab.host}:${lab.port}`;
    if (appInstance && laboratoryBinding !== binding) throw new Error('FIREBASE_LAB_MODE_CHANGED');
    if (!appInstance) {
      if (getApps().length) throw new Error('FIREBASE_LAB_APP_CONFLICT');
      appInstance = initializeApp({projectId: lab.projectId, apiKey: 'synthetic-emulator-only',
        appId: 'synthetic-emulator-only'}, 'isolated-firestore-laboratory');
      laboratoryBinding = binding;
    }
    return appInstance;
  }
  if (laboratoryBinding) throw new Error('FIREBASE_LAB_MODE_CHANGED');
  if (!appInstance) {
    if (!getApps().length) {
      appInstance = initializeApp(firebaseConfig);
    } else {
      appInstance = getApp();
    }
  }
  return appInstance;
}

export function getFirebaseApp(): FirebaseApp {
  return initFirebase();
}

export function getDb(): Firestore {
  const app = initFirebase();
  if (!dbInstance) {
    const db = getFirestore(app);
    const lab = laboratoryConfiguration();
    if (lab) connectFirestoreEmulator(db, lab.host, lab.port);
    dbInstance = db;
  }
  return dbInstance;
}

export function getStorageInstance(): FirebaseStorage {
  forbidLaboratoryService();
  if (!storageInstance) {
    const app = initFirebase();
    storageInstance = getStorage(app);
  }
  return storageInstance;
}

export function getAuthInstance(): Auth {
  forbidLaboratoryService();
  if (!authInstance) {
    const app = initFirebase();
    authInstance = getAuth(app);
  }
  return authInstance;
}

export function getAnalyticsInstance(): Analytics | null {
  forbidLaboratoryService();
  if (
    typeof window !== "undefined" &&
    process.env.NODE_ENV === "production" &&
    firebaseConfig.measurementId
  ) {
    if (!analyticsInstance) {
      try {
        const app = initFirebase();
        analyticsInstance = getAnalytics(app);
      } catch (err) {
        console.warn("Analytics no disponible:", err);
      }
    }
    return analyticsInstance;
  }
  return null;
}
