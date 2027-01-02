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
const { computeCombinedPlayerStats, computePlayerStats, playersWithOVR, playerOVR, ratingDetails } = await import("../../js/core/leagueEngine.js");
const { ROLES, roleOf, addResults, emptyTally } = await import("../../js/models/overallRating.js");
const { renderRatingGuide } = await import("../../components/ratingGuide.js");
const guide = renderRatingGuide(true);
assert.match(guide, /id="how-overalls-work" open/);
for (const weight of Object.values(ROLES.all.weights)) assert.ok(guide.includes(`>${weight}%<`));

const files = ["teams", "players", "matches", "awards", "playoffs"];
const seasons = await loadAllSeasons(["2024", "2025", "2026"], files);
const career = (data = seasons) => computeCombinedPlayerStats(data, { stage: "all" });
const rate = (data) => new Map(playersWithOVR(career(data)).map((player) => [player.id, player.ovr]));
const players = career();
const ratings = rate();
for (const { label, weights } of Object.values(ROLES)) {
  assert.equal(weights.scoring + weights.defending + weights.results + weights.championships, 100, `${label} weights add up to 100`);
  assert.deepEqual(weights, { scoring: 45, defending: 20, results: 30, championships: 5 }, `${label} uses the same OVR weights as every other position`);
}
for (const player of players) {
  const rating = ratings.get(player.id);
  if (player.gamesPlayed) {
    assert.ok(Number.isInteger(rating) && rating >= 0 && rating <= 99, `${player.id} has a rating from 0 to 99`);
    if (player.gamesPlayed < 10 || player.goals / player.gamesPlayed <= 0.75) assert.ok(rating < 90, `${player.id} needs 10 games and more than 0.75 GPG before reaching 90 OVR`);
  } else assert.equal(rating, null, `${player.id} has not played, so there is no rating`);
}
assert.equal(playerOVR({ id: "new", position: "Striker", gamesPlayed: 0 }, players), null, "a new player is not given a made-up rating");
const winRateTally = addResults(emptyTally(), { wins: 2, ties: 1, losses: 1 });
assert.equal(winRateTally.results / winRateTally.resultsGames, 0.5, "results use wins divided by all completed games");
// The 2024 and 2025 Seniors brackets put the third-place game after the title game.
const winningTeams = {
  2024: ["shifa-pharmacy-fc"],
  2025: ["umer-memon-fc-2025", "dhahabiya-strikers"],
  2026: ["em-haulers-fc"],
};
const careerTitles = new Map();
for (const season of seasons) {
  const expected = new Set(winningTeams[season.year].flatMap((teamId) => {
    const team = season.teams.find((item) => item.id === teamId);
    assert.ok(team?.roster.length, `${season.year}: missing champion roster for ${teamId}`);
    return team.roster.map((player) => player.id);
  }));
  const credited = (data) => new Set(computePlayerStats(data).filter((p) => p.ratingTally.championships).map((p) => p.id));
  assert.deepEqual(credited(season), expected, `${season.year}: only the championship rosters get credit`);
  expected.forEach((id) => careerTitles.set(id, (careerTitles.get(id) || 0) + 1));
}
for (const player of players) {
  assert.equal(player.ratingTallies["All:all"].championships, careerTitles.get(player.id) || 0, player.name);
}
const unfinished = structuredClone(seasons[0]);
delete unfinished.playoffs.champion;
unfinished.playoffs.rounds = unfinished.playoffs.rounds.filter((round) => round.name !== "Finals");
assert.ok(computePlayerStats(unfinished).every((p) => !p.ratingTally.championships), "a semifinal never awards a title");
assert.ok(players.filter((player) => player.gamesPlayed).every((player) => ratingDetails(player, players).parts.find((part) => part.part === "championships")?.weight === 5), "championships use the same 5 percent weight for everyone");

// Every player, position, and division shares one comparison pool.
assert.ok(players.filter((item) => item.gamesPlayed).every((player) => Object.keys(player.ratingTallies).every((key) => key === "All:all")), "all players use one league-wide comparison group");
assert.ok(players.some((player) => player.gamesPlayed >= 10 && ratings.get(player.id) >= 90), "eligible players can reach 90+");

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
  for (const part of ["scoring", "defending", "results", "championships"]) {
    const better = structuredClone(player);
    Object.values(better.ratingTallies).forEach((tally) => {
      const key = part === "defending" ? part : part;
      tally[key] = part === "defending" ? Math.max(0, tally[key] - 0.5) : tally[key] + 0.5;
    });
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

console.log(`Overall checks passed: ${players.length} players share one comparison pool and one set of category weights.`);
