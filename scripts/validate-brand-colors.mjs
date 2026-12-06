import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const pages = (await readdir(root)).filter((file) => file.endsWith(".html"));
const system = await readFile(resolve(root, "css/modern-system.css"), "utf8");
const baseStyles = await readFile(resolve(root, "css/main.css"), "utf8");
const theme = await readFile(resolve(root, "css/brand-colors.css"), "utf8");
const redesign = await readFile(resolve(root, "css/site-redesign.css"), "utf8");
const worker = await readFile(resolve(root, "service-worker.js"), "utf8");
const main = await readFile(resolve(root, "js/main.js"), "utf8");
const standings = await readFile(resolve(root, "components/standingsTable.js"), "utf8");
let themedPages = 0;
let imstPages = 0;

for (const page of pages) {
  const html = await readFile(resolve(root, page), "utf8");
  const isImst = /class="[^"]*imt-blue-page/.test(html);
  const hasBase = html.includes("./css/main.css?v=20261205-polish1");
  const hasSystem = html.includes("./css/modern-system.css?v=20261205-polish1");
  const hasTheme = html.includes("./css/brand-colors.css?v=20261205-colors1");
  const hasRedesign = html.includes("./css/site-redesign.css?v=20261206-fullpolish1");
  const hasGreenChrome = html.includes('name="theme-color" content="#1f2922"');

  if (isImst) {
    imstPages += 1;
    assert.equal(hasBase, true, `${page} must load the current shared base stylesheet`);
    assert.equal(hasSystem, true, `${page} must load current shared foundations and IMST overrides`);
    assert.equal(hasTheme, false, `${page} must keep its own IMST palette`);
    assert.equal(hasRedesign, false, `${page} must keep its own IMST visual system`);
    assert.equal(hasGreenChrome, false, `${page} must keep its own IMST browser chrome color`);
  } else {
    themedPages += 1;
    assert.equal(hasBase, true, `${page} is missing the current shared base stylesheet`);
    assert.equal(hasSystem, true, `${page} is missing the current shared design foundation`);
    assert.equal(hasTheme, true, `${page} is missing the shared color system`);
    assert.equal(hasRedesign, true, `${page} is missing the shared redesign layer`);
    assert.equal(hasGreenChrome, true, `${page} browser chrome should follow the shared green page color`);
  }
}

