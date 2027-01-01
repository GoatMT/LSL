import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const server = require("../../functions/pulseAccounts.js");
const { newArticles } = require("../../functions/leagueNews.js");
const client = await import("../../js/pulse/pulseAccounts.js");

for (const name of ["Mudassir", "abdul ghiyas", "o'neil.7", "é-name"]) {
  const key = client.usernameKey(name);
  assert.equal(server.usernameKey(name), key);
  assert.equal(server.loginEmail(key), await client.loginEmail(key), `${name}: browser and server use the same login address`);
}
assert.equal(client.signUpProblem("Abdul Ghiyas", "longenough"), "");
for (const bad of [["ab", "longenough"], ["../x", "longenough"], ["good name", "short"]]) assert.notEqual(client.signUpProblem(...bad), "");
for (const bad of ["", "a/b", "..", "__x__"]) assert.equal(server.isUsableKey(bad), false);

// PIN guesses pause every 5 and stop at 20.
let attempts = {};
let now = 1_000;
for (let guess = 1; guess <= 20; guess += 1) {
  assert.equal(server.claimStatus(attempts, now), "open", `guess ${guess} is allowed`);
  attempts = server.afterFailedClaim(attempts, now);
  if (guess % 5 === 0 && guess < 20) assert.equal(server.claimStatus(attempts, now), "wait");
  now = Math.max(now + 1, attempts.waitUntilMs);
}
assert.equal(server.claimStatus(attempts, now + 1e12), "locked");
const { createHash } = await import("node:crypto");
const hash = createHash("sha256").update("sam:1234").digest("hex");
assert.equal(server.pinMatches("sam", "1234", hash), true);
assert.equal(server.pinMatches("sam", "1235", hash), false);
assert.equal(server.pinMatches("sam", "1234", undefined), false);
assert.match(server.temporaryPassword(), /^[a-z2-9]{12}$/);

assert.equal(server.mergedFields({ accountId: "z", likesBy: ["z"] }, "a", "b", "B"), null);
assert.deepEqual(server.mergedFields({ accountId: "a", likesBy: ["a", "b"], replies: [{ accountId: "a", author: "A", likesBy: ["a"] }] }, "a", "b", "B"), {
  accountId: "b", author: "B", likesBy: ["b"], replies: [{ accountId: "b", author: "B", likesBy: ["b"] }],
});

const day = Date.parse("June 10, 2027 12:00:00");
const found = newArticles({ articles: [{ id: "old", date: "June 1, 2027" }, { id: "new", date: "June 9, 2027", headline: "N" }, { id: "bad/id", date: "June 9, 2027" }, { id: "undated" }] }, day);
assert.deepEqual(found.map((item) => item.id), ["new"]);

const [rules, functions, worker, store, admin] = await Promise.all(
  ["firestore.rules", "functions/index.js", "service-worker.js", "js/pulse/pulseFirebase.js", "js/pages/admin.js"].map((file) => readFile(file, "utf8")),
);
const writesOpenToAll = [...rules.matchAll(/allow [^:;]*(?:write|create|update|delete)[^:;]*: if true/g)];
assert.equal(writesOpenToAll.length, 0, "no write rule is open to everyone");
assert.match(rules, /match \/accounts\/\{accountId\} \{\s*allow read, write: if false;/, "old PIN hashes are not readable");
assert.match(rules, /match \/pulseAdmins\/\{uid\}[\s\S]*?allow list, write: if false;/);
assert.match(rules, /match \/pulseReporters\/\{uid\}[\s\S]*?allow list, write: if false;/, "nobody can make themselves a reporter");
assert.match(rules, /match \/officialPosts\/\{postId\} \{\s*allow read: if true;\s*allow create: if isReporter\(\)/, "only reporters publish official posts");
assert.match(rules, /return signedIn\(\) && \(listedName\(\) != '' \|\| isOwner\(\)\);/, "besides the list, only GoatMT can publish official posts");
assert.match(rules, /return listedName\(\) != '' \? listedName\(\) : 'GoatMT';/);
assert.deepEqual(client.OWNER, { id: "goatmt", name: "GoatMT" }, "the page and the rules agree on the owner");
assert.match(rules, /function isOwner\(\) \{\s*return signedIn\(\) && get\(pulsePath\('profiles', 'goatmt'\)\)\.data\.uid == request\.auth\.uid;/, "the owner is the login behind GoatMT");
assert.match(rules, /match \/alertRequests\/\{requestId\} \{\s*allow read: if isOwner\(\);\s*allow create: if isOwner\(\)[\s\S]*?allow update, delete: if false;/, "only GoatMT can ask for an emergency alert");
assert.match(rules, /hasOnly\(\['avatarDataUrl'\]\)/, "nobody can move a profile to another login");
assert.match(functions, /onOfficialPostCreated[\s\S]*?if \(!post\?\.alert\) return;/);
assert.match(rules, /match \/pushTokens\/\{token\} \{\s*allow read, delete: if false;/, "device tokens stay private");
assert.equal((rules.match(/\{/g) || []).length, (rules.match(/\}/g) || []).length, "rules braces balance");
assert.doesNotMatch(`${store}\n${admin}`, /pinHash|ADMIN_PASSPHRASE/);
assert.match(functions, /permission-denied", "A league admin account is required/);
assert.doesNotMatch(functions, /fcmOptions/, "a relative fcmOptions link makes Firebase reject the whole message");
assert.match(worker, /self\.registration\.scope/);
assert.doesNotMatch(worker, /"\/lsl-pulse\.html"\s*;|icon: "\/Logos/, "notification links stay inside the site folder");

console.log("Pulse security checks passed: matching login addresses, limited PIN guesses, closed PIN hashes, no open writes, server-side admin, and notification links.");
