// Runs the free alert sender (scripts/send-alerts.mjs) with a stand-in for Google
// and the files in this folder standing in for the website. Nothing is sent anywhere.
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readKey, run } from "../send-alerts.mjs";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
const SITE_URL = "https://goatmt.github.io/LSL/";
const STORE = "https://firestore.googleapis.com/v1/projects/lsl-pulse1/databases/(default)/documents/";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const keyText = JSON.stringify({ project_id: "lsl-pulse1", client_email: "sender@example.test", private_key: privateKey });

const wrap = (data) => Object.fromEntries(Object.entries(data).map(([name, value]) => [name, typeof value === "boolean" ? { booleanValue: value } : typeof value === "number" ? { integerValue: String(value) } : { stringValue: value }]));
const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
const stored = new Map();
let version = 0;
const put = (path, data) => stored.set(path, { fields: wrap(data), updateTime: `t${(version += 1)}` });
const posts = { officialPosts: [], userPosts: [] };
let news = { articles: [] };
let sent = [];
let fcm = () => 200;

globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url === "https://oauth2.googleapis.com/token") {
    const [head, claim, signature] = new URLSearchParams(options.body).get("assertion").split(".");
    assert.ok(createVerify("RSA-SHA256").update(`${head}.${claim}`).verify(publicKey, signature, "base64url"), "the sign-in is signed with the key");
    return reply(200, { access_token: "pass" });
  }
  if (url.startsWith(SITE_URL)) {
    assert.equal(options.headers?.Authorization, undefined, "the pass never goes to the website");
    const path = url.slice(SITE_URL.length);
    return reply(200, path.endsWith("news-articles.json") && options.cache === "no-store" && news ? news : JSON.parse(await readFile(resolve(siteRoot, path), "utf8")));
  }
  assert.equal(options.headers.Authorization, "Bearer pass");
  if (url === "https://fcm.googleapis.com/v1/projects/lsl-pulse1/messages:send") {
    const { message } = JSON.parse(options.body);
    const status = fcm(message.token);
    if (status === 200) sent.push(message);
    return reply(status);
  }
  assert.ok(url.startsWith(STORE), url);
  const [path, query] = url.slice(STORE.length).split("?");
  if (path === "lslPulse/main:runQuery") {
    const ask = JSON.parse(options.body).structuredQuery;
    const since = Number(ask.where.fieldFilter.value.integerValue);
    if (ask.from[0].collectionId === "alertRequests") {
      return reply(200, [...stored].filter(([key, doc]) => key.startsWith("lslPulse/main/alertRequests/") && Number(doc.fields.createdAtMs.integerValue) > since).map(([key, doc]) => ({ document: { name: `x/${key}`, ...doc } })));
    }
    const rows = posts[ask.from[0].collectionId].filter((post) => post.createdAtMs > since).sort((a, b) => b.createdAtMs - a.createdAtMs);
    return reply(200, rows.length ? rows.map(({ id, ...data }) => ({ document: { name: `x/${id}`, fields: wrap(data) } })) : [{ readTime: "now" }]);
  }
  if (path === "pushTokens") {
    const documents = [...stored].filter(([key]) => key.startsWith("pushTokens/")).map(([key, doc]) => ({ name: `projects/p/${key}`, ...doc }));
    const from = Number(new URLSearchParams(query).get("pageToken")) || 0;
    return reply(200, { documents: documents.slice(from, from + 3), nextPageToken: documents.length > from + 3 ? String(from + 3) : undefined });
  }
  const id = decodeURIComponent(path);
  if (options.method === "DELETE") return reply(stored.delete(id) ? 200 : 404);
  if (options.method === "PATCH") {
    const check = new URLSearchParams(query);
    if (check.get("currentDocument.exists") === "false" && stored.has(id)) return reply(409);
    const seen = check.get("currentDocument.updateTime");
    if (seen && stored.get(id)?.updateTime !== seen) return reply(400, { error: { status: "FAILED_PRECONDITION" } });
    stored.set(id, { fields: JSON.parse(options.body).fields, updateTime: `t${(version += 1)}` });
    return reply(200);
  }
  return stored.has(id) ? reply(200, stored.get(id)) : reply(404);
};
const log = console.log;
console.log = () => {};

put("pushTokens/old", { platform: "ios" });
put("pushTokens/news", { news: true, funFacts: false });
put("pushTokens/facts", { news: false, funFacts: true });
put("pushTokens/both:a", { news: true, funFacts: true });
put("pushTokens/gone", { news: false, funFacts: true });
fcm = (token) => (token === "gone" ? 404 : 200);
const MINUTE = 60_000;
const start = Date.parse("2027-01-02T05:00:00Z");
const go = async (now, more) => {
  sent = [];
  const problems = await run({ keyText, now, ...more });
  return { problems, sent, to: sent.map((message) => message.token).sort() };
};

// A whole day with a run every 5 minutes: 96 facts, each the one on the website.
const { loadFactData, factAtSlot } = await import("../../functions/site/js/models/funFactData.js");
const day = [];
for (let run = 0; run < 288; run += 1) {
  const result = await go(start + (run * 5 + 2) * MINUTE);
  assert.deepEqual(result.problems, []);
  if (run % 3) assert.equal(result.sent.length, 0, "a fact is only sent once");
  else day.push(result);
}
assert.equal(day.length, 96);
assert.ok(day.every((result) => result.to.join() === "both:a,facts"), "only devices that chose fun facts");
assert.equal(new Set(day.map((result) => result.sent[0].data.body)).size, 96, "no repeats in a day");
assert.equal(stored.has("pushTokens/gone"), false, "devices that are gone are removed");
const page = await loadFactData();
day.forEach((result, index) => {
  const fact = factAtSlot(page, Math.floor((start + index * 15 * MINUTE) / (15 * MINUTE)));
  assert.equal(result.sent[0].data.body, fact.text, "the same fact the website shows");
  assert.equal(result.sent[0].data.url, "./lsl-pulse.html");
});

