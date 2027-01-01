// Overall ratings must treat everybody the same. Run: node scripts/checks/validate-overalls.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
globalThis.fetch = async (request) => {
  try {
    const body = await readFile(resolve(root, String(request).replace(/^\.\//, "").replace(/\?.*$/, "")), "utf8");
    return { ok: true, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, statusText: "Not Found" };
  }
};

const { loadAllSeasons } = await import("../../js/core/dataLoader.js");
const { computeCombinedPlayerStats, playersWithOVR, playerOVR, ratingDetails } = await import("../../js/core/leagueEngine.js");
const { AVERAGE_RATING, ROLES, roleOf } = await import("../../js/models/overallRating.js");

const files = ["teams", "players", "matches", "awards", "playoffs"];
const seasons = await loadAllSeasons(["2024", "2025", "2026"], files);
const career = (data = seasons) => computeCombinedPlayerStats(data, { stage: "all" });
const rate = (data) => new Map(playersWithOVR(career(data)).map((player) => [player.id, player.ovr]));
const players = career();
const ratings = rate();
const average = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;

for (const { label, weights } of Object.values(ROLES)) assert.equal(weights.scoring + weights.defending + weights.results, 100, `${label} weights add up to 100`);
for (const player of players) {
  const rating = ratings.get(player.id);
  if (player.gamesPlayed) assert.ok(Number.isInteger(rating) && rating >= 45 && rating <= 99, `${player.id} has a rating from 45 to 99`);
  else assert.equal(rating, null, `${player.id} has not played, so there is no rating`);
}
assert.equal(playerOVR({ id: "new", position: "Striker", gamesPlayed: 0 }, players), null, "a new player is not given a made-up rating");

// Same average and a real chance at the top, for every position and division.
const groups = {};
for (const player of players.filter((item) => item.gamesPlayed)) {
  const divisions = new Set(Object.keys(player.ratingTallies).map((key) => key.split(":")[0]));
  for (const name of [roleOf(player.position), divisions.size > 1 ? "both divisions" : [...divisions][0]]) (groups[name] ||= []).push(ratings.get(player.id));
}
for (const [name, list] of Object.entries(groups)) {
  assert.ok(Math.abs(average(list) - AVERAGE_RATING) <= 2.5, `${name} average ${average(list).toFixed(1)} is close to ${AVERAGE_RATING}`);
  if (list.length >= 10) assert.ok(Math.max(...list) >= 78, `${name} can reach the top (best ${Math.max(...list)})`);
}

// Names, team names and awards change nothing.
const hidden = structuredClone(seasons);
hidden.forEach((season) => {
  season.awards = { awards: [] };
  season.players?.forEach((player, index) => { player.name = `Player ${index}`; player.ovrOverride = 99; player.achievements = []; });
  season.teams?.forEach((team, index) => {
    team.name = `Team ${index}`;
    team.roster?.forEach((player, place) => { player.name = `Player ${place}`; player.ovrOverride = 99; player.achievements = []; });
  });
});
const without = rate(hidden);
ratings.forEach((rating, id) => assert.equal(without.get(id), rating, `${id} keeps the same rating without names, awards or a set number`));

// Better numbers never lower a rating.
for (const player of players) {
  for (const part of ["scoring", "defending", "results"]) {
    const better = structuredClone(player);
    Object.values(better.ratingTallies).forEach((tally) => { tally[part] = part === "defending" ? Math.max(0, tally[part] - 0.5) : tally[part] + 0.5; });
    assert.ok(playerOVR(better, players.map((item) => (item === player ? better : item))) >= ratings.get(player.id), `${player.id} does not drop after better ${part}`);
  }
}

// Same games, same goals, same position: same rating.
const twins = new Map();
for (const player of players.filter((item) => item.gamesPlayed)) {
  const key = JSON.stringify(Object.entries(player.ratingTallies).sort().map(([name, tally]) => [name, Object.values(tally).map((value) => value.toFixed(6))]));
  if (twins.has(key)) assert.equal(ratings.get(player.id), twins.get(key), `${player.id} matches players with identical numbers`);
  twins.set(key, ratings.get(player.id));
}

// Filtering a list must not change anyone's rating.
const defenders = players.filter((player) => roleOf(player.position) === "defender");
playersWithOVR(defenders, players).forEach((player) => assert.equal(player.ovr, ratings.get(player.id), `${player.id} keeps the same rating in a filtered list`));
assert.ok(players.every((player) => !player.gamesPlayed || ratingDetails(player, players).parts.length >= 2), "every rating can be explained");

console.log(`Overall checks passed: ${players.length} players. Averages: ${Object.entries(groups).map(([name, list]) => `${name} ${average(list).toFixed(1)}`).join(", ")}.`);
