import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const pages = (await readdir(root)).filter((file) => file.endsWith(".html"));
const theme = await readFile(resolve(root, "css/brand-colors.css"), "utf8");
const system = await readFile(resolve(root, "css/modern-system.css"), "utf8");
const redesign = await readFile(resolve(root, "css/site-redesign.css"), "utf8");
const worker = await readFile(resolve(root, "service-worker.js"), "utf8");
const main = await readFile(resolve(root, "js/main.js"), "utf8");
const standings = await readFile(resolve(root, "components/standingsTable.js"), "utf8");
let themedPages = 0;
let imstPages = 0;

for (const page of pages) {
  const html = await readFile(resolve(root, page), "utf8");
  const isImst = /class="[^"]*imt-blue-page/.test(html);
  const hasTheme = html.includes("./css/brand-colors.css?v=20261129-phase11polish1");
  const hasRedesign = html.includes("./css/site-redesign.css?v=20261129-redesign2");
  const hasGreenChrome = html.includes('name="theme-color" content="#1f2922"');

  if (isImst) {
    imstPages += 1;
    assert.equal(hasTheme, false, `${page} must keep its own IMST palette`);
    assert.equal(hasRedesign, false, `${page} must keep its own IMST visual system`);
    assert.equal(hasGreenChrome, false, `${page} must keep its own IMST browser chrome color`);
  } else {
    themedPages += 1;
    assert.equal(hasTheme, true, `${page} is missing the shared color system`);
    assert.equal(hasRedesign, true, `${page} is missing the shared redesign layer`);
    assert.equal(hasGreenChrome, true, `${page} browser chrome should follow the shared green page color`);
  }
}

assert.ok(themedPages > 0, "Expected non-IMST pages to use the shared color system");
assert.equal(imstPages, 1, "Expected the single standalone IMST page to remain excluded");
assert.match(theme, /body:not\(\.imt-blue-page\)\s*\{/);
assert.match(theme, /--page:\s*#1f2922;/i);
assert.match(theme, /--panel:\s*#303230;/i);
assert.match(theme, /--card:\s*#3a3c3a;/i);
assert.match(theme, /--card-2:\s*#252725;/i);
assert.match(theme, /--brand-green:\s*#0d4923;/i);
assert.match(theme, /--brand-green-strong:\s*#1b5630;/i);
assert.match(theme, /--gold:\s*#d1b166;/i);
const tokenValue = (name) => {
  const match = theme.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `Missing solid color token --${name}`);
  return match[1];
};
const systemTokenValue = (name) => {
  const match = system.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `Missing design-system token --${name}`);
  return match[1];
};
for (const name of [
  "brand-green", "brand-green-strong", "green", "green-2", "gold", "gold-soft",
  "page", "panel", "card", "card-2", "soft", "ink", "muted", "line",
  "success", "warning", "error", "focus",
]) {
  assert.equal(tokenValue(name).toLowerCase(), systemTokenValue(name).toLowerCase(), `Palette token --${name} must match the design-system foundation`);
}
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
assert.match(redesign, /background:\s*var\(--gold\);/);
assert.match(redesign, /background:\s*var\(--brand-green\);/);
assert.match(redesign, /page-shell\s*>\s*\.section-panel:first-child/);
assert.match(redesign, /border-bottom:\s*3px solid var\(--gold\)/);
assert.match(redesign, /@media \(max-width: 1040px\)/);
assert.match(redesign, /@media \(max-width: 760px\)/);
assert.match(redesign, /prefers-reduced-motion: reduce/);
assert.match(standings, /row\.rank === 1 \? "president-trophy"/);
assert.match(worker, /lsl-cache-v159/);
assert.match(worker, /\.\/css\/brand-colors\.css\?v=20261129-phase11polish1/);
assert.match(worker, /\.\/css\/site-redesign\.css\?v=20261129-redesign2/);
assert.match(worker, /theme-color" content="#1f2922"/);
assert.match(worker, /background: #1f2922/);
assert.match(main, /service-worker\.js\?v=20261129-redesign2/);
assert.match(main, /navbar\.js\?v=20261129-phase11polish1/);

console.log(`Shared redesign checks passed: ${themedPages} LSL pages updated, ${imstPages} IMST page isolated, contrast, responsive, and cache assertions verified.`);
