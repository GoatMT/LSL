import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const pages = (await readdir(root)).filter((file) => file.endsWith(".html"));
const redesign = await readFile(resolve(root, "css/base/site-redesign.css"), "utf8");
const imstStyles = await readFile(resolve(root, "css/pages/imt-microsite.css"), "utf8");
const worker = await readFile(resolve(root, "service-worker.js"), "utf8");
const manifest = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));
const main = await readFile(resolve(root, "js/core/layout.js"), "utf8");
const home = await readFile(resolve(root, "js/features/homeSpotlights.js"), "utf8");
const homeStyles = await readFile(resolve(root, "css/pages/home-facts.css"), "utf8");
const navbar = await readFile(resolve(root, "components/navbar.js"), "utf8");
const themeBootstrap = await readFile(resolve(root, "js/core/themeBootstrap.js"), "utf8");
const freeAgents = await readFile(resolve(root, "css/pages/free-agents.css"), "utf8");
const playerTiers = await readFile(resolve(root, "css/pages/player-tiers.css"), "utf8");
const players = await readFile(resolve(root, "css/pages/players.css"), "utf8");
const audio = await readFile(resolve(root, "css/pages/live-audio.css"), "utf8");
const theme = await readFile(resolve(root, "js/core/theme.js"), "utf8");
let themedPages = 0;
let imstPages = 0;

for (const page of pages) {
  const html = await readFile(resolve(root, page), "utf8");
  const isImst = /class="[^"]*imt-blue-page/.test(html);
  const hasRedesign = /\.\/css\/base\/site-redesign\.css\?v=[\w.-]+/.test(html);
  const hasDarkChrome = html.includes(`name="theme-color" content="${isImst ? "#12161d" : "#171a18"}"`);
  const themeBootstrapCount = [...html.matchAll(/themeBootstrap\.js\?v=[\w.-]+/g)].length;

  if (["forms.html", "matchday.html", "record-watch.html", "season-comparison.html"].includes(page)) {
    assert.match(html, /id="destination" href="\.\/[^"]+\.html/);
    assert.match(html, /js\/core\/redirect\.js\?v=[\w.-]+/);
    assert.equal(hasDarkChrome, true);
    continue;
  }
  if (isImst) {
    imstPages += 1;
    assert.equal(hasRedesign, false, `${page} must remain outside the LSL design layer`);
    assert.equal(themeBootstrapCount, 1, "IMST uses the shared dark-first theme preference");
    assert.match(html, /imt-microsite\.css\?v=[\w.-]+/, "IMST keeps its independent mini-site styles");
    assert.equal(hasDarkChrome, true, "IMST browser chrome follows its own dark canvas");
  } else {
    themedPages += 1;
    assert.equal(hasRedesign, true, `${page} is missing the shared LSL design layer`);
    assert.equal(hasDarkChrome, true, `${page} browser chrome follows the dark canvas`);
    assert.equal(themeBootstrapCount, 1, `${page} must apply its saved theme before styles render`);
  }
}

assert.equal(imstPages, 1, "expected one independent IMST microsite");
assert.ok(themedPages >= 40, "all active LSL pages are covered by the shared design layer");
for (const token of ["--ls-canvas: #171a18", "--ls-surface: #222623", "--ls-card: #2b302c", "--ls-primary: #14532d", "--ls-gold: #d5b56f"]) {
  assert.ok(redesign.includes(token), `shared palette includes ${token}`);
}
assert.match(redesign, /html\[data-lsl-theme="light"\] body:not\(\.imt-blue-page\)/);
assert.match(redesign, /Shared LSL system: gray surfaces, dark-green controls, gold accents/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.page-shell > \.section-panel\s*\{[\s\S]*?border:\s*1px solid var\(--ls-border\)[\s\S]*?background:\s*var\(--ls-surface\)/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.site-footer\s*\{[\s\S]*?background:\s*var\(--ls-surface\)/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.controls\s*\{[\s\S]*?border:\s*1px solid var\(--ls-border\)/);
assert.match(redesign, /standings-table tbody tr\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/);
assert.match(redesign, /standings-table \.standings-team-cell\s*\{[\s\S]*?grid-column:\s*2 \/ -1/);
assert.match(redesign, /standings-table td\.standings-stat-cell::before\s*\{[\s\S]*?content:\s*attr\(data-label\)/);
assert.match(redesign, /nav-links\s*\{[\s\S]*grid-template-columns:\s*repeat\(8,\s*minmax\(0,\s*1fr\)\)/);
assert.match(redesign, /records-filter-bar\s*\{[\s\S]*grid-template-columns/);
assert.match(redesign, /@media \(max-width: 1180px\)/);
assert.match(redesign, /@media \(max-width: 760px\)/);
assert.match(redesign, /prefers-reduced-motion: reduce/);
assert.match(homeStyles, /\.honours-leader\s*\{[^}]*color:\s*var\(--ls-muted\)/);
assert.match(homeStyles, /\.home-lantern-rush \.rush-logo\s*\{[^}]*object-fit:\s*contain/);
assert.match(imstStyles, /body\.imt-blue-page/);
assert.match(imstStyles, /--imt-canvas:\s*#12161d/);
assert.match(imstStyles, /--imt-cyan:\s*#1d4ed8/);
assert.doesNotMatch(imstStyles, /#14532d|#1d6838|#d5b56f|#ead7a7/i, "the IMST pages use blue, gray and white, not the league green and gold");
assert.match(imstStyles, /--ls-primary:\s*var\(--imt-cyan\)/);
assert.match(imstStyles, /html\[data-lsl-theme="light"\] body\.imt-blue-page/);
assert.match(imstStyles, /prefers-reduced-motion: reduce/);
assert.match(freeAgents, /\.free-agents-status-toggle\s*\{[\s\S]*?background:\s*var\(--ls-deep\)/);
assert.match(playerTiers, /\.player-tiers-metric-toggle\s*\{[\s\S]*?background:\s*var\(--ls-deep\)/);
assert.match(players, /\.players-rank-table tbody tr,\s*\.players-rank-table tbody tr:nth-child\(even\)\s*\{[\s\S]*?background:\s*var\(--ls-surface\)/);
assert.match(audio, /\.live-audio-live-label\s*\{[^}]*color:\s*var\(--gold-soft/);
assert.equal(manifest.theme_color, "#171a18");
assert.equal(manifest.background_color, "#171a18");
assert.match(worker, /lsl-cache-v\d+/);
assert.match(worker, /\.\/js\/core\/theme\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/css\/base\/site-redesign\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/css\/pages\/imt-microsite\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/js\/pages\/home\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/js\/core\/themeBootstrap\.js\?v=[\w.-]+/);
assert.match(main, /navbar\.js\?v=[\w.-]+/);
assert.match(main, /service-worker\.js\?v=[\w.-]+/);
assert.match(navbar, /renderThemeToggle\(\)/);
assert.match(theme, /localStorage\.setItem\(THEME_KEY/);
assert.match(theme, /const THEME_KEY = "lsl-theme-v2"/);
assert.match(theme, /Switch to \$\{next\.toLowerCase\(\)\} mode/);
assert.match(themeBootstrap, /document\.documentElement\.dataset\.lslTheme = theme/);
assert.match(themeBootstrap, /let theme = "dark"/);
assert.match(themeBootstrap, /getItem\("lsl-theme-v2"\) === "light" \? "light" : "dark"/);
assert.match(home, /On This Week/);

console.log(`Site design checks passed: ${themedPages} LSL pages, gray/green/gold palette, saved dark-first theme, IMST mini-site surfaces, responsive controls, and cache version verified.`);
