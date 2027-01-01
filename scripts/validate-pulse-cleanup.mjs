import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, profileHtml, pulse, profile, styles, firebase, worker, shared] = await Promise.all([
  readFile("lsl-pulse.html", "utf8"),
  readFile("pulse-user.html", "utf8"),
  readFile("js/lslPulse.js", "utf8"),
  readFile("js/pulseUser.js", "utf8"),
  readFile("css/site-redesign.css", "utf8"),
  readFile("js/pulseFirebase.js", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/pulseShared.js", "utf8"),
]);

assert.doesNotMatch(pulse, /pulseNotifications|renderNotificationButton|initNotificationButton/);
assert.doesNotMatch(pulse, /renderImportantNews|importantNews|loadJSON/);
assert.doesNotMatch(html, /pulse-important-news|pulse-important-grid|pulse-notify-row|Important News|Enable Notifications|Notifications are on for this device|Log In To Interact/);
assert.match(pulse, /data-pulse-account-toggle/);
assert.match(pulse, /data-pulse-account-form/);
assert.match(pulse, /aria-controls="pulse-account-content"/);
assert.match(pulse, /accountPanelOpen \? "" : " hidden"/);
assert.match(pulse, /account\?\.username\s*\|\|\s*""/);
assert.match(pulse, /function rankedReplies\(post\)/);
assert.match(pulse, /data-pulse-comments-open/);
assert.match(pulse, /data-pulse-like-reply/);
assert.match(pulse, /renderCommentsDrawer/);
assert.match(shared, /id: "lantern-rush-2-coming-soon"/);
assert.match(shared, /Lantern Rush 2 Is Coming Soon/);
assert.match(shared, /based on Lantern Soccer League players is coming soon/);
assert.match(pulse, /function closeCommentsDrawer\(\)/);
assert.match(html, /pulse-comments-sheet/);
assert.match(html, /pulse-comments-backdrop/);
assert.match(firebase, /firestore\.runTransaction/);
assert.match(firebase, /toggleOfficialReplyLike/);
assert.match(firebase, /toggleUserReplyLike/);
assert.match(styles, /--ls-canvas: #171a18/);
assert.match(styles, /--ls-surface: #222623/);
assert.match(styles, /--ls-primary: #14532d/);
assert.match(styles, /--ls-gold: #d5b56f/);
assert.match(styles, /animation-duration: 1\.35s/);
assert.match(styles, /object-fit: contain/);
assert.match(worker, /lsl-cache-v186/);
assert.match(html, /lslPulse\.js\?v=20261231-modern1/);
assert.match(pulse, /pulseShared\.js\?v=2027-rush2-1/);
assert.match(profileHtml, /pulseUser\.js\?v=20261231-modern1/);
assert.match(profile, /pulseShared\.js\?v=2027-rush2-1/);
assert.match(worker, /"\/js\/lslPulse\.js"/);

console.log("LSL Pulse checks passed: announcement, compact feed, ranked likes, comments sheet, Firebase sync, logos, entrance timing, and cache versions verified.");
