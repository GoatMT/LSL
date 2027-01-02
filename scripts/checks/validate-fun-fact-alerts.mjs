// Runs the real alert sender with a stand-in for Firebase and the files in this
// folder standing in for the website. Nothing is sent anywhere.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Module, { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { filesToCopy } from "../copy-to-functions.mjs";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
const SITE_URL = "https://goatmt.github.io/LSL/";

// The copy Firebase gets is the same code as the website.
for (const [file, text] of await filesToCopy()) {
  const copy = await readFile(resolve(siteRoot, "functions/site", file), "utf8");
  assert.equal(copy.slice(copy.indexOf("\n") + 1), text, `${file}: run node scripts/copy-to-functions.mjs`);
}

let broken = "";
let edit = null;
let requests = 0;
globalThis.fetch = async (url) => {
  requests += 1;
  assert.ok(String(url).startsWith(SITE_URL), `${url} is read from the live site`);
  const path = String(url).slice(SITE_URL.length);
  if (path === broken) return { ok: false, status: 500, statusText: "Broken" };
  const data = JSON.parse(await readFile(resolve(siteRoot, path), "utf8"));
  return { ok: true, json: async () => (edit ? edit(path, data) : data) };
};

const stored = new Map([
  ["pushTokens/old", { token: "old" }],
  ["pushTokens/news", { news: true, funFacts: false }],
  ["pushTokens/facts", { news: false, funFacts: true }],
  ["pushTokens/both", { news: true, funFacts: true }],
  ["pushTokens/gone", { news: false, funFacts: true }],
]);
const snapshot = (path) => ({ id: path.split("/").at(-1), exists: stored.has(path), data: () => stored.get(path) });
const collection = (path, test = () => true) => ({
  doc: (id) => document(`${path}/${id}`),
  where: (field, _, value) => collection(path, (data) => data[field] === value),
  get: async () => ({ docs: [...stored].filter(([key, data]) => key.startsWith(`${path}/`) && test(data)).map(([key]) => snapshot(key)) }),
});
const document = (path) => ({
  path,
  collection: (name) => collection(`${path}/${name}`),
  get: async () => snapshot(path),
  delete: async () => stored.delete(path),
  create: async (data) => {
    if (stored.has(path)) throw Object.assign(new Error("exists"), { code: 6 });
    stored.set(path, data);
  },
});
const sent = [];
const passHandler = (_, handler) => handler ?? _;
const standIns = {
  "firebase-admin/app": { initializeApp() {} },
  "firebase-admin/auth": { getAuth() {} },
  "firebase-admin/firestore": {
    FieldValue: {},
    getFirestore: () => ({
      collection,
      runTransaction: (work) => work({ get: (ref) => ref.get(), set: (ref, data) => stored.set(ref.path, data) }),
    }),
  },
  "firebase-admin/messaging": {
    getMessaging: () => ({
      async sendEachForMulticast(message) {
        sent.push(message);
        return { responses: message.tokens.map((token) => (token === "gone" ? { success: false, error: { code: "messaging/registration-token-not-registered" } } : { success: true })) };
      },
    }),
  },
  "firebase-functions/v2/firestore": { onDocumentCreated: passHandler },
  "firebase-functions/v2/https": { HttpsError: Error, onCall: passHandler },
  "firebase-functions/v2/scheduler": { onSchedule: (options, handler) => Object.assign(handler, { options }) },
  "firebase-functions/v2": { setGlobalOptions() {} },
};
const load = Module._load;
Module._load = (name, ...rest) => standIns[name] || load(name, ...rest);
const { sendFunFact, onOfficialPostCreated } = createRequire(import.meta.url)("../../functions/index.js");

assert.equal(sendFunFact.options.schedule, "0 9 * * *");
assert.equal(sendFunFact.options.timeZone, "America/Toronto");
const DAY = 86_400_000;
const { loadFactData, factAtSlot } = await import("../../functions/site/js/models/funFactData.js");
const { factSlot } = await import("../../functions/site/js/models/funFacts.js");
const start = Date.parse("2027-01-02T14:00:00Z");
for (const offset of [0, 900_000, 12 * 3_600_000, DAY]) {
  await sendFunFact({ scheduleTime: new Date(start + offset).toISOString() });
}
assert.equal(sent.length, 2, "one push per day");
assert.notEqual(sent[0].data.body, sent[1].data.body);
assert.deepEqual(sent[0].tokens, ["facts", "both", "gone"], "only devices that chose fun facts");
assert.deepEqual(sent[1].tokens, ["facts", "both"], "dead devices are removed");
const page = await loadFactData();
sent.forEach((message, run) => {
  const fact = factAtSlot(page, factSlot(start + run * DAY));
  assert.equal(message.data.body, fact.text);
  assert.equal(message.data.title, `Fun fact: ${fact.type}`);
  assert.equal(message.data.url, "./lsl-pulse.html");
});

// Running a slot twice, or a little late, sends nothing extra.
await sendFunFact({ scheduleTime: new Date(start + DAY + 20_000).toISOString() });
assert.equal(sent.length, 2);

// A corrected score reaches the next facts, and a missing file stops the send.
const before = requests;
edit = (path, data) => (path.endsWith("transactions.json") ? { ...data, transactions: [] } : data);
await sendFunFact({ scheduleTime: new Date(start + 2 * DAY).toISOString() });
assert.ok(requests > before, "the live files are read again each time");
assert.equal(sent.length, 3);
broken = "data/shared/transactions.json";
const quiet = console.warn;
console.warn = () => {};
await assert.rejects(sendFunFact({ scheduleTime: new Date(start + 3 * DAY).toISOString() }), /could not be read/);
console.warn = quiet;
assert.equal(sent.length, 3);

// Posts still go to people who chose news, and to devices from before the choice.
await onOfficialPostCreated({ params: { postId: "p" }, data: { data: () => ({ alert: true, title: "T", body: "B" }) } });
assert.deepEqual(sent.at(-1).tokens, ["old", "news", "both"]);

// Nobody signed up: nothing is read or sent.
["facts", "both"].forEach((id) => stored.delete(`pushTokens/${id}`));
const idle = requests;
await sendFunFact({ scheduleTime: new Date(start + 4 * DAY).toISOString() });
assert.equal(requests, idle);

console.log("Fun fact alert checks passed: one daily fact, the right devices, no doubles.");
