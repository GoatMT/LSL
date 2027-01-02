import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
globalThis.document = { scripts: [] };
globalThis.fetch = async (request) => {
  const relativePath = String(request).replace(/^\.\//, "").replaceAll("/", "\\");
  try {
    const body = await readFile(resolve(siteRoot, relativePath), "utf8");
    return { ok: true, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, statusText: "Not Found" };
  }
};

const { loadAllSeasons } = await import("../../js/core/dataLoader.js");
const { calculateStandings, computePlayerStats } = await import("../../js/core/leagueEngine.js");
const { findOnThisWeekHighlight } = await import("../../js/models/onThisWeek.js");
const { homeLeaderRows, renderHomeContent } = await import("../../js/pages/home.js");
const seasons = await loadAllSeasons(["2024", "2025", "2026"], ["teams", "players", "matches", "standings", "playoffs", "awards"]);
const current = seasons.find((season) => season.year === "2026");
const goals = homeLeaderRows(current, { key: "goals", valueKey: "goals" }, seasons);
const goalies = homeLeaderRows(current, { key: "goalies", valueKey: "wins" }, seasons);
const rookies = homeLeaderRows(current, { key: "rookies", valueKey: "goals" }, seasons);
const priorPlayers = new Set(seasons.filter((season) => Number(season.year) < 2026)
  .flatMap((season) => computePlayerStats(season, { stage: "all" }))
  .filter((player) => player.gamesPlayed > 0)
  .map((player) => player.id));

assert.ok(goals.length > 0, "2026 player goals tab has leaders");
assert.ok(goalies.length > 0, "2026 goalkeeper tab has leaders");
assert.ok(goalies.every((player) => /goal\s*keeper|goalie|\bgk\b/i.test(player.position)), "goalkeeper tab contains goalkeepers only");
assert.ok(goalies.every((player, index) => index === 0 || goalies[index - 1].wins >= player.wins), "goalkeepers are ordered by wins");
assert.ok(rookies.length > 0, "2026 first-season tab has leaders");
assert.ok(rookies.every((player) => !priorPlayers.has(player.id)), "rookies have no recorded prior LSL appearances");
assert.ok(goals.length <= 10 && goalies.length <= 10 && rookies.length <= 10, "each tab is capped at the top ten");

const home = renderHomeContent(current, seasons);
const indexHtml = await readFile(resolve(siteRoot, "index.html"), "utf8");
const serviceWorker = await readFile(resolve(siteRoot, "service-worker.js"), "utf8");
const leaderCategories = [...home.matchAll(/data-home-leader-stat="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(leaderCategories, ["goals", "goalies", "rookies"]);
const homeOrder = [
  home.indexOf('class="champion-ticker"'),
  home.indexOf("2027 Expected Dates"),
  home.indexOf("home-leaders-panel"),
  ...(findOnThisWeekHighlight(seasons) ? [home.indexOf("On This Week")] : []),
  home.indexOf("Try Lantern Rush"),
  home.indexOf('id="history"'),
];
assert.ok(homeOrder.every((position) => position >= 0), "homepage contains the approved content sequence");
assert.deepEqual(homeOrder, [...homeOrder].sort((a, b) => a - b), "homepage sections follow the requested order");
if (!findOnThisWeekHighlight(seasons)) assert.doesNotMatch(home, /On This Week/);
assert.match(home, /EM Haulers FC wins the 2026 LSL title/, "the ticker names the champions");
assert.match(home, /EM Haulers FC 2-1 Leeward Lions/, "the ticker shows the recorded final score");
assert.doesNotMatch(home, /champion-banner/, "the large champion banner is gone");
assert.doesNotMatch(home, /class="hero"|hero-logo-card/, "the duplicate home hero and logo are removed");
assert.match(home, /Best regular-season team/, "history includes the regular-season table leader");
assert.match(home, /class="rush-logo" src="\.\/Logos\/LanternRush\.webp"/);
assert.deepEqual([...home.matchAll(/class="honours-year">\s*<h3>(\d{4})<\/h3>/g)].map(match => match[1]),
  ["2026", "2025", "2024"], "champion seasons appear newest first");
for (const season of seasons) {
  const leader = calculateStandings(season, { division: "Seniors" }).find((row) => row.gp > 0 && row.pendingScores === 0);
  if (leader) assert.ok(home.includes(leader.team.name), `${season.year} regular-season leader is derived from recorded results`);
}
const weekArchive = [{ year: "2025", matches: [
  { id: "in-week", date: "2025-07-06", homeScore: 2, awayScore: 1 },
  { id: "out-of-week", date: "2025-07-05", homeScore: 4, awayScore: 0 },
] }];
assert.equal(findOnThisWeekHighlight(weekArchive, new Date(2026, 6, 10)).id, "in-week", "On This Week finds a completed result in the same calendar week");
assert.equal(findOnThisWeekHighlight(weekArchive, new Date(2026, 6, 17)), null, "On This Week does not pull a result from a different calendar week");
assert.doesNotMatch(home, /score-ticker-bar|Extremely Important News|Crazy Stats &amp; Records/);
assert.match(indexHtml, /home-facts\.css\?v=[\w.-]+/, "the expected dates component stylesheet is loaded");
assert.match(serviceWorker, /\.\/css\/pages\/home-facts\.css/, "the expected dates stylesheet is available to the offline app shell");

console.log(`2026 leaders verified: ${goals.length} scorers, ${goalies.length} goalkeepers, ${rookies.length} first-season players.`);
