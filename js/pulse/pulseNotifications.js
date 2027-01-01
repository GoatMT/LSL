import { firebaseConfigured, firebaseService } from "./firebaseClient.js?v=202701011535";
import { FIREBASE_VAPID_KEY } from "./firebaseConfig.js?v=202701011535";

// Turns push notifications on or off for this browser.
//
//   1. setAlert() asks permission, gets a device token from Firebase and saves it
//      with this device's choices in pushTokens (write-only for browsers).
//   2. scripts/send-alerts.mjs (run by GitHub) sends to the tokens that asked for that kind of alert.
//   3. service-worker.js shows the message and opens the right page when tapped.
//
// iPhone and iPad only allow this after LSL is added to the Home Screen.

const TOKEN_KEY = "lsl-push-token";
const CHOICES_KEY = "lsl-push-choices";

// "news" and "funFacts" are also the field names in pushTokens.
export const ALERT_KINDS = {
  news: { label: "Posts and news", about: "Official posts, community posts and League News." },
  funFacts: { label: "Fun facts", about: "About one every 15 minutes, day and night. That is up to 96 a day." },
};

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled() {
  return navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
}

function read(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

// What this device gets now. People who turned alerts on before there was a
// choice only asked for posts and news.
export function alertChoices() {
  if (!read(TOKEN_KEY) || globalThis.Notification?.permission !== "granted") return { news: false, funFacts: false };
  try {
    const saved = JSON.parse(read(CHOICES_KEY) || "{}");
    return { news: saved.news !== false, funFacts: saved.funFacts === true };
  } catch {
    return { news: true, funFacts: false };
  }
}

export function notificationState() {
  if (isIOS() && !isInstalled()) return "needs-install";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Object.values(alertChoices()).some(Boolean) ? "on" : "off";
}

export const NOTIFICATION_TEXT = {
  on: "Choose what this device gets.",
  off: "Choose what this device gets. Everything is off now.",
  blocked: "Notifications are blocked. Allow them in your browser's site settings, then try again.",
  unsupported: "This browser does not support notifications.",
  "needs-install": "One step first on iPhone and iPad: tap Share, then Add to Home Screen. Open LSL from that new icon and turn alerts on there.",
};

// The service worker, or an error after 10 seconds so the button never hangs.
function serviceWorkerReady() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("The service worker did not start.")), 10_000);
    }),
  ]);
}

async function saveToken(choices) {
  const registration = await serviceWorkerReady();
  const { sdk, service } = await firebaseService("messaging");
  const token = await sdk.getToken(service, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error("Firebase did not return a device token.");

  const store = await firebaseService("firestore");
  await store.sdk.setDoc(store.sdk.doc(store.service, "pushTokens", token), {
    token,
    platform: isIOS() ? "ios" : /Android/i.test(navigator.userAgent || "") ? "android" : "desktop",
    news: choices.news,
    funFacts: choices.funFacts,
    updatedAt: store.sdk.serverTimestamp(),
  });
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(CHOICES_KEY, JSON.stringify(choices));
}

// Turns one kind of alert on or off. The other kind stays as it was.
export async function setAlert(kind, on) {
  if (!["on", "off"].includes(notificationState()) || !firebaseConfigured()) return;
  const choices = { ...alertChoices(), [kind]: on };
  if (on && (await Notification.requestPermission()) !== "granted") return;
  await saveToken(choices);
  if (Object.values(choices).some(Boolean)) return;

  const { sdk, service } = await firebaseService("messaging");
  await sdk.deleteToken(service);
  localStorage.removeItem(TOKEN_KEY);
}

// Browsers replace device tokens now and then. Saving the current one on each
// visit keeps alerts arriving for people who already turned them on.
export async function refreshNotifications() {
  if (notificationState() !== "on") return;
  try {
    await saveToken(alertChoices());
  } catch (error) {
    console.warn("Could not refresh notifications", error);
  }
}
