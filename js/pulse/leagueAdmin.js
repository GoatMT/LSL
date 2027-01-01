import { loginEmail, usernameKey } from "./pulseAccounts.js?v=202701011559";
import { ADMIN_APP_NAME, firebaseConfigured, firebaseService } from "./firebaseClient.js?v=202701011559";

// League admin sign-in, shared by admin.html and the Live Match Centre.
// A login is an admin only when the project owner has created
// pulseAdmins/{their uid} in the Firebase console, or assigned the older
// lslMatchAdmin claim. The server checks the same thing on every action, so
// changing this file cannot grant access.
//
// The owner is the login behind the GoatMT Pulse account. firestore.rules checks the
// same profile (isOwner), so only that login can ask for an emergency alert.
const OWNER_ACCOUNT = "goatmt";

export async function createLeagueAdminClient({ onAuthChange, ownerMayEnter = false } = {}) {
  if (!firebaseConfigured()) return null;
  const [{ sdk: authSdk, service: auth }, { sdk: fs, service: db }, { sdk: functionsSdk, service: functions }] = await Promise.all([
    firebaseService("auth", ADMIN_APP_NAME),
    firebaseService("firestore", ADMIN_APP_NAME),
    firebaseService("functions", ADMIN_APP_NAME),
  ]);

  async function isAdmin(user) {
    const token = await authSdk.getIdTokenResult(user, true);
    if (token.claims.lslMatchAdmin === true) return true;
    return (await fs.getDoc(fs.doc(db, "pulseAdmins", user.uid))).exists();
  }

  const isOwner = async (user) => (await fs.getDoc(fs.doc(db, "lslPulse", "main", "profiles", OWNER_ACCOUNT))).data()?.uid === user.uid;

  const stopAuth = authSdk.onAuthStateChanged(auth, async (user) => {
    if (!user) {
      onAuthChange?.({ user: null, isAdmin: false });
      return;
    }
    try {
      const [admin, owner] = await Promise.all([isAdmin(user), ownerMayEnter ? isOwner(user) : false]);
      if (admin || owner) {
        onAuthChange?.({ user: { email: owner ? "GoatMT" : user.email || "Admin account" }, isAdmin: admin, isOwner: owner });
        return;
      }
      await authSdk.signOut(auth);
      onAuthChange?.({ user: null, isAdmin: false, unauthorized: true });
    } catch (error) {
      onAuthChange?.({ user: null, isAdmin: false, error: error.message });
    }
  });

  return {
    fs,
    db,
    // Takes an email, or a Pulse username.
    async signIn(name, password) {
      const email = name.includes("@") ? name.trim() : await loginEmail(usernameKey(name));
      return authSdk.signInWithEmailAndPassword(auth, email, password);
    },
    signOut: () => authSdk.signOut(auth),
    async call(name, payload) {
      return (await functionsSdk.httpsCallable(functions, name)(payload)).data;
    },
    dispose: stopAuth,
  };
}
