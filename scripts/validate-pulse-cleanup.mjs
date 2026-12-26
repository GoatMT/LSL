import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, pulse, styles, worker] = await Promise.all([
  readFile("lsl-pulse.html", "utf8"),
  readFile("js/lslPulse.js", "utf8"),
  readFile("css/site-redesign.css", "utf8"),
  readFile("service-worker.js", "utf8"),
]);

assert.doesNotMatch(pulse, /pulseNotifications|renderNotificationButton|initNotificationButton/);
assert.doesNotMatch(pulse, /renderImportantNews|importantNews|loadJSON/);
assert.doesNotMatch(html, /pulse-important-news|pulse-important-grid|pulse-notify-row|Important News|Enable Notifications|Notifications are on for this device|Log In To Interact/);
assert.match(pulse, /data-pulse-account-toggle/);
assert.match(pulse, /data-pulse-account-form/);
assert.match(pulse, /aria-controls="pulse-account-content"/);
assert.match(pulse, /accountPanelOpen \? "" : " hidden"/);
assert.match(pulse, /account\?\.username\s*\|\|\s*""/);
assert.match(styles, /--ls-canvas: #171a18/);
assert.match(styles, /--ls-surface: #222623/);
assert.match(styles, /--ls-primary: #14532d/);
assert.match(styles, /--ls-gold: #d5b56f/);
assert.match(worker, /lsl-cache-v180/);
assert.match(html, /lslPulse\.js\?v=20261226-final2/);
assert.match(worker, /"\/js\/lslPulse\.js"/);

console.log("LSL Pulse cleanup passed: notification and featured-news UI removed, account login retained, gray/green/gold tokens and cache version verified.");
