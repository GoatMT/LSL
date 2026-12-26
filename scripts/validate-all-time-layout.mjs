import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile("all-time.html", "utf8");
const moduleSource = await readFile("js/allTime.js", "utf8");
const styles = await readFile("css/all-time.css", "utf8");
const worker = await readFile("service-worker.js", "utf8");

assert.match(page, /all-time\.css\?v=20261226-final2/);
assert.match(page, /allTime\.js\?v=20261226-teamcodes1/);
assert.match(moduleSource, /class="all-time-filter-stage"/);
assert.match(moduleSource, /\$\{currentFilterPills\(\)\}\s*<\/div>/);
assert.match(styles, /all-time-filter-bar > div:not\(\.all-time-current-row\)[\s\S]*?background:\s*var\(--ls-deep\)[\s\S]*?border:\s*1px solid var\(--gold\)/);
assert.match(styles, /all-time-filter-bar \.all-time-toggle button[\s\S]*?min-height:\s*50px/);
assert.match(styles, /all-time-filter-bar > \.all-time-current-row[\s\S]*?grid-column:\s*1\s*\/\s*-1/);
assert.match(styles, /all-time-section:not\(\.is-hidden\)[\s\S]*?padding:\s*22px[\s\S]*?border:\s*1px solid var\(--gold\)[\s\S]*?background:\s*var\(--ls-canvas\)/);
assert.match(styles, /@media \(max-width:\s*760px\)/);
assert.doesNotMatch(moduleSource, /Open LSL Records/);
assert.match(moduleSource, /function teamsLabel\(teams = \[\]\)[\s\S]*?teamCodeFor\(teamCodeMap, null, team\)/);
assert.match(moduleSource, /formatTeamLabel\(teamCodeMap, team\.id, team\.name\)/);
assert.match(worker, /lsl-cache-v180/);
assert.match(worker, /\.\/all-time\.html/);
assert.match(worker, /\.\/css\/all-time\.css\?v=20261226-final2/);
assert.match(worker, /\.\/js\/allTime\.js\?v=20261226-teamcodes1/);

console.log("All Time layout checks passed: roomier controls, framed filter groups, compact in-filter summary, bordered leaderboard, mobile rules, and cache entries.");
