import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const { renderNavbar } = await import("../components/navbar.js");
const projectedPage = renderNavbar("projected.html");
const primary = projectedPage.match(/<div class="nav-group">\s*<span class="nav-group-label">Main<\/span>([\s\S]*?)<\/div>\s*<div class="nav-group">/)?.[1] || "";
const primaryHrefs = [...primary.matchAll(/href="\.\/([^\"]+)"/g)].map((match) => match[1]);
const menuStart = projectedPage.indexOf("id=\"nav-more-menu\"");
const moreMenu = projectedPage.slice(menuStart);
const [config, styles, worker] = await Promise.all([
  readFile("js/config.js", "utf8"),
  readFile("css/site-redesign.css", "utf8"),
  readFile("service-worker.js", "utf8"),
]);

assert.deepEqual(primaryHrefs, ["index.html", "news.html", "matches.html", "standings.html", "teams.html", "players.html", "projected.html"]);
assert.doesNotMatch(primary, /tournament\.html/);
assert.match(moreMenu, /aria-label="Tournament"[\s\S]*?href="\.\/tournament\.html"/);
assert.doesNotMatch(moreMenu, /href="\.\/projected\.html"/);
assert.match(projectedPage, /href="\.\/projected\.html" aria-current="page"/);
assert.match(config, /label: "All-Time Stats", href: "all-time\.html"/);

const tournamentPage = renderNavbar("tournament.html");
assert.match(tournamentPage, /nav-dropdown-button nav-more-button active/);
assert.match(tournamentPage, /href="\.\/tournament\.html" aria-current="page"/);
assert.match(styles, /body:not\(\.imt-blue-page\) \.nav-more-group/);
assert.match(styles, /body:not\(\.imt-blue-page\) \.nav-more-button\[aria-expanded="true"\]/);
assert.match(styles, /@media \(max-width: 1040px\)[\s\S]*?\.nav-dropdown-menu[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
assert.match(await readFile("css/components.css", "utf8"), /\.nav-more-group-title\s*\{[\s\S]*?color: var\(--gold\)/);
assert.match(worker, /lsl-cache-v169/);
assert.match(worker, /\.\/components\/navbar\.js\?v=20261205-navmodern1/);
assert.match(worker, /\.\/css\/site-redesign\.css\?v=20261205-polish1/);
assert.match(worker, /\.\/css\/components\.css\?v=20261205-navmodern1/);

console.log("Navbar checks passed: core links, Projections promotion, grouped More menu, IMST access, responsive styling, and cache versions.");
