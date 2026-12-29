import { getApp, getApps, initializeApp } from "firebase/app";
import { browserPopupRedirectResolver, initializeAuth, inMemoryPersistence, type Auth } from "firebase/auth";
import { initializeFirestore, memoryLocalCache, type Firestore } from "firebase/firestore";

let services: { auth: Auth; db: Firestore } | undefined;

export function getFirebase() {
  if (services) return services;
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  const missing = Object.entries(config).filter(([, value]) => !value).map(([key]) => key);
  if (missing.length) throw new Error(`Firebase setup is incomplete: ${missing.join(", ")}. Configure .env.local and restart the app.`);
  const app = getApps().length ? getApp() : initializeApp(config);
  const auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  services = { auth, db };
  return services;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred. Please try again.";
}
