// Firebase web app config for LSL Pulse (project lsl-pulse1).
// These values identify the project and are meant to be public. What protects
// the data is Firebase Authentication plus firestore.rules.
export const FIREBASE_ENABLED = true;

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBfof4zVfIuZreJZUDaw2AOzGTpggQwXcY",
  authDomain: "lsl-pulse1.firebaseapp.com",
  projectId: "lsl-pulse1",
  storageBucket: "lsl-pulse1.firebasestorage.app",
  messagingSenderId: "161853176873",
  appId: "1:161853176873:web:37b1ba58b2ff0aa1cc3038",
};

// Public key of the Web Push certificate (Firebase console > Project settings >
// Cloud Messaging). The matching private key stays inside Firebase.
export const FIREBASE_VAPID_KEY = "BDRrbAV-DKUoG9uhu-YZoZ34FH17oTs7jAzcd7W0VQKAEA4uExYk55TwdcgLaO59iDaC4MUzqLUshwZucpTxcKE";
