// Copied by scripts/copy-to-functions.mjs. Edit js/models/funFactData.js instead.
import { SITE } from "../core/config.js";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js";
import { arrangeFacts, buildFunFacts, factForSlot, slotStart } from "./funFacts.js";

// Used by the card on LSL Pulse and by the alert sender (functions/funFactAlerts.js),
// so both always pick the same fact.
const SEASONS = ["2024", "2025", "2026"];

export async function loadFactData() {
  const [seasons, moves] = await Promise.all([
    loadAllSeasons(SEASONS, ["teams", "players", "matches", "standings", "playoffs", "awards", "tournament"]),
    loadJSON(`${SITE.dataPath}/shared/transactions.json`),
  ]);
  // One missing file would change the order of the facts.
  const complete = Boolean(moves) && seasons.every((season) => season.teams.length && season.matches.length && season.awards.awards.length && season.tournament);
  return { seasons, transactions: moves?.transactions || [], complete };
}

// Rebuilt for each slot, because some facts count days.
export function factsAtSlot({ seasons, transactions }, slot) {
  return arrangeFacts(buildFunFacts({ seasons, transactions, now: new Date(slotStart(slot)) }));
}

export const factAtSlot = (data, slot) => factForSlot(factsAtSlot(data, slot), slot);
