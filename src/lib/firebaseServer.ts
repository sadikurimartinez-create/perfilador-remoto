import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
  authDomain: "perfilador-remoto.firebaseapp.com",
  databaseURL: "https://perfilador-remoto-default-rtdb.firebaseio.com",
  projectId: "perfilador-remoto",
  storageBucket: "perfilador-remoto.firebasestorage.app",
  messagingSenderId: "1062636354921",
  appId: "1:1062636354921:web:89ebc4ad940d93015e91f8",
  measurementId: "G-WLKXSYNJJ9"
};

/**
 * Devuelve de manera segura la instancia de Firestore del lado del servidor (Node.js/Serverless),
 * evitando las restricciones y verificaciones de ventana ('typeof window') exclusivas del cliente.
 */
export function getFirebaseServerDb() {
  if (!firebaseConfig.apiKey) throw new Error("FIREBASE_API_KEY_NOT_CONFIGURED");
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  return getFirestore(app);
}
