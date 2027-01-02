import { createLeagueAdminClient } from "./leagueAdmin.js?v=202701020314";

// Live score overlays. Anyone may read them; only the publishLiveMatchUpdate
// Cloud Function writes them, after checking the signed-in account is a league
// admin (the lslMatchAdmin claim or a pulseAdmins entry).
export async function createLiveMatchCentreClient({ onUpdates, onStatus, onAuthChange } = {}) {
  try {
    const admin = await createLeagueAdminClient({ onAuthChange });
    if (!admin) {
      onStatus?.("Firebase live sync is not configured.");
      return null;
    }
    const { fs, db } = admin;
    const unsubscribeUpdates = fs.onSnapshot(
      fs.query(fs.collection(db, "liveMatchCentre")),
      { includeMetadataChanges: true },
      (snapshot) => {
        onUpdates?.(snapshot.docs.map((document) => {
          const data = document.data() || {};
          return {
            ...data,
            documentId: document.id,
            updatedAtMs: data.updatedAt?.toMillis?.() || Number(data.updatedAtMs) || 0,
          };
        }));
        onStatus?.(snapshot.metadata.fromCache ? "Showing cached live updates; reconnecting..." : "");
      },
      (error) => onStatus?.(`Live score sync unavailable: ${error.message}`)
    );

    return {
      signIn: admin.signIn,
      signOut: admin.signOut,
      publish: (update) => admin.call("publishLiveMatchUpdate", update),
      dispose() {
        unsubscribeUpdates();
        admin.dispose();
      },
    };
  } catch (error) {
    console.error("Could not initialize LSL live match sync", error);
    onStatus?.(`Live score sync unavailable: ${error.message}`);
    return null;
  }
}
