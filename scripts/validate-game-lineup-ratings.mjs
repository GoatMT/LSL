import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("../", import.meta.url));
const { confirmedLineup, renderMatchLineupsAndRatings } = await import("../components/matchLineupRatings.js");
const emptyMatch = { id: "empty-match", lineups: [] };
const emptyHtml = renderMatchLineupsAndRatings(emptyMatch, { id: "home", name: "Home FC" }, { id: "away", name: "Away FC" });
assert.match(emptyHtml, /Formations &amp; Player Ratings/);
assert.equal((emptyHtml.match(/No confirmed match lineup/g) || []).length, 2);
assert.match(emptyHtml, /N\/R/);

const slots = ["GK", "LB", "RB", "LM", "CM", "RM", "ST"];
const lineup = {
  teamId: "home",
  status: "confirmed",
  formation: "2-3-1",
  source: "Official match sheet",
  confirmedAt: "2026-06-13",
  players: slots.map((slot, index) => ({ playerId: `player-${index}`, name: `Player ${index + 1}`, slot, ...(index ? { rating: 6.4 + index / 10 } : {}) })),
};
const ratedMatch = { id: "rated-match", lineups: [lineup] };
const resolved = confirmedLineup(ratedMatch, "home");
assert.ok(resolved, "only sourced, confirmed seven-player formations are accepted");
assert.equal(resolved.players.length, 7);
assert.equal(resolved.players[0].rating, null, "an omitted rating stays unrecorded");
assert.equal(resolved.players[1].rating, 6.5);
const ratedHtml = renderMatchLineupsAndRatings(ratedMatch, { id: "home", name: "Home FC" }, { id: "away", name: "Away FC" });
assert.match(ratedHtml, /Official match sheet/);
assert.match(ratedHtml, /6\.5/);
assert.match(ratedHtml, /Rating not recorded/);

for (const invalid of [
  { ...lineup, status: "draft" },
  { ...lineup, source: "" },
  { ...lineup, confirmedAt: "unknown" },
  { ...lineup, formation: "4-2-1" },
  { ...lineup, players: lineup.players.slice(0, 6) },
]) {
  assert.equal(confirmedLineup({ lineups: [invalid] }, "home"), null, "unconfirmed or structurally invalid lineup is withheld");
}
const outOfRange = { ...lineup, players: lineup.players.map((player, index) => index ? player : { ...player, rating: 12 }) };
assert.equal(confirmedLineup({ lineups: [outOfRange] }, "home").players[0].rating, null, "out-of-range rating is shown as not recorded");

const gamePage = await readFile(resolve(siteRoot, "game.html"), "utf8");
const gameController = await readFile(resolve(siteRoot, "js/game.js"), "utf8");
const stylesheet = await readFile(resolve(siteRoot, "css/game-enhancements.css"), "utf8");
const serviceWorker = await readFile(resolve(siteRoot, "service-worker.js"), "utf8");
assert.match(gameController, /renderMatchLineupsAndRatings\(match, home, away\)/);
assert.match(gamePage, /game\.js\?v=20261231-modern1/);
assert.match(gamePage, /game-enhancements\.css\?v=2027-lineup-ratings1/);
assert.match(stylesheet, /@media \(max-width: 700px\)/);
assert.match(stylesheet, /prefers-reduced-motion/);
assert.match(serviceWorker, /lsl-cache-v186/);
assert.match(serviceWorker, /matchLineupRatings\.js\?v=2027-lineup-ratings1/);

console.log("Game formation and rating checks passed: confirmed-only seven-player boards, sourced ratings, missing-data states, responsive styling, and normal-reload cache wiring.");
