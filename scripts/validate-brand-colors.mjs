import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const pages = (await readdir(root)).filter((file) => file.endsWith(".html"));
const redesign = await readFile(resolve(root, "css/site-redesign.css"), "utf8");
const imstStyles = await readFile(resolve(root, "css/imt-microsite.css"), "utf8");
const worker = await readFile(resolve(root, "service-worker.js"), "utf8");
const manifest = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));
const main = await readFile(resolve(root, "js/main.js"), "utf8");
const home = await readFile(resolve(root, "js/homeSpotlights.js"), "utf8");
const navbar = await readFile(resolve(root, "components/navbar.js"), "utf8");
const themeBootstrap = await readFile(resolve(root, "js/themeBootstrap.js"), "utf8");
const freeAgents = await readFile(resolve(root, "css/free-agents.css"), "utf8");
const playerTiers = await readFile(resolve(root, "css/player-tiers.css"), "utf8");
const players = await readFile(resolve(root, "css/players.css"), "utf8");
const audio = await readFile(resolve(root, "css/live-audio.css"), "utf8");
const theme = await readFile(resolve(root, "js/theme.js"), "utf8");
let themedPages = 0;
let imstPages = 0;

for (const page of pages) {
  const html = await readFile(resolve(root, page), "utf8");
  const isImst = /class="[^"]*imt-blue-page/.test(html);
  const hasRedesign = html.includes("./css/site-redesign.css?v=20261231-modern1");
  const hasDarkChrome = html.includes('name="theme-color" content="#171a18"');
  const themeBootstrapCount = [...html.matchAll(/themeBootstrap\.js\?v=20261226-final2/g)].length;

  if (isImst) {
    imstPages += 1;
    assert.equal(hasRedesign, false, `${page} must remain outside the LSL design layer`);
    assert.equal(themeBootstrapCount, 1, "IMST uses the shared dark-first theme preference");
    assert.match(html, /imt-microsite\.css\?v=20261226-final2/, "IMST keeps its independent mini-site styles");
    assert.equal(hasDarkChrome, true, "IMST browser chrome follows the shared dark canvas");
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
assert.match(redesign, /body:not\(\.imt-blue-page\) \.champion-banner\s*\{[\s\S]*?width:\s*100%[\s\S]*?padding:\s*14px 16px/);
assert.doesNotMatch(redesign, /body:not\(\.imt-blue-page\) \.champion-banner\s*\{[\s\S]*?width:\s*100vw/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.controls\s*\{[\s\S]*?border:\s*1px solid var\(--ls-border\)/);
assert.match(redesign, /standings-table tbody tr\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/);
assert.match(redesign, /standings-table \.standings-team-cell\s*\{[\s\S]*?grid-column:\s*2 \/ -1/);
assert.match(redesign, /standings-table td\.standings-stat-cell::before\s*\{[\s\S]*?content:\s*attr\(data-label\)/);
assert.match(redesign, /nav-links\s*\{[\s\S]*grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/);
assert.match(redesign, /records-filter-bar\s*\{[\s\S]*grid-template-columns/);
assert.match(redesign, /@media \(max-width: 1180px\)/);
assert.match(redesign, /@media \(max-width: 760px\)/);
assert.match(redesign, /prefers-reduced-motion: reduce/);
assert.match(redesign, /history-best-team/);
assert.match(imstStyles, /body\.imt-blue-page/);
assert.match(imstStyles, /--imt-canvas:\s*#171a18/);
assert.match(imstStyles, /--ls-primary:\s*var\(--imt-cyan\)/);
assert.match(imstStyles, /html\[data-lsl-theme="light"\] body\.imt-blue-page/);
assert.match(imstStyles, /prefers-reduced-motion: reduce/);
assert.match(freeAgents, /\.free-agents-status-toggle\s*\{[\s\S]*?background:\s*var\(--ls-deep\)/);
assert.match(playerTiers, /\.player-tiers-metric-toggle\s*\{[\s\S]*?background:\s*var\(--ls-deep\)/);
assert.match(players, /\.players-rank-table tbody tr,\s*\.players-rank-table tbody tr:nth-child\(even\)\s*\{[\s\S]*?background:\s*var\(--ls-surface\)/);
assert.match(audio, /background:\s*linear-gradient\(105deg, var\(--ls-success-surface\), var\(--ls-deep\) 70%\)/);
assert.equal(manifest.theme_color, "#171a18");
assert.equal(manifest.background_color, "#171a18");
assert.match(worker, /lsl-cache-v186/);
assert.match(worker, /\.\/js\/theme\.js\?v=20261231-modern1/);
assert.match(worker, /\.\/css\/site-redesign\.css\?v=20261231-modern1/);
assert.match(worker, /\.\/css\/imt-microsite\.css\?v=20261226-final2/);
assert.match(worker, /\.\/js\/main\.js\?v=20261231-modern1/);
assert.match(worker, /\.\/js\/themeBootstrap\.js\?v=20261226-final2/);
assert.match(main, /navbar\.js\?v=20261231-modern1/);
assert.match(main, /service-worker\.js\?v=20261226-final2/);
assert.match(navbar, /renderThemeToggle\(\)/);
assert.match(theme, /localStorage\.setItem\(THEME_KEY/);
assert.match(theme, /const THEME_KEY = "lsl-theme-v2"/);
assert.match(theme, /Switch to \$\{next\.toLowerCase\(\)\} mode/);
assert.match(themeBootstrap, /document\.documentElement\.dataset\.lslTheme = theme/);
assert.match(themeBootstrap, /let theme = "dark"/);
assert.match(themeBootstrap, /getItem\("lsl-theme-v2"\) === "light" \? "light" : "dark"/);
assert.match(home, /On This Week/);

console.log(`Site design checks passed: ${themedPages} LSL pages, gray/green/gold palette, saved dark-first theme, IMST mini-site surfaces, responsive controls, and cache version verified.`);
