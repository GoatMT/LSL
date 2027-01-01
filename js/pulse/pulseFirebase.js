import { firebaseConfigured, firebaseService } from "./firebaseClient.js?v=202701011559";
import { loginEmail, usernameKey, visitorError } from "./pulseAccounts.js?v=202701011559";

// Data layer for LSL Pulse. Sign-in is Firebase Authentication; who may write
// what is decided by firestore.rules, not by this file.
//
//   lslPulse/main/profiles/{accountId}   public name and photo
//   lslPulse/main/members/{uid}          private link from a login to its account
//   lslPulse/main/userPosts/{postId}     posts, reactions and comments
//   lslPulse/main/officialPosts          league posts published by a reporter
//   lslPulse/main/officialInteractions   likes and comments on league posts
//   pulseReporters/{uid}                 who may publish league posts (set in the Firebase console)
//   lslPulse/main/accounts               old PIN accounts, readable by the server only

const list = (value) => (Array.isArray(value) ? value : []);

function readInteraction(snapshot) {
  const data = snapshot.data() || {};
  return {
    id: snapshot.id,
    likesBy: list(data.likesBy),
    dislikesBy: list(data.dislikesBy),
    repostsBy: list(data.repostsBy),
    replies: list(data.replies),
  };
}

function readPost(snapshot) {
  const data = snapshot.data() || {};
  return {
    ...readInteraction(snapshot),
    type: "user",
    author: data.author || "LSL User",
    badge: data.badge || "User Pulse",
    date: data.date || "Date TBA",
    title: data.title || "",
    body: data.body || "",
    imageDataUrl: data.imageDataUrl || "",
    accountId: data.accountId || "",
    createdAtMs: Number(data.createdAtMs) || 0,
  };
}

function readOfficialPost(snapshot) {
  const data = snapshot.data() || {};
  return {
    id: snapshot.id,
    type: "league",
    author: "LSL Official",
    accountId: data.accountId || "",
    reporter: data.reporter || "",
    date: data.date || "",
    title: data.title || "",
    body: data.body || "",
    imageDataUrl: data.imageDataUrl || "",
    createdAtMs: Number(data.createdAtMs) || 0,
  };
}

function readProfile(snapshot) {
  const data = snapshot.data() || {};
  return { id: snapshot.id, username: data.username || snapshot.id, avatarDataUrl: data.avatarDataUrl || "" };
}

async function openPulse() {
  const { sdk: fs, service: db } = await firebaseService("firestore");
  const root = fs.doc(db, "lslPulse", "main");
  const at = (name) => fs.collection(root, name);
  return { fs, db, posts: at("userPosts"), officialPosts: at("officialPosts"), official: at("officialInteractions"), profiles: at("profiles"), members: at("members") };
}

