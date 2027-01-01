const { createHash, randomInt, timingSafeEqual } = require("node:crypto");

// Same username rules and login address as js/pulse/pulseAccounts.js.
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,23}$/;
const LOGIN_DOMAIN = "lsl-pulse1.firebaseapp.com";
const MIN_PASSWORD_LENGTH = 8;

const TRIES_BEFORE_WAIT = 5;
const TRIES_BEFORE_LOCK = 20;
const WAIT_MS = 15 * 60 * 1000;

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function usernameKey(username = "") {
  return String(username).trim().toLowerCase().replace(/\s+/g, "-");
}

// A key is used as a Firestore document id, so it must be non-empty and have no slash.
function isUsableKey(key) {
  return typeof key === "string" && key.length > 0 && key.length <= 60 && !key.includes("/") && !/^\.{1,2}$/.test(key) && !/^__.*__$/.test(key);
}

function loginEmail(key) {
  return USERNAME_PATTERN.test(key) ? `${key}@${LOGIN_DOMAIN}` : `x-${sha256(key).slice(0, 40)}@${LOGIN_DOMAIN}`;
}

function pinMatches(key, pin, pinHash) {
  const expected = Buffer.from(String(pinHash || ""));
  const actual = Buffer.from(sha256(`${key}:${pin}`));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// PINs only have 10,000 combinations, so wrong guesses are limited: a pause
// after every 5, and a full stop at 20 until a league admin resets the account.
function claimStatus(attempts = {}, now = Date.now()) {
  const failed = Number(attempts.failed) || 0;
  if (failed >= TRIES_BEFORE_LOCK) return "locked";
  return Number(attempts.waitUntilMs) > now ? "wait" : "open";
}

function afterFailedClaim(attempts = {}, now = Date.now()) {
  const failed = (Number(attempts.failed) || 0) + 1;
  return { failed, waitUntilMs: failed % TRIES_BEFORE_WAIT === 0 ? now + WAIT_MS : 0 };
}

function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join("");
}

// Returns the changed fields when one account's activity moves to another, or null.
function mergedFields(data = {}, from, into, intoName) {
  const updates = {};
  const swap = (ids) => [...new Set(ids.map((id) => (id === from ? into : id)))];
  if (data.accountId === from) Object.assign(updates, { accountId: into, author: intoName });
  for (const field of ["likesBy", "dislikesBy", "repostsBy"]) {
    if (Array.isArray(data[field]) && data[field].includes(from)) updates[field] = swap(data[field]);
  }
  if (Array.isArray(data.replies)) {
    const replies = data.replies.map((reply) => ({
      ...reply,
      ...(reply.accountId === from ? { accountId: into, author: intoName } : {}),
      ...(Array.isArray(reply.likesBy) && reply.likesBy.includes(from) ? { likesBy: swap(reply.likesBy) } : {}),
    }));
    if (JSON.stringify(replies) !== JSON.stringify(data.replies)) updates.replies = replies;
  }
  return Object.keys(updates).length ? updates : null;
}

module.exports = {
  MIN_PASSWORD_LENGTH, afterFailedClaim, claimStatus, isUsableKey, loginEmail, mergedFields, pinMatches, temporaryPassword, usernameKey,
};
