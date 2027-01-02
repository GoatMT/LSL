// Recounts the main fun facts straight from the raw files, without the site's own calculations.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
const readJSON = async (path) => JSON.parse(await readFile(resolve(siteRoot, path), "utf8"));
globalThis.document = { scripts: [] };
globalThis.fetch = async (request) => {
  try {
    const body = await readJSON(String(request).replace(/^\.\//, "").split("?")[0]);
    return { ok: true, json: async () => body };
  } catch {
    return { ok: false, status: 404, statusText: "Not Found" };
  }
};

const { loadAllSeasons } = await import("../../js/core/dataLoader.js");
const { arrangeFacts, buildFunFacts, factForSlot, factSlot, slotStart, factAlertDue } = await import("../../js/models/funFacts.js");
const seasons = await loadAllSeasons(["2024", "2025", "2026"]);
const { transactions } = await readJSON("data/shared/transactions.json");
const now = new Date(2027, 0, 1, 12);
const facts = buildFunFacts({ seasons, transactions, now });
const text = (id) => facts.find((fact) => fact.id === id)?.text || "";

// Every fact reads properly and links to a real page.
assert.ok(facts.length >= 96, "the archive has at least 96 days of facts");
assert.equal(new Set(facts.map((fact) => fact.id)).size, facts.length, "fact ids are unique");
assert.equal(new Set(facts.map((fact) => fact.text)).size, facts.length, "no two facts say the same thing");
for (const fact of facts) {
  assert.doesNotMatch(fact.text, /undefined|NaN|null|Infinity|\[object|\.\.|  |Date TBA/, fact.id);
  assert.match(fact.text, /\.$/, fact.id);
  assert.ok(existsSync(resolve(siteRoot, fact.link.href.split("?")[0])), fact.link.href);
}
for (const type of ["Record", "Stats", "Drought", "Streak", "Update", "Award", "Champions", "Player", "Team", "Trade", "Tournament"]) {
  assert.ok(facts.some((fact) => fact.type === type), `${type} facts exist`);
}

// Recount from the raw match files.
const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const aliasFile = await readJSON("data/shared/player-aliases.json");
const aliases = aliasFile.aliases || aliasFile;
const goals = new Map();
const nights = [];
const scored = [];
for (const year of [2024, 2025, 2026]) {
  for (const division of ["seniors", "juniors"]) {
    const file = await readJSON(`data/${year}/${division}/matches.json`);
    for (const match of toList(file.matches)) {
      if (!["regular", "playoffs"].includes(match.stage)) continue;
      for (const scorer of toList(match.scorers)) {
        const id = aliases[scorer.playerId] || scorer.playerId;
        goals.set(id, (goals.get(id) || 0) + Number(scorer.goals || 0));
        nights.push(Number(scorer.goals || 0));
      }
      const penaltyScore = /penalt/i.test(match.status) && match.homeScore !== match.awayScore;
      if (Number.isFinite(match.homeScore) && !penaltyScore && !/default/i.test(match.status)) scored.push(match);
    }
  }
}
const total = scored.reduce((sum, match) => sum + match.homeScore + match.awayScore, 0);
assert.match(text("league-goals"), new RegExp(`scored ${total} recorded goals in ${scored.length} games`));
assert.match(text("career-goals"), new RegExp(`with ${Math.max(...goals.values())} recorded goals`));
for (const [id, number] of goals) {
  if (text(`goals-${id}`)) assert.match(text(`goals-${id}`), new RegExp(` has ${number} recorded`), id);
}
const margin = Math.max(...scored.map((match) => Math.abs(match.homeScore - match.awayScore)));
assert.ok(facts.filter((fact) => fact.id.startsWith("margin-")).every((fact) => fact.text.includes(`by ${margin} goals`)));
const highest = Math.max(...scored.map((match) => match.homeScore + match.awayScore));
assert.ok(facts.some((fact) => fact.id.startsWith("total-") && fact.text.includes(`had ${highest} goals`)));
assert.ok(facts.some((fact) => fact.id.startsWith("night-") && fact.type === "Record" && fact.text.includes(`scored ${Math.max(...nights)} goals`)));
assert.equal(Boolean(text("no-goalless")), !scored.some((match) => match.homeScore + match.awayScore === 0));

// Every award on file is told once, with its own winner's team and year.
const awards = seasons.flatMap((season) => season.awards.awards.map((award) => ({ ...award, year: season.year })));
const told = new Set(["Champion Team", "Best Regular Season Team", "Team MVP", "MVP", "Golden Boot", "Best Goalkeeper", "Coach of the Year"]);
for (const award of awards.filter((item) => told.has(item.category))) {
  const key = `${award.year}-${award.division}-${award.category}-${award.playerId || award.teamId}`;
  assert.ok(text(key).includes(award.year), key);
}

// Dates that have passed drop out, and days count down.
assert.match(text("date-Combine Day Expected"), /143 days away/);
assert.ok(!buildFunFacts({ seasons, transactions, now: new Date(2027, 5, 10) }).some((fact) => fact.type === "Update"));
assert.deepEqual(buildFunFacts({ seasons: [] }), []);

// The same fact stays up until Toronto midnight, even on clock-change days.
const arranged = arrangeFacts(facts);
const start = factSlot(now.getTime());
for (const [iso, hours] of [["2027-01-02T05:00Z", 24], ["2027-03-14T05:00Z", 23], ["2027-11-07T04:00Z", 25]]) {
  const midnight = Date.parse(iso);
  const slot = factSlot(midnight);
  const next = midnight + hours * 3_600_000;
  assert.equal(slotStart(slot), midnight);
  assert.equal(slotStart(slot + 1), next);
  assert.equal(factSlot(next - 1), slot);
  assert.equal(factSlot(next), slot + 1);
  const oldState = { slot: Math.floor(midnight / 900_000) };
  assert.equal(factAlertDue(next - 1, oldState), false, "legacy delivery counts today");
  assert.equal(factAlertDue(next + 9 * 3_600_000, oldState), true);
}
assert.equal(new Set(arranged.map((_, step) => factForSlot(arranged, start + step).id)).size, facts.length);
assert.deepEqual(arrangeFacts([...facts].reverse()).map((fact) => fact.id), arranged.map((fact) => fact.id), "everyone gets the same order");

console.log(`Fun fact checks passed: ${facts.length} facts, one per Toronto day.`);