assert.ok(themedPages > 0, "Expected non-IMST pages to use the shared color system");
assert.equal(imstPages, 1, "Expected the single standalone IMST page to remain excluded");
assert.match(theme, /body:not\(\.imt-blue-page\)\s*\{/);
assert.match(system, /--ls-canvas:\s*#1f2922;/);
assert.match(system, /--ls-surface:\s*#303230;/);
assert.match(system, /--ls-card:\s*#3a3c3a;/);
assert.match(system, /--ls-deep:\s*#252725;/);
assert.match(system, /--ls-primary:\s*#0d4923;/);
assert.match(system, /--ls-primary-hover:\s*#1b5630;/);
assert.match(system, /--ls-gold:\s*#d1b166;/);
assert.match(system, /--ls-muted:\s*#c0c3bf;/);
assert.match(system, /--ls-border:\s*#484b48;/);
assert.match(system, /--font-sans:\s*Inter, ui-sans-serif, system-ui/);
assert.match(system, /--radius-lg:\s*12px;/);
assert.match(system, /--radius-md:\s*8px;/);
assert.match(system, /--radius-control:\s*6px;/);
assert.match(baseStyles, /--font:\s*var\(--font-sans\)/);
const paletteRoles = {
  "brand-green": "primary",
  "brand-green-strong": "primary-hover",
  green: "primary",
  "green-2": "primary-hover",
  gold: "gold",
  "gold-soft": "gold-soft",
  page: "canvas",
  panel: "surface",
  card: "card",
  "card-2": "deep",
  soft: "hover",
  ink: "text",
  muted: "muted",
  line: "border",
  success: "success",
  warning: "warning",
  error: "error",
  focus: "focus",
};
const tokenValue = (name) => {
  const role = paletteRoles[name];
  assert.ok(role, `Unknown LSL palette token --${name}`);
  const match = system.match(new RegExp(`--ls-${role}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `Missing solid color role --ls-${role}`);
  assert.match(theme, new RegExp(`--${name}:\\s*var\\(--ls-${role}\\);`), `--${name} must use the shared --ls-${role} role`);
  return match[1];
};
for (const name of Object.keys(paletteRoles)) tokenValue(name);
const luminance = (hex) => {
  const channels = hex.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};
const contrastRatio = (foreground, background) => {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};
for (const [foreground, background] of [
  [tokenValue("ink"), tokenValue("page")],
  [tokenValue("ink"), tokenValue("panel")],
  [tokenValue("ink"), tokenValue("card")],
  [tokenValue("ink"), tokenValue("card-2")],
  [tokenValue("ink"), tokenValue("soft")],
  [tokenValue("muted"), tokenValue("panel")],
  [tokenValue("muted"), tokenValue("card")],
  [tokenValue("muted"), tokenValue("card-2")],
  [tokenValue("muted"), tokenValue("soft")],
  [tokenValue("gold-soft"), tokenValue("brand-green")],
  [tokenValue("gold"), tokenValue("page")],
  [tokenValue("gold"), tokenValue("panel")],
  [tokenValue("gold"), tokenValue("card")],
  [tokenValue("gold"), tokenValue("soft")],
  ["#171a16", tokenValue("gold")],
  ["#ffffff", tokenValue("brand-green")],
  ["#ffffff", tokenValue("brand-green-strong")],
]) {
  assert.ok(contrastRatio(foreground, background) >= 4.5, `Insufficient text contrast: ${foreground} on ${background}`);
}
assert.match(theme, /\.site-header/);
assert.match(theme, /\.nav-link\.active/);
assert.match(theme, /\.button\.secondary/);
assert.match(theme, /\.standings-table tbody tr:is\(\.president-trophy, \.bye, \.leeward-highlight\)/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.site-header/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.section-panel/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.data-table th/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.section-panel\s*\{[\s\S]*?border-color:\s*var\(--ls-gold-line\)/);
assert.match(redesign, /section-panel:is\(\[class\*="filter"\], \[aria-label\*="filter" i\]\)[\s\S]*?background:\s*var\(--ls-deep\)/);
assert.match(redesign, /:where\(\.button, button:not\(\.icon-button\)[\s\S]*?min-height:\s*46px/);
assert.match(redesign, /records-search-status:not\(\[hidden\]\)[\s\S]*?border:\s*1px solid var\(--ls-gold-line\)/);
assert.match(redesign, /background:\s*var\(--brand-green\);/);
assert.match(redesign, /:is\(\.button\.primary, button\.primary\)[\s\S]*background:\s*var\(--brand-green\)/);
assert.match(redesign, /:is\(\.button\.secondary, button\.secondary, \.button:not\(\.primary\)\)[\s\S]*background:\s*var\(--card\)/);
assert.match(redesign, /nav-links\s*\{[\s\S]*grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/);
assert.match(redesign, /records-filter-bar\s*\{[\s\S]*grid-template-columns/);
assert.match(redesign, /page-shell\s*>\s*\.section-panel:first-child/);
assert.match(redesign, /border-bottom:\s*3px solid var\(--gold\)/);
assert.match(redesign, /@media \(max-width: 1040px\)/);
assert.match(redesign, /@media \(max-width: 760px\)/);
assert.match(redesign, /prefers-reduced-motion: reduce/);
assert.match(redesign, /:is\(\.empty-state, \.loading-state, \.error-state, \.news-empty-state, \.projection-empty-state\)/);
assert.match(redesign, /\.loading-state\s*\{\s*animation-duration:\s*1\.8s/);
assert.match(redesign, /\.data-table th,[\s\S]*?vertical-align:\s*middle/);
assert.match(standings, /row\.rank === 1 \? "president-trophy"/);
assert.match(worker, /lsl-cache-v171/);
assert.match(worker, /\.\/css\/main\.css\?v=20261205-polish1/);
assert.match(worker, /\.\/css\/modern-system\.css\?v=20261205-polish1/);
assert.match(worker, /\.\/css\/brand-colors\.css\?v=20261205-colors1/);
assert.match(worker, /\.\/css\/site-redesign\.css\?v=20261206-fullpolish1/);
assert.match(worker, /theme-color" content="#1f2922"/);
assert.match(worker, /background: #1f2922/);
assert.match(worker, /\.\/js\/teamNames\.js/);
assert.match(worker, /\.\/js\/teams\.js\?v=20261205-teamlabels1/);
assert.match(worker, /\.\/js\/allTime\.js\?v=20261205-alltime1/);
assert.match(worker, /\.\/js\/records\.js\?v=20261205-teamlabels1/);
assert.match(main, /service-worker\.js\?v=20261205-layout1/);
assert.match(main, /navbar\.js\?v=20261206-navsimplify1/);

console.log(`Shared redesign checks passed: ${themedPages} LSL pages updated, ${imstPages} IMST page isolated, contrast, responsive, and cache assertions verified.`);
