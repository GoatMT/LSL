import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const { buildSearchIndex, renderNavbar, searchIndexFor } = await import("../../components/navbar.js");
const projectedPage = renderNavbar("projected.html");
const primary = projectedPage.match(/<div class="nav-group nav-primary-group">([\s\S]*?)<\/div>\s*<div class="nav-group nav-secondary-group">/)?.[1] || "";
const primaryHrefs = [...primary.matchAll(/href="\.\/([^\"]+)"/g)].map((match) => match[1]);
const primaryLabels = [...primary.matchAll(/href="\.\/[^\"]+"[^>]*>([^<]+)<\/a>/g)].map((match) => match[1]);
const menuStart = projectedPage.indexOf("id=\"nav-more-menu\"");
const moreMenu = projectedPage.slice(menuStart);
const [config, styles, components, worker, main] = await Promise.all([
  readFile("js/core/config.js", "utf8"),
  readFile("css/base/site-redesign.css", "utf8"),
  readFile("css/base/components.css", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/core/layout.js", "utf8"),
]);

assert.deepEqual(primaryHrefs, ["index.html", "news.html", "lsl-pulse.html", "season-recap.html", "standings.html", "matches.html", "teams.html", "all-time.html"]);
assert.deepEqual(primaryLabels, ["Home", "News", "LSL Pulse", "Recap", "Standings", "Matches", "Teams", "All-Time Stats"]);
assert.match(projectedPage, /class="nav-dropdown-button nav-more-button[^"]*"[^>]*aria-expanded="false"/);
assert.match(moreMenu, /class="nav-dropdown-menu" role="group" aria-label="More pages" hidden/);
assert.match(moreMenu, /href="\.\/tournament\.html"/);
assert.deepEqual([...moreMenu.matchAll(/class="nav-more-group-title"[^>]*>([^<]+)</g)].map((match) => match[1]), ["League", "Players", "History", "Info"]);
assert.match(moreMenu, /projected\.html/);
assert.match(moreMenu, /free-agents\.html/);
assert.doesNotMatch(moreMenu, /stats-verification|admin\.html|voting\.html|live-match-centre\.html/);
assert.match(projectedPage, /href="\.\/projected\.html" aria-current="page"/);
assert.match(projectedPage, /class="theme-toggle"[^>]*data-theme-toggle[^>]*aria-pressed="true"/);
assert.match(projectedPage, /data-theme-label>Light mode/);
const previousDocument = globalThis.document;
globalThis.document = { documentElement: { dataset: { lslTheme: "dark" } } };
const darkPage = renderNavbar("projected.html");
assert.match(darkPage, /class="theme-toggle"[^>]*aria-pressed="true"/);
assert.match(darkPage, /data-theme-label>Light mode/);
globalThis.document.documentElement.dataset.lslTheme = "light";
const lightPage = renderNavbar("projected.html");
assert.match(lightPage, /class="theme-toggle"[^>]*aria-pressed="false"/);
assert.match(lightPage, /data-theme-label>Dark mode/);
if (previousDocument === undefined) delete globalThis.document;
else globalThis.document = previousDocument;
assert.match(config, /label: "All-Time Stats", href: "all-time\.html"/);
assert.match(config, /label: "Free Agency", href: "free-agents\.html"/);
assert.match(config, /label: "LSL Pulse", href: "lsl-pulse\.html"/);
assert.match(config, /label: "Recap", href: "season-recap\.html"/);

const tournamentPage = renderNavbar("tournament.html");
assert.match(tournamentPage, /nav-dropdown-button nav-more-button active/);
assert.match(tournamentPage, /href="\.\/tournament\.html" aria-current="page"/);
assert.match(styles, /body:not\(\.imt-blue-page\) \.nav-more-button\[aria-expanded="true"\]/);
assert.match(styles, /body:not\(\.imt-blue-page\) \.nav-dropdown-menu\[hidden\]\s*\{\s*display:\s*none\s*;/);
assert.match(styles, /body:not\(\.imt-blue-page\) \.nav-dropdown-menu\s*\{[\s\S]*?width:\s*min\(340px, calc\(100vw - 32px\)\)/);
assert.match(styles, /@media \(max-width: 1180px\)[\s\S]*?\.nav-links\.open\s*\{[\s\S]*?position:\s*relative[\s\S]*?\.nav-dropdown-menu\s*\{[\s\S]*?position:\s*static[\s\S]*?max-height:\s*none/);
assert.doesNotMatch(components, /\.nav-more-group-title/);
assert.match(worker, /lsl-cache-v\d+/);
assert.match(worker, /\.\/components\/navbar\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/js\/core\/config\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/css\/base\/site-redesign\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/css\/base\/components\.css\?v=[\w.-]+/);
assert.match(main, /navbar\.js\?v=[\w.-]+/);
assert.match(main, /service-worker\.js\?v=[\w.-]+/);

// Search shows team names, finds them without their dots, and sends events to the schedule.
const index = buildSearchIndex([{
  year: "2026",
  teams: [{ id: "a-fc", name: "Abu F.C.", division: "Seniors" }, { id: "b-fc", name: "Lions", division: "Seniors" }],
  matches: [
    { id: "g1", stage: "regular", week: 1, division: "Seniors", date: "2026-06-06", homeTeamId: "a-fc", awayTeamId: "b-fc" },
    { id: "e1", stage: "regular", division: "Juniors", date: "2026-06-06", activityTitle: "Skills" },
  ],
}]);
assert.deepEqual(searchIndexFor(index, "   "), [], "empty searches must not return the entire league");
assert.equal(searchIndexFor(index, "lions abu fc")[0].title, "Abu F.C. vs Lions");
const [skills] = searchIndexFor(index, "skills");
assert.deepEqual([skills.type, skills.title, skills.href], ["Event", "Skills", "./matches.html?season=2026&division=Juniors&date=2026-06-06"]);
assert.equal(searchIndexFor(index, "tba").length, 0);
const twoYears = ["Forward", "Defender"].map((position, n) => ({ year: String(2025 + n), teams: [{ id: "t", name: "T", division: "Seniors", roster: [{ id: "p", name: "Pat" }] }], players: [{ id: "p", name: "Pat", position }], matches: [] }));
assert.match(searchIndexFor(buildSearchIndex(twoYears), "pat")[0].subtitle, /Defender/, "the newest position is shown");
assert.equal(searchIndexFor(index, "combine day")[0].href, "./signup.html");

console.log("Navbar checks passed: eight requested primary links, permanent More button, grouped More menu, IMST access, responsive styling, and cache versions.");