// A late or missed run sends one fact, not a pile. A test sends the fact again.
let now = start + 24 * 60 * MINUTE + 50 * MINUTE;
assert.equal((await go(now)).sent.length, 2);
assert.equal((await go(now)).sent.length, 0);
assert.equal((await go(now, { test: true })).sent.length, 2);

// Official posts: once, only with the box ticked, to people who want posts and news.
posts.officialPosts.push({ id: "a", title: "Rain", body: "Game off", alert: true, createdAtMs: now - MINUTE }, { id: "b", title: "Quiet", body: "x", alert: false, createdAtMs: now - MINUTE }, { id: "c", title: "Old", body: "x", alert: true, createdAtMs: now - 90 * MINUTE });
let result = await go(now);
assert.deepEqual(result.to, ["both:a", "news", "old"]);
assert.deepEqual(result.sent[0].data, { title: "Rain", body: "Game off", url: "./lsl-pulse.html" });
assert.equal((await go(now)).sent.length, 0);

// Community posts: one alert per person, and no more than one every 10 minutes.
posts.userPosts.push({ id: "1", accountId: "u", author: "Ali", body: "one", createdAtMs: now - 3 * MINUTE }, { id: "2", accountId: "u", author: "Ali", body: "two", createdAtMs: now - 2 * MINUTE });
result = await go(now);
assert.deepEqual(result.to, ["both:a", "news", "old"]);
assert.equal(result.sent[0].data.body, "two");
posts.userPosts.push({ id: "3", accountId: "u", author: "Ali", body: "three", createdAtMs: now + MINUTE });
assert.equal((await go(now + 5 * MINUTE)).sent.length, 0, "waits 10 minutes");
result = await go(now + 11 * MINUTE);
assert.equal(result.sent.filter((message) => message.data.body === "three").length, 3, "then sends it");

// League News: a new story once; old stories never.
now += 12 * MINUTE;
news = { articles: [{ id: "new", headline: "Big win", date: "2027-01-03" }, { id: "ancient", headline: "x", date: "2026-07-01" }] };
result = await go(now);
assert.ok(result.sent.every((message) => message.data.url === "./news.html?id=new"));
assert.equal(result.sent.length, 3);
assert.equal((await go(now)).sent.length, 0);

// Two runs at the same moment: only one wins.
now += 60 * MINUTE;
sent = [];
await Promise.all([run({ keyText, now }), run({ keyText, now })]);
assert.equal(sent.length, 2, "two runs at once do not send doubles");

// Emergency alerts: once, to every device with any alert on, with a fresh countdown.
fcm = () => 200;
now += 5 * MINUTE;
const request = "lslPulse/main/alertRequests/1-a";
put("pushTokens/none", { news: false, funFacts: false });
put(request, { kind: "seasonStart", createdAtMs: now - 20 * MINUTE });
result = await go(now);
assert.deepEqual(result.problems, []);
assert.deepEqual(result.to, ["both:a", "facts", "news", "old"]);
assert.match(result.sent[0].data.title, /^\d+ days until the 2027 LSL season$/);
assert.equal(result.sent[0].webpush.headers.Urgency, "high");
assert.equal(stored.get(request).fields.devices.integerValue, "4");
assert.equal(stored.get(request).fields.kind.stringValue, "seasonStart");
assert.equal((await go(now)).sent.length, 0, "an emergency alert is only sent once");
put("lslPulse/main/alertRequests/2-b", { kind: "nextGame", createdAtMs: now });
put("lslPulse/main/alertRequests/3-c", { kind: "seasonStart", createdAtMs: now - 7 * 60 * MINUTE });
result = await go(now);
assert.equal(result.sent.length, 0, "nothing is sent without a game to count down to, or for an old request");
assert.match(stored.get("lslPulse/main/alertRequests/2-b").fields.problem.stringValue, /nothing to count down to/);
stored.delete("pushTokens/none");

// A bad message never deletes devices, and is reported.
fcm = () => 400;
const before = stored.size;
result = await go(now + 15 * MINUTE);
assert.match(result.problems.join(), /refused every message/);
assert.equal(stored.size, before, "no device is removed by mistake");

// Key mistakes are explained, without printing the key.
assert.throws(() => readKey("{oops"), /whole key file/);
assert.throws(() => readKey(JSON.stringify({ project_id: "other", client_email: "a", private_key: "SECRET" })), (error) => /another Firebase project/.test(error.message) && !/SECRET/.test(error.message));

// The timer: every 5 minutes, read-only access, and no way in from a pull request.
const workflow = await readFile(resolve(siteRoot, ".github/workflows/notifications.yml"), "utf8");
assert.match(workflow, /cron: "2-57\/5 \* \* \* \*"/);
assert.match(workflow, /permissions:\n\s+contents: read\n/);
assert.doesNotMatch(workflow.replace(/\r/g, ""), /pull_request|push:/);

log("Free alert checks passed: 96 different facts in a day, posts and news once each, no doubles.");
