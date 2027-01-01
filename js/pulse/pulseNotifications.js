import { firebaseConfigured, firebaseService } from "./firebaseClient.js?v=202701010436";
import { FIREBASE_VAPID_KEY } from "./firebaseConfig.js?v=202701010436";

// Turns push notifications on or off for this browser.
//
//   1. enableNotifications() asks permission, gets a device token from Firebase
//      and saves it in the pushTokens collection (write-only for browsers).
//   2. Cloud Functions send to those tokens for league posts, community posts and
//      League News.
//   3. service-worker.js shows the message and opens the right page when tapped.
//
// iPhone and iPad only allow this after LSL is added to the Home Screen.

const TOKEN_KEY = "lsl-push-token";

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled() {
  return navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
}

function savedToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function notificationState() {
  if (isIOS() && !isInstalled()) return "needs-install";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && savedToken() ? "on" : "off";
}

export const NOTIFICATION_TEXT = {
  on: "Alerts are on for this device. You will hear about official posts, community posts and League News.",
  off: "Get an alert on this device for official posts, community posts and League News.",
  blocked: "Notifications are blocked. Allow them in your browser's site settings, then try again.",
  unsupported: "This browser does not support notifications.",
  "needs-install": "One step first on iPhone and iPad: tap Share, then Add to Home Screen. Open LSL from that new icon and turn alerts on there.",
};

async function pushTokens() {
  const { sdk, service } = await firebaseService("firestore");
  return { sdk, ref: (token) => sdk.doc(service, "pushTokens", token) };
}

// The service worker, or an error after 10 seconds so the button never hangs.
function serviceWorkerReady() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("The service worker did not start.")), 10_000);
    }),
  ]);
}

async function saveToken() {
  const registration = await serviceWorkerReady();
  const { sdk, service } = await firebaseService("messaging");
  const token = await sdk.getToken(service, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error("Firebase did not return a device token.");

  const store = await pushTokens();
  await store.sdk.setDoc(store.ref(token), {
    token,
    platform: isIOS() ? "ios" : /Android/i.test(navigator.userAgent || "") ? "android" : "desktop",
    updatedAt: store.sdk.serverTimestamp(),
  });
  localStorage.setItem(TOKEN_KEY, token);
}

export async function enableNotifications() {
  const state = notificationState();
  if (["needs-install", "unsupported", "blocked"].includes(state)) return state;
  if (!firebaseConfigured()) return "unsupported";
  if ((await Notification.requestPermission()) !== "granted") return notificationState();
  await saveToken();
  return "on";
}

// Browsers replace device tokens now and then. Saving the current one on each
// visit keeps alerts arriving for people who already turned them on.
export async function refreshNotifications() {
  if (notificationState() !== "on") return;
  try {
    await saveToken();
  } catch (error) {
    console.warn("Could not refresh notifications", error);
  }
}

export async function disableNotifications() {
  const { sdk, service } = await firebaseService("messaging");
  await sdk.deleteToken(service);
  localStorage.removeItem(TOKEN_KEY);
  return notificationState();
}
