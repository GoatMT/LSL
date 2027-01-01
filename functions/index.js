const { randomUUID } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { hasMatchAdminClaim, sanitizeLiveMatchUpdate } = require("./liveMatchValidation");
const accounts = require("./pulseAccounts");
const { newArticles } = require("./leagueNews");
const { funFactAt } = require("./funFactAlerts");

// Where the website is published. Used to read new League News articles.
const SITE_URL = "https://goatmt.github.io/LSL/";
const POST_PUSH_GAP_MS = 10 * 60 * 1000;

setGlobalOptions({ maxInstances: 5 });

initializeApp();
const db = getFirestore();
const pulse = db.collection("lslPulse").doc("main");

async function isLeagueAdmin(auth) {
  if (!auth?.uid) return false;
  if (hasMatchAdminClaim(auth)) return true;
  return (await db.collection("pulseAdmins").doc(auth.uid).get()).exists;
}

// ---------- Notifications ----------

function truncate(text = "", max = 120) {
  const trimmed = String(text).trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

// Sends to every device that wants posts and news. Devices registered before
// there was a choice have no `news` field and still get them.
async function sendToAllTokens(message) {
  const snapshot = await db.collection("pushTokens").get();
  await sendToDevices(snapshot.docs.filter((item) => item.data().news !== false), message);
}

// Messages carry data only: service-worker.js builds the notification and resolves
// `url` against the site's own folder, so links work under /LSL/. Tokens Firebase
// reports as dead are removed. `keepFor` is how many seconds Firebase keeps trying
// a phone that is off.
async function sendToDevices(devices, { title, body, url, keepFor = 86400 }) {
  const tokens = devices.filter((item) => !item.data().revokedAt).map((item) => item.id);

  for (let start = 0; start < tokens.length; start += 500) {
    const group = tokens.slice(start, start + 500);
    const response = await getMessaging().sendEachForMulticast({
      tokens: group,
      data: { title, body, url },
      webpush: { headers: { Urgency: "normal", TTL: String(keepFor) } },
    });
    await Promise.all(response.responses.map((result, index) => {
      if (result.success) return null;
      const code = result.error?.code || "";
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
        return db.collection("pushTokens").doc(group[index]).delete();
      }
      console.error("Push not delivered", code);
      return null;
    }));
  }
}

// At most one notification per person every 10 minutes, however often they post.
async function mayNotifyFor(accountId) {
  const ref = pulse.collection("serverState").doc(`push-${accountId}`);
  return db.runTransaction(async (transaction) => {
    const last = Number((await transaction.get(ref)).data()?.lastPushMs) || 0;
    if (Date.now() - last < POST_PUSH_GAP_MS) return false;
    transaction.set(ref, { lastPushMs: Date.now() });
    return true;
  });
}

exports.onPulsePostCreated = onDocumentCreated("lslPulse/main/userPosts/{postId}", async (event) => {
  const post = event.data?.data();
  if (!post?.accountId || !(await mayNotifyFor(post.accountId))) return;
  await sendToAllTokens({
    title: `New Pulse post from ${post.author || "an LSL fan"}`,
    body: truncate(post.body || "Tap to read the post."),
    url: "./lsl-pulse.html?tab=users",
  });
});

// Official posts alert everyone when the reporter left the alert box ticked.
// Firebase can deliver the same event twice, so each post is announced once.
exports.onOfficialPostCreated = onDocumentCreated("lslPulse/main/officialPosts/{postId}", async (event) => {
  const post = event.data?.data();
  if (!post?.alert) return;
  try {
    await pulse.collection("serverState").doc(`official-${event.params.postId}`).create({ announcedAtMs: Date.now() });
  } catch (error) {
    if (error.code === 6) return;
    throw error;
  }
  await sendToAllTokens({
    title: truncate(post.title || "LSL Official", 80),
    body: truncate(post.body || "Tap to read the post."),
    url: "./lsl-pulse.html",
  });
});

// League News is a file on the website, so the server checks it for new
// articles twice an hour. Each article is announced once.
exports.checkLeagueNews = onSchedule({ schedule: "every 30 minutes", timeZone: "America/Toronto" }, async () => {
  const response = await fetch(new URL("data/shared/news-articles.json", SITE_URL), { cache: "no-store" });
  if (!response.ok) throw new Error(`League News could not be read: HTTP ${response.status}`);
  const fresh = newArticles(await response.json());
  const announced = [];

  for (const article of fresh) {
    try {
      // create() fails when the article was already announced.
      await pulse.collection("newsMirror").doc(article.id).create({ headline: article.headline, announcedAtMs: Date.now() });
      announced.push(article);
    } catch (error) {
      if (error.code !== 6) throw error;
    }
  }

  if (!announced.length) return;
  const [latest] = announced;
  await sendToAllTokens({
    title: announced.length === 1 ? "New LSL News" : `${announced.length} new LSL News stories`,
    body: truncate(latest.headline),
    url: announced.length === 1 ? `./news.html?id=${encodeURIComponent(latest.id)}` : "./news.html",
  });
});

