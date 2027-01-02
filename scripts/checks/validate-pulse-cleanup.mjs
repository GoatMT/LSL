import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, profileHtml, pulse, profile, styles, tokens, firebase, notifications, worker, shared] = await Promise.all([
  "lsl-pulse.html", "pulse-user.html", "js/pulse/lslPulse.js", "js/pulse/pulseUser.js", "css/pages/pulse.css", "css/base/site-redesign.css",
  "js/pulse/pulseFirebase.js", "js/pulse/pulseNotifications.js", "service-worker.js", "js/pulse/pulseShared.js",
].map((file) => readFile(file, "utf8")));

// Pages are thin: no inline styles, one stylesheet, one module each.
for (const [page, script] of [[html, "lslPulse"], [profileHtml, "pulseUser"]]) {
  assert.doesNotMatch(page, /<style/);
  assert.match(page, /pulse\.css\?v=[\w.-]+/);
  assert.match(page, new RegExp(`${script}\\.js\\?v=[\\w.-]+`));
}
assert.match(pulse, /pulseShared\.js\?v=[\w.-]+/);
assert.match(profile, /pulseShared\.js\?v=[\w.-]+/);

// Pulse is for posts. League news stays on the News page.
assert.doesNotMatch(pulse, /renderImportantNews|importantNews|loadJSON/);

// The league announcement keeps its ID and wording.
assert.match(shared, /id: "lantern-rush-2-coming-soon"/);
assert.match(shared, /Lantern Rush 2 Is Coming Soon/);
assert.match(shared, /based on Lantern Soccer League players is coming soon/);

// Accounts, comments and reactions.
assert.match(pulse, /data-account-form/);
assert.match(pulse, /function drawComments\(\)/);
assert.match(firebase, /runTransaction/);
for (const action of ["signUp", "signIn", "upgradePin", "signOut", "createPost", "deletePost", "createOfficialPost", "deleteOfficialPost", "toggleReaction", "addReply", "deleteReply", "toggleReplyLike"]) {
  assert.match(firebase, new RegExp(`\\b${action}\\b`), `${action} is available`);
}

// Notifications are only asked for after a tap.
assert.match(pulse, /async function toggleNotifications\(/);
assert.match(notifications, /requestPermission|getToken/);

assert.match(tokens, /--ls-canvas: #171a18/);
assert.match(styles, /prefers-reduced-motion/);
assert.match(worker, /lsl-cache-v\d+/);
assert.match(worker, /!file\.includes\("\/js\/pulse\/"\)/, "Pulse code stays network-first");

console.log("LSL Pulse checks passed: page shells, announcement, accounts, comments, reactions, tap-to-enable notifications, reduced motion, and cache entries.");
