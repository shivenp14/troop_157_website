import { initializeApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore/lite";

export const demoProjectId = "demo-troop157";
const env = import.meta.env;
const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
export const emulator = (env.DEV || env.MODE === "emulator") && env.VITE_FIREBASE_EMULATORS === "true" && loopback;
export const secureAdminOrigin = window.location.protocol === "https:" || emulator || (env.DEV && loopback);
const config = emulator ? {
  apiKey: "fake-api-key",
  authDomain: `${demoProjectId}.firebaseapp.com`,
  projectId: demoProjectId,
  appId: "1:000000000000:web:0000000000000000",
} : {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const configured = Object.values(config).every((value) => typeof value === "string" && value.trim());

export function connectFirebase(name) {
  const app = initializeApp(config, name);
  const db = getFirestore(app);
  if (emulator) connectFirestoreEmulator(db, "127.0.0.1", 8080);
  return { app, db };
}

// Reads time out independently so a stalled network cannot leave a screen loading indefinitely.
export async function readWithTimeout(operation) {
  let timer;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("The request timed out.")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