export async function createPulseCloudStore({ onUserPosts, onOfficialPosts, onOfficialInteractions, onAccount, onStatus } = {}) {
  if (!firebaseConfigured()) {
    onStatus?.("Pulse is not connected.");
    return null;
  }

  try {
    const [pulse, { sdk: authSdk, service: auth }] = await Promise.all([openPulse(), firebaseService("auth")]);
    const { fs, db } = pulse;
    const reportSync = () => onStatus?.("Live updates paused. Reconnecting...");

    const stopPosts = fs.onSnapshot(
      fs.query(pulse.posts, fs.orderBy("createdAtMs", "desc"), fs.limit(100)),
      (snapshot) => {
        onStatus?.("");
        onUserPosts?.(snapshot.docs.map(readPost));
      },
      reportSync
    );
    const stopOfficial = fs.onSnapshot(
      pulse.official,
      (snapshot) => onOfficialInteractions?.(Object.fromEntries(snapshot.docs.map((item) => [item.id, readInteraction(item)]))),
      reportSync
    );

    // Stays quiet on failure: the older league posts still show.
    const stopOfficialPosts = fs.onSnapshot(
      fs.query(pulse.officialPosts, fs.orderBy("createdAtMs", "desc"), fs.limit(50)),
      (snapshot) => onOfficialPosts?.(snapshot.docs.map(readOfficialPost)),
      (error) => console.warn("League posts could not be read", error)
    );

    // The name a league reporter publishes under, or "" for everyone else.
    async function reporterName(user) {
      try {
        return (await fs.getDoc(fs.doc(db, "pulseReporters", user.uid))).data()?.name || "";
      } catch {
        return "";
      }
    }

    async function readAccount(user) {
      const member = await fs.getDoc(fs.doc(pulse.members, user.uid));
      if (!member.exists()) return null;
      const [profile, reporter] = await Promise.all([fs.getDoc(fs.doc(pulse.profiles, member.data().accountId)), reporterName(user)]);
      return profile.exists() ? { ...readProfile(profile), reporter } : null;
    }

    // While an account is being created, the login exists a moment before its
    // profile does, so the listener waits for the form to finish.
    let busy = false;
    const stopAuth = authSdk.onAuthStateChanged(auth, async (user) => {
      if (busy) return;
      if (!user) {
        onAccount?.(null);
        return;
      }
      try {
        onAccount?.(await readAccount(user));
      } catch {
        reportSync();
      }
    });

    async function finishSignIn(work) {
      busy = true;
      try {
        const account = await work();
        onAccount?.(account);
        return account;
      } finally {
        busy = false;
      }
    }

    async function createProfile(user, username) {
      const key = usernameKey(username);
      const batch = fs.writeBatch(db);
      batch.set(fs.doc(pulse.profiles, key), {
        username: username.trim().replace(/\s+/g, " "),
        usernameKey: key,
        uid: user.uid,
        avatarDataUrl: "",
        createdAtMs: Date.now(),
      });
      batch.set(fs.doc(pulse.members, user.uid), { accountId: key });
      await batch.commit();
      return readAccount(user);
    }

    const collectionFor = (post) => (post.type === "league" ? pulse.official : pulse.posts);

    async function toggleReaction(post, field, accountId) {
      const active = list(post[field]).includes(accountId);
      const change = { [field]: active ? fs.arrayRemove(accountId) : fs.arrayUnion(accountId) };
      await fs.setDoc(fs.doc(collectionFor(post), post.id), change, { merge: true });
    }

    async function toggleReplyLike(post, index, accountId) {
      const ref = fs.doc(collectionFor(post), post.id);
      const expected = list(post.replies)[index];
      if (!expected) return;
      await fs.runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const replies = list(snapshot.data()?.replies);
        const position = expected.id
          ? replies.findIndex((reply) => reply.id === expected.id)
          : replies.findIndex((reply) => reply.accountId === expected.accountId && reply.body === expected.body && reply.date === expected.date);
        if (position < 0) return;
        const likes = list(replies[position].likesBy);
        const next = [...replies];
        next[position] = {
          ...replies[position],
          likesBy: likes.includes(accountId) ? likes.filter((id) => id !== accountId) : [...likes, accountId],
        };
        transaction.update(ref, { replies: next });
      });
    }

    return {
      async signUp(username, password) {
        return finishSignIn(async () => {
          const credential = await authSdk.createUserWithEmailAndPassword(auth, await loginEmail(usernameKey(username)), password);
          try {
            return await createProfile(credential.user, username);
          } catch (error) {
            // Usually an older PIN account already owns this name. Remove the
            // half-made login so the real owner can still upgrade it.
            await authSdk.deleteUser(credential.user).catch(() => authSdk.signOut(auth));
            if (error?.code !== "permission-denied") throw error;
            throw visitorError("That username already belongs to an older Pulse account. If it is yours, choose \"I have a PIN\". Otherwise pick another name.");
          }
        });
      },
      async signIn(username, password) {
        return finishSignIn(async () => {
          const credential = await authSdk.signInWithEmailAndPassword(auth, await loginEmail(usernameKey(username)), password);
          const account = await readAccount(credential.user);
          // Finishes a sign-up that was cut off by a closed tab or lost connection.
          return account || createProfile(credential.user, username);
        });
      },
      async upgradePin(username, pin, password) {
        return finishSignIn(async () => {
          const { sdk, service } = await firebaseService("functions");
          await sdk.httpsCallable(service, "claimPulseAccount")({ username, pin, password });
          const credential = await authSdk.signInWithEmailAndPassword(auth, await loginEmail(usernameKey(username)), password);
          return readAccount(credential.user);
        });
      },
      signOut: () => authSdk.signOut(auth),
      updateAvatar: (accountId, avatarDataUrl) => fs.updateDoc(fs.doc(pulse.profiles, accountId), { avatarDataUrl }),
      createPost: (post) => fs.setDoc(fs.doc(pulse.posts, post.id), post),
      createOfficialPost: (post) => fs.setDoc(fs.doc(pulse.officialPosts, post.id), post),
      deleteOfficialPost: (post) => fs.deleteDoc(fs.doc(pulse.officialPosts, post.id)),
      deletePost: (post) => fs.deleteDoc(fs.doc(pulse.posts, post.id)),
      toggleReaction,
      addReply: (post, reply) => fs.setDoc(fs.doc(collectionFor(post), post.id), { replies: fs.arrayUnion(reply) }, { merge: true }),
      deleteReply: (post, reply) => fs.updateDoc(fs.doc(collectionFor(post), post.id), { replies: fs.arrayRemove(reply) }),
      toggleReplyLike,
      unsubscribe() {
        stopPosts();
        stopOfficial();
        stopOfficialPosts();
        stopAuth();
      },
    };
  } catch (error) {
    console.error("LSL Pulse could not connect", error);
    onStatus?.("Pulse could not connect. Check your internet connection and reload.");
    return null;
  }
}

// One-time read of every post, for a single account's profile page.
export async function fetchAllPulsePosts() {
  const nothing = { userPosts: [], officialPosts: [], officialInteractions: {} };
  if (!firebaseConfigured()) return nothing;
  try {
    const { fs, posts, officialPosts, official } = await openPulse();
    const [postDocs, officialDocs, leagueDocs] = await Promise.all([
      fs.getDocs(fs.query(posts, fs.orderBy("createdAtMs", "desc"))),
      fs.getDocs(official),
      fs.getDocs(officialPosts).catch(() => ({ docs: [] })),
    ]);
    return {
      userPosts: postDocs.docs.map(readPost),
      officialPosts: leagueDocs.docs.map(readOfficialPost),
      officialInteractions: Object.fromEntries(officialDocs.docs.map((item) => [item.id, readInteraction(item)])),
    };
  } catch (error) {
    console.error("Could not load Pulse posts", error);
    return nothing;
  }
}

// Public names and photos, for @mentions and avatars.
export async function fetchAllPulseAccounts() {
  if (!firebaseConfigured()) return [];
  try {
    const { fs, profiles } = await openPulse();
    return (await fs.getDocs(profiles)).docs.map(readProfile);
  } catch (error) {
    console.error("Could not load Pulse accounts", error);
    return [];
  }
}
