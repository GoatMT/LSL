// Sends LSL notifications, and GoatMT's emergency alerts from admin.html, from GitHub's free timer (.github/workflows/notifications.yml).
// It does the same work as the alert programs in functions/index.js, which need
// Firebase's paid plan, and keeps the same records, so the two never send doubles.
// It needs no packages. The log only ever shows counts: it is public.
import { createSign } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { factAlertDue } from "../functions/site/js/models/funFacts.js";

const require = createRequire(import.meta.url);
const { newArticles } = require("../functions/leagueNews.js");
const { funFactAt } = require("../functions/funFactAlerts.js");

const PROJECT = "lsl-pulse1";
const SITE_URL = "https://goatmt.github.io/LSL/";
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const FIRESTORE = `https://firestore.googleapis.com/v1/${DOCS}`;
// GitHub can start late, so each run looks back an hour for new posts.
const LOOK_BACK_MS = 60 * 60 * 1000;
const POST_GAP_MS = 10 * 60 * 1000;
const REQUEST_MS = 6 * 60 * 60 * 1000; // an emergency alert older than this is not sent any more
const SEND_AT_ONCE = 40;

const truncate = (text = "", max = 120) => {
  const trimmed = String(text).trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
};

// ---------- Signing in ----------

export function readKey(text) {
  let key;
  try {
    key = JSON.parse(text);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not the whole key file. Copy everything from { to }.");
  }
  if (!key.client_email || !key.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not a service account key file.");
  if (key.project_id !== PROJECT) throw new Error(`The key belongs to another Firebase project, not ${PROJECT}.`);
  return key;
}

async function signIn(key) {
  const now = Math.floor(Date.now() / 1000);
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claim = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(claim).sign(key.private_key, "base64url");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${claim}.${signature}` }).toString(),
  });
  if (!response.ok) throw new Error(`Google did not accept the key (HTTP ${response.status}). Make a new key and save it again.`);
  return (await response.json()).access_token;
}

// ---------- Firestore ----------

function plain(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => {
    const [type, raw] = Object.entries(value)[0];
    return [name, type === "integerValue" ? Number(raw) : raw];
  }));
}

function firestoreValue(value) {
  return typeof value === "number" ? { integerValue: String(value) } : { stringValue: String(value) };
}

export function client(token) {
  const call = (url, options = {}) => fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: options.body && JSON.stringify(options.body),
  });
  const failed = (what, response) => new Error(`${what} failed (HTTP ${response.status}).${response.status === 403 ? " The service account is missing a role." : ""}`);

  return {
    call,
    async get(path) {
      const response = await call(`${FIRESTORE}/${path}`);
      if (response.status === 404) return null;
      if (!response.ok) throw failed("Reading Firebase", response);
      const document = await response.json();
      return { data: plain(document.fields), updateTime: document.updateTime };
    },
    // Writes only if nobody changed the document since it was read. Returns false
    // when someone did, which means another run is already sending this.
    async claim(path, data, seen = null) {
      const check = seen ? `currentDocument.updateTime=${encodeURIComponent(seen.updateTime)}` : "currentDocument.exists=false";
      const fields = Object.fromEntries(Object.entries(data).map(([name, value]) => [name, firestoreValue(value)]));
      const response = await call(`${FIRESTORE}/${path}?${check}`, { method: "PATCH", body: { fields } });
      if (response.ok) return true;
      if (response.status === 409) return false;
      const reason = (await response.json().catch(() => ({}))).error?.status;
      if (["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(reason)) return false;
      throw failed("Writing to Firebase", response);
    },
    async write(path, data) {
      const fields = Object.fromEntries(Object.entries(data).map(([name, value]) => [name, firestoreValue(value)]));
      const response = await call(`${FIRESTORE}/${path}`, { method: "PATCH", body: { fields } });
      if (!response.ok) throw failed("Writing to Firebase", response);
    },
    async remove(path) {
      await call(`${FIRESTORE}/${path}`, { method: "DELETE" });
    },
    // New posts, without their photos.
    async postsSince(collection, time, fields) {
      const response = await call(`${FIRESTORE}/lslPulse/main:runQuery`, {
        method: "POST",
        body: { structuredQuery: {
          from: [{ collectionId: collection }],
          select: { fields: fields.map((fieldPath) => ({ fieldPath })) },
          where: { fieldFilter: { field: { fieldPath: "createdAtMs" }, op: "GREATER_THAN", value: { integerValue: String(time) } } },
          orderBy: [{ field: { fieldPath: "createdAtMs" }, direction: "DESCENDING" }],
          limit: 30,
        } },
      });
      if (!response.ok) throw failed("Reading posts", response);
      return (await response.json()).filter((row) => row.document).map(({ document }) => ({ id: document.name.split("/").at(-1), updateTime: document.updateTime, ...plain(document.fields) }));
    },
    async devices() {
      const all = [];
      let page = "";
      do {
        const response = await call(`${FIRESTORE}/pushTokens?pageSize=300&mask.fieldPaths=news&mask.fieldPaths=funFacts&mask.fieldPaths=revokedAt${page && `&pageToken=${encodeURIComponent(page)}`}`);
        if (!response.ok) throw failed("Reading devices", response);
        const body = await response.json();
        for (const document of body.documents || []) all.push({ token: document.name.split("/").at(-1), ...plain(document.fields) });
        page = body.nextPageToken || "";
      } while (page);
      return all.filter((device) => !device.revokedAt);
    },
  };
}

// ---------- Sending ----------

// Messages carry data only: service-worker.js builds the notification.
async function send(db, devices, { title, body, url, keepFor = 86400, urgency = "normal" }) {
  let delivered = 0;
  let removed = 0;
  let refused = 0;
  for (let start = 0; start < devices.length; start += SEND_AT_ONCE) {
    await Promise.all(devices.slice(start, start + SEND_AT_ONCE).map(async ({ token }) => {
      const response = await db.call(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
        method: "POST",
        body: { message: { token, data: { title, body, url }, webpush: { headers: { Urgency: urgency, TTL: String(keepFor) } } } },
      });
      if (response.ok) {
        delivered += 1;
      } else if (response.status === 404) {
        // Firebase says this device is gone for good.
        removed += 1;
        await db.remove(`pushTokens/${encodeURIComponent(token)}`);
      } else {
        refused += 1;
      }
    }));
  }
  console.log(`  sent ${delivered}, removed ${removed} old device(s), refused ${refused}`);
  if (refused && !delivered) throw new Error("Firebase refused every message. Check the Firebase Cloud Messaging role.");
  return delivered;
}

// The countdown's words, from the live website's schedule.
async function countdownFor(kind, now) {
  const [{ SITE }, { clearDataCache, loadSeasonData }, { countdownAlert, countdownSeason }] = await Promise.all([
    import("../functions/site/js/core/config.js"),
    import("../functions/site/js/core/dataLoader.js"),
    import("../functions/site/js/models/countdownAlert.js"),
  ]);
  SITE.dataPath = new URL("data", SITE_URL).href;
  clearDataCache();
  const season = await loadSeasonData(countdownSeason(), ["matches"]);
  return countdownAlert(kind, season.matches, new Date(now));
}

export async function run({ keyText, now = Date.now(), test = false }) {
  const db = client(await signIn(readKey(keyText)));
  let all;
  const devicesFor = async (wants) => (all ??= await db.devices()).filter(wants);
  const wantsNews = (device) => device.news !== false; // devices from before there was a choice
  const wantsFacts = (device) => device.funFacts === true;
  const problems = [];
  const step = async (name, work) => {
    try {
      await work();
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
    }
  };

  // Emergency alerts go first, to every device with any alert on. Only GoatMT can ask
  // for one (firestore.rules). The request is claimed before sending, so it goes once.
  await step("Emergency alert", async () => {
    const requests = await db.postsSince("alertRequests", now - REQUEST_MS, ["kind", "createdAtMs", "startedAtMs"]);
    for (const { id, updateTime, kind, createdAtMs, startedAtMs } of requests) {
      const path = `lslPulse/main/alertRequests/${encodeURIComponent(id)}`;
      const request = { kind, createdAtMs, startedAtMs: now };
      if (startedAtMs || !(await db.claim(path, request, { updateTime }))) continue;
      const alert = await countdownFor(kind, now);
      if (!alert) {
        await db.write(path, { ...request, problem: "There was nothing to count down to, so no alert was sent." });
        continue;
      }
      console.log("Emergency alert");
      try {
        const devices = await send(db, await devicesFor((device) => wantsNews(device) || wantsFacts(device)), { ...alert, keepFor: REQUEST_MS / 1000, urgency: "high" });
        await db.write(path, { ...request, sentAtMs: now, devices });
      } catch (error) {
        await db.write(path, { ...request, problem: "Firebase refused the alert. Open the run on GitHub to see why." });
        throw error;
      }
    }
  });

  await step("Fun fact", async () => {
    const path = "lslPulse/main/serverState/fun-fact";
    const last = await db.get(path);
    if (!factAlertDue(now, last?.data, test)) {
      if (test) console.log("Today's fun fact was already sent.");
      return;
    }
    const devices = await devicesFor(wantsFacts);
    if (test) console.log(`Test: ${devices.length} device(s) have fun facts on.`);
    if (!devices.length) return;
    const fact = await funFactAt(now, SITE_URL);
    if (!fact) return;
    if (!(await db.claim(path, { day: fact.slot }, last))) return;
    console.log("Fun fact");
    await send(db, devices, { title: `Fun fact: ${fact.type}`, body: truncate(fact.text, 300), url: "./lsl-pulse.html", keepFor: 3600 });
  });

  await step("Official posts", async () => {
    for (const post of await db.postsSince("officialPosts", now - LOOK_BACK_MS, ["title", "body", "alert"])) {
      if (post.alert !== true) continue;
      if (!(await db.claim(`lslPulse/main/serverState/${encodeURIComponent(`official-${post.id}`)}`, { announcedAtMs: now }))) continue;
      console.log("Official post");
      await send(db, await devicesFor(wantsNews), { title: truncate(post.title || "LSL Official", 80), body: truncate(post.body || "Tap to read the post."), url: "./lsl-pulse.html" });
    }
  });

  // At most one alert per person every 10 minutes, however often they post.
  await step("Community posts", async () => {
    const latest = new Map();
    for (const post of await db.postsSince("userPosts", now - LOOK_BACK_MS, ["accountId", "author", "body", "createdAtMs"])) {
      if (post.accountId && !latest.has(post.accountId)) latest.set(post.accountId, post);
    }
    for (const [accountId, post] of latest) {
      const path = `lslPulse/main/serverState/${encodeURIComponent(`push-${accountId}`)}`;
      const last = await db.get(path);
      const lastMs = last?.data.lastPushMs || 0;
      if (post.createdAtMs <= lastMs || now - lastMs < POST_GAP_MS) continue;
      if (!(await db.claim(path, { lastPushMs: now }, last))) continue;
      console.log("Community post");
      await send(db, await devicesFor(wantsNews), { title: `New Pulse post from ${post.author || "an LSL fan"}`, body: truncate(post.body || "Tap to read the post."), url: "./lsl-pulse.html?tab=users" });
    }
  });

  await step("League News", async () => {
    const response = await fetch(new URL("data/shared/news-articles.json", SITE_URL), { cache: "no-store" });
    if (!response.ok) throw new Error(`could not be read (HTTP ${response.status})`);
    const announced = [];
    for (const article of newArticles(await response.json(), now)) {
      if (await db.claim(`lslPulse/main/newsMirror/${article.id}`, { headline: article.headline, announcedAtMs: now })) announced.push(article);
    }
    if (!announced.length) return;
    console.log("League News");
    const one = announced.length === 1;
    await send(db, await devicesFor(wantsNews), {
      title: one ? "New LSL News" : `${announced.length} new LSL News stories`,
      body: truncate(announced[0].headline),
      url: one ? `./news.html?id=${encodeURIComponent(announced[0].id)}` : "./news.html",
    });
  });

  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const keyText = process.env.FIREBASE_SERVICE_ACCOUNT || "";
  const manual = process.env.MANUAL_RUN === "true";
  let problems;
  try {
    problems = keyText ? await run({ keyText, test: process.env.SEND_TEST === "true" }) : ["The secret FIREBASE_SERVICE_ACCOUNT is not set yet. See docs/guides/PULSE-SETUP.md, Part B."];
  } catch (error) {
    problems = [error.message];
  }
  problems.forEach((problem) => console.log(`::warning::${problem}`));
  if (!problems.length) console.log("Done.");
  // GitHub emails the owner about every failed run. Timed runs only leave a warning,
  // so one mistake cannot send hundreds of emails. A run started by hand shows red.
  if (problems.length && manual) process.exitCode = 1;
}
