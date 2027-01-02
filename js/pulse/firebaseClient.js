import { FIREBASE_CONFIG, FIREBASE_ENABLED } from "./firebaseConfig.js?v=202701020241";

// The one place that loads the Firebase SDK. Everything is imported on demand so
// a blocked or slow CDN can never stop a page from rendering.
const SDK_VERSION = "12.17.1";
const sdkUrl = (name) => `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-${name}.js`;

// Visitors' Pulse sign-in and the league admin sign-in use separate Firebase
// apps, so signing in or out of one never touches the other.
export const ADMIN_APP_NAME = "lsl-admin";

export function firebaseConfigured() {
  return Boolean(FIREBASE_ENABLED && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
}

export async function firebaseApp(appName = "") {
  const sdk = await import(sdkUrl("app"));
  const existing = sdk.getApps().find((app) => app.name === (appName || "[DEFAULT]"));
  if (existing) return existing;
  return appName ? sdk.initializeApp(FIREBASE_CONFIG, appName) : sdk.initializeApp(FIREBASE_CONFIG);
}

export async function firebaseService(name, appName = "") {
  const [app, sdk] = await Promise.all([firebaseApp(appName), import(sdkUrl(name))]);
  const open = { auth: "getAuth", firestore: "getFirestore", functions: "getFunctions", messaging: "getMessaging" }[name];
  return { sdk, service: sdk[open](app) };
}