// Every fun fact, every 15 minutes, for devices that turned fun facts on. It is the
// same fact the website shows at that time. A phone that is off gets at most the
// last hour of facts when it comes back.
exports.sendFunFact = onSchedule({ schedule: "*/15 * * * *", timeZone: "America/Toronto", memory: "512MiB", timeoutSeconds: 120, maxInstances: 1 }, async (event) => {
  const devices = (await db.collection("pushTokens").where("funFacts", "==", true).get()).docs;
  if (!devices.length) return;
  const fact = await funFactAt(Date.parse(event.scheduleTime) || Date.now(), SITE_URL);
  if (!fact) return;

  // Firebase can run the same schedule twice, so each slot is sent once.
  const ref = pulse.collection("serverState").doc("fun-fact");
  const first = await db.runTransaction(async (transaction) => {
    const last = Number((await transaction.get(ref)).data()?.slot) || 0;
    if (fact.slot <= last) return false;
    transaction.set(ref, { slot: fact.slot });
    return true;
  });
  if (!first) return;
  await sendToDevices(devices, { title: `Fun fact: ${fact.type}`, body: truncate(fact.text, 300), url: "./lsl-pulse.html", keepFor: 3600 });
});

// ---------- Pulse accounts ----------

// Creates (or takes over) the login for an account id and links the two.
async function linkLogin(key, password, details) {
  const auth = getAuth();
  const email = accounts.loginEmail(key);
  let user;
  try {
    user = await auth.createUser({ email, password });
  } catch (error) {
    if (error.code !== "auth/email-already-exists") throw error;
    // A login without a Pulse account is a sign-up that never finished.
    user = await auth.getUserByEmail(email);
    if ((await pulse.collection("members").doc(user.uid).get()).exists) {
      throw new HttpsError("already-exists", "This account was already upgraded. Log in with your password.");
    }
    await auth.updateUser(user.uid, { password });
    await auth.revokeRefreshTokens(user.uid);
  }

  const batch = db.batch();
  batch.set(pulse.collection("profiles").doc(key), {
    username: details.username || key,
    usernameKey: key,
    uid: user.uid,
    avatarDataUrl: details.avatarDataUrl || "",
    createdAtMs: Number(details.createdAtMs) || Date.now(),
  });
  batch.set(pulse.collection("members").doc(user.uid), { accountId: key });
  // Keeps the name reserved and destroys the old PIN hash.
  batch.set(pulse.collection("accounts").doc(key), { usernameKey: key, upgraded: true });
  await batch.commit();
}

exports.claimPulseAccount = onCall(async (request) => {
  const { username, pin, password } = request.data || {};
  const key = accounts.usernameKey(username);
  if (!accounts.isUsableKey(key) || !/^\d{4}$/.test(String(pin))) {
    throw new HttpsError("invalid-argument", "Enter your username and your 4-digit PIN.");
  }
  if (typeof password !== "string" || password.length < accounts.MIN_PASSWORD_LENGTH || password.length > 200) {
    throw new HttpsError("invalid-argument", `Choose a new password with at least ${accounts.MIN_PASSWORD_LENGTH} characters.`);
  }

  const attemptsRef = pulse.collection("serverState").doc(`claim-${key}`);
  const accountRef = pulse.collection("accounts").doc(key);
  // The guess is counted in the same transaction that checks it, so parallel
  // requests cannot slip past the limit.
  const result = await db.runTransaction(async (transaction) => {
    const [attemptsDoc, accountDoc] = await transaction.getAll(attemptsRef, accountRef);
    const account = accountDoc.data();
    if (!account || account.removed) return { status: "mismatch" };
    if (account.upgraded) return { status: "upgraded" };
    const attempts = attemptsDoc.data() || {};
    const status = accounts.claimStatus(attempts);
    if (status !== "open") return { status };
    if (!accounts.pinMatches(key, pin, account.pinHash)) {
      transaction.set(attemptsRef, accounts.afterFailedClaim(attempts));
      return { status: "mismatch" };
    }
    return { status: "ok", account };
  });

  if (result.status === "mismatch") throw new HttpsError("permission-denied", "That username and PIN do not match.");
  if (result.status === "upgraded") throw new HttpsError("already-exists", "This account was already upgraded. Log in with your password.");
  if (result.status === "wait") throw new HttpsError("resource-exhausted", "Too many wrong PINs. Wait 15 minutes, then try again.");
  if (result.status === "locked") throw new HttpsError("resource-exhausted", "This account is locked after too many wrong PINs. Ask a league admin to reset it.");

  await linkLogin(key, password, result.account);
  return { ok: true };
});

