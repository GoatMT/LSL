// Username rules shared by the sign-up form and the data layer.
// firestore.rules repeats the same pattern, so change both together.
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,23}$/;
export const MIN_PASSWORD_LENGTH = 8;

// The league owner's Pulse account. firestore.rules checks the login behind it
// (isOwner), so this only decides what the page shows.
export const OWNER = { id: "goatmt", name: "GoatMT" };

const LOGIN_DOMAIN = "lsl-pulse1.firebaseapp.com";

export function usernameKey(username = "") {
  return String(username).trim().toLowerCase().replace(/\s+/g, "-");
}

// Firebase Authentication signs people in by email. Pulse only asks for a
// username, so each username maps to an internal address that is never emailed.
// Older usernames with other characters use a hash. functions/pulseAccounts.js
// builds the same address on the server.
export async function loginEmail(key) {
  if (USERNAME_PATTERN.test(key)) return `${key}@${LOGIN_DOMAIN}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `x-${hex.slice(0, 40)}@${LOGIN_DOMAIN}`;
}

export function signUpProblem(username, password) {
  const name = String(username).trim();
  if (!USERNAME_PATTERN.test(usernameKey(name)) || name.length > 24) {
    return "Usernames need 3 to 24 letters, numbers, spaces, dashes or underscores.";
  }
  return passwordProblem(password);
}

export function passwordProblem(password) {
  if (String(password).length < MIN_PASSWORD_LENGTH) return `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`;
  return "";
}

const ACCOUNT_ERRORS = {
  "auth/invalid-credential": "That username and password do not match. If you still use a 4-digit PIN, choose \"I have a PIN\".",
  "auth/wrong-password": "That username and password do not match.",
  "auth/user-not-found": "That username and password do not match.",
  "auth/email-already-in-use": "That username is taken. Log in instead, or pick another one.",
  "auth/weak-password": `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`,
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/network-request-failed": "Could not reach LSL Pulse. Check your connection and try again.",
  "auth/operation-not-allowed": "Pulse accounts are not switched on yet. Please check back soon.",
  "auth/configuration-not-found": "Pulse accounts are not switched on yet. Please check back soon.",
  "auth/user-disabled": "This account has been turned off by the league.",
  "functions/not-found": "PIN upgrades are not switched on yet. Please check back soon.",
  "functions/internal": "PIN upgrades are not available right now. Please try again later.",
  "functions/unavailable": "Could not reach LSL Pulse. Check your connection and try again.",
  "permission-denied": "Pulse did not allow that. Check that this device's clock is right, then log in again and retry.",
};

export function accountErrorMessage(error, fallback = "That did not work. Please try again.") {
  if (ACCOUNT_ERRORS[error?.code]) return ACCOUNT_ERRORS[error.code];
  // Messages written for visitors by our own code and Cloud Functions.
  if (error?.code?.startsWith?.("functions/") || error?.forVisitor) return error.message;
  return fallback;
}

export function visitorError(message) {
  return Object.assign(new Error(message), { forVisitor: true });
}
