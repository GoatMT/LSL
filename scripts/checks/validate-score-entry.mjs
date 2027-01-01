import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { addGame, applyBracketResult, applyResult, fileText } from "../../js/models/scoreEdits.js?v=20270101-season1";

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");
const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const resultOf = (match) => ({
  homeScore: match.homeScore,
  awayScore: match.awayScore,
  penalties: match.penalties || null,
  scorers: toList(match.scorers),
  assists: toList(match.assists),
  notes: toList(match.notes),
});

// Saving a game without changing anything must leave the file byte for byte the same.
let checked = 0;
for (const year of ["2024", "2025", "2026"]) {
  for (const division of ["seniors", "juniors"]) {
    const text = await read(`data/${year}/${division}/matches.json`);
    const file = JSON.parse(text);
    assert.equal(fileText(file), text, `${year} ${division} keeps its formatting`);
    for (const match of toList(file.matches)) {
      if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) continue;
      if (match.stage === "playoffs" && match.homeScore === match.awayScore && !match.penalties) continue;
      assert.ok(fileText(applyResult(file, match.id, resultOf(match))) === text, `${match.id} is unchanged by an unchanged save`);
      checked += 1;
    }
  }
}

const file = JSON.parse(await read("data/2026/seniors/matches.json"));
const semi = file.matches.find((match) => match.id === "2026-seniors-playoffs-sf2");
const flipped = { ...resultOf(semi), homeScore: 5, awayScore: 1 };
const next = applyResult(file, semi.id, flipped);
assert.equal(next.matches.find((match) => match.id === semi.id).winnerId, semi.homeTeamId, "the winner follows the score");
assert.deepEqual(next.matches.filter((match) => match.id !== semi.id), file.matches.filter((match) => match.id !== semi.id), "other games are untouched");

const playoffs = JSON.parse(await read("data/2026/seniors/playoffs.json"));
assert.equal(applyBracketResult(playoffs, semi, flipped).rounds[1].matches[1].homeScore, 5, "the bracket gets the same score");
assert.equal(fileText(applyBracketResult(playoffs, semi, resultOf(semi))), fileText(playoffs), "the bracket already matches semifinal 2");
assert.equal(applyBracketResult(playoffs, { homeTeamId: "nobody", awayTeamId: "no-one" }, flipped), null, "an unknown bracket game is not guessed");

const blank = JSON.parse(await read("data/2027/matches.json"));
const added = addGame(blank, { season: "2027", division: "Seniors", week: 1, date: "2027-06-12", time: "", homeTeamId: "a", awayTeamId: "b" });
assert.equal(added.game.id, "2027-seniors-week-1-game-1");
assert.equal(added.file.matches.length, 1);

console.log(`Score entry checks passed: ${checked} recorded games survive an unchanged save, winners and the bracket follow the score, and new games get their own ID.`);