async function readAccount(accountId) {
  if (!accounts.isUsableKey(accountId)) throw new HttpsError("invalid-argument", "Choose an account.");
  const [profile, legacy] = await Promise.all([
    pulse.collection("profiles").doc(accountId).get(),
    pulse.collection("accounts").doc(accountId).get(),
  ]);
  if (profile.exists) return { upgraded: true, ...profile.data() };
  const old = legacy.data();
  if (!old || old.removed || old.upgraded) throw new HttpsError("not-found", "That account was not found.");
  return { upgraded: false, ...old };
}

async function removeLogin(accountId, account) {
  const batch = db.batch();
  batch.delete(pulse.collection("profiles").doc(accountId));
  if (account.uid) batch.delete(pulse.collection("members").doc(account.uid));
  // The name stays reserved so nobody can sign up as the author of the old posts.
  batch.set(pulse.collection("accounts").doc(accountId), { usernameKey: accountId, removed: true });
  await batch.commit();
  if (account.uid) {
    await getAuth().deleteUser(account.uid).catch((error) => {
      if (error.code !== "auth/user-not-found") throw error;
    });
  }
}

const adminActions = {
  async list() {
    const [profiles, legacy, posts] = await Promise.all([
      pulse.collection("profiles").get(),
      pulse.collection("accounts").get(),
      pulse.collection("userPosts").select("accountId").get(),
    ]);
    const postCounts = {};
    posts.docs.forEach((item) => {
      const id = item.data().accountId;
      if (id) postCounts[id] = (postCounts[id] || 0) + 1;
    });
    const row = (item, upgraded) => ({
      id: item.id,
      username: item.data().username || item.id,
      createdAtMs: Number(item.data().createdAtMs) || 0,
      postCount: postCounts[item.id] || 0,
      upgraded,
    });
    return {
      accounts: [
        ...profiles.docs.map((item) => row(item, true)),
        ...legacy.docs.filter((item) => !item.data().removed && !item.data().upgraded).map((item) => row(item, false)),
      ].sort((a, b) => a.username.localeCompare(b.username)),
    };
  },

  // Returns a temporary password for the admin to pass on.
  async resetPassword({ accountId }) {
    const account = await readAccount(accountId);
    const password = accounts.temporaryPassword();
    if (account.upgraded) {
      await getAuth().updateUser(account.uid, { password });
      await getAuth().revokeRefreshTokens(account.uid);
    } else {
      await linkLogin(accountId, password, account);
    }
    await pulse.collection("serverState").doc(`claim-${accountId}`).delete();
    return { password };
  },

  async remove({ accountId }) {
    await removeLogin(accountId, await readAccount(accountId));
    return { ok: true };
  },

  async merge({ from, into }) {
    if (from === into) throw new HttpsError("invalid-argument", "Choose two different accounts.");
    const [fromAccount, intoAccount] = await Promise.all([readAccount(from), readAccount(into)]);
    let changed = 0;
    for (const name of ["userPosts", "officialInteractions"]) {
      const snapshot = await pulse.collection(name).get();
      for (const item of snapshot.docs) {
        // Each post is updated in its own transaction so new reactions are never lost.
        const touched = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(item.ref);
          const updates = accounts.mergedFields(current.data(), from, into, intoAccount.username || into);
          if (updates) transaction.update(item.ref, updates);
          return Boolean(updates);
        });
        if (touched) changed += 1;
      }
    }
    await removeLogin(from, fromAccount);
    return { changed };
  },
};

exports.pulseAdmin = onCall(async (request) => {
  if (!(await isLeagueAdmin(request.auth))) {
    throw new HttpsError("permission-denied", "A league admin account is required.");
  }
  const { action, ...input } = request.data || {};
  if (!Object.hasOwn(adminActions, action)) throw new HttpsError("invalid-argument", "Unknown admin action.");
  return adminActions[action](input);
});

// ---------- Live Match Centre ----------

exports.publishLiveMatchUpdate = onCall(async (request) => {
  if (!hasMatchAdminClaim(request.auth) && !(await isLeagueAdmin(request.auth))) {
    throw new HttpsError("permission-denied", "A verified LSL match-admin account is required.");
  }

  let update;
  try {
    update = sanitizeLiveMatchUpdate(request.data || {});
  } catch (error) {
    throw new HttpsError("invalid-argument", error.message || "The match update is invalid.");
  }

  const documentId = `${update.season}_${update.matchId.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "match"}`;
  const matchRef = db.collection("liveMatchCentre").doc(documentId);
  const event = update.event
    ? { ...update.event, id: randomUUID(), createdAtMs: Date.now() }
    : null;

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(matchRef);
    const previous = snapshot.exists ? snapshot.data() || {} : {};
    const events = Array.isArray(previous.events) ? previous.events : [];
    transaction.set(matchRef, {
      season: update.season,
      matchId: update.matchId,
      status: update.status,
      score: update.score || previous.score || null,
      events: event ? [...events, event].slice(-100) : events.slice(-100),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { ok: true, documentId };
});
