import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildTeamCodeMap, formatTeamLabel, teamCodeForTeam } from "../js/teamNames.js";

const root = process.cwd();
const seasons = [];
for (const year of ["2024", "2025", "2026"]) {
  for (const division of ["seniors", "juniors"]) {
    let file;
    try {
      file = await readFile(resolve(root, `data/${year}/${division}/teams.json`), "utf8");
    } catch {
      continue;
    }
    const source = JSON.parse(file);
    seasons.push({ year, teams: Array.isArray(source.teams) ? source.teams : source });
  }
}

assert.ok(seasons.length > 0, "Expected real LSL team sources");
const codes = buildTeamCodeMap(seasons);
let teamCount = 0;
for (const season of seasons) {
  for (const team of season.teams) {
    teamCount += 1;
    const code = teamCodeForTeam(team);
    assert.match(code, /^[A-Z0-9]{3}$/, `${team.name} must display a three-character code`);
    assert.equal(formatTeamLabel(codes, team.id, team.name), `${team.name} (${code})`);
  }
}

assert.equal(teamCodeForTeam({ id: "gangat-warriors", name: "Gangat Warriors", shortName: "GW" }), "GNG");
assert.equal(formatTeamLabel(codes, null, "Team TBA"), "Team TBA");

const allTime = await readFile(resolve(root, "js/allTime.js"), "utf8");
const records = await readFile(resolve(root, "js/records.js"), "utf8");
const teamCard = await readFile(resolve(root, "components/teamCard.js"), "utf8");
const teamsPage = await readFile(resolve(root, "teams.html"), "utf8");
const allTimePage = await readFile(resolve(root, "all-time.html"), "utf8");
const recordsPage = await readFile(resolve(root, "records.html"), "utf8");
assert.match(allTime, /formatTeamLabel\(teamCodeMap, team\.id, team\.name\)/);
assert.match(allTime, /function teamsLabel\(teams = \[\]\)[\s\S]*?teamCodeFor\(teamCodeMap, null, team\)/);
assert.match(records, /function teamDisplay[\s\S]*formatTeamLabel\(teamCodeMap/);
assert.match(records, /function teamLink[\s\S]*formatTeamLabel\(teamCodeMap/);
assert.match(records, /label: "Champion"[\s\S]*formatTeamLabel\(teamCodeMap/);
assert.match(teamCard, /teamCodeForTeam\(team\)/);
assert.match(teamsPage, /class="teams-page"/);
assert.match(teamsPage, /teams\.js\?v=20261205-teamlabels1/);
assert.match(allTimePage, /allTime\.js\?v=20261226-teamcodes1/);
assert.match(recordsPage, /records\.js\?v=20261205-teamlabels1/);

console.log(`Team labels passed: ${teamCount} real team rows use Full Name (ABC), including the Gangat Warriors legacy override.`);
