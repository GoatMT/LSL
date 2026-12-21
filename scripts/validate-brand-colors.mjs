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
let themedPages = 0;
let imstPages = 0;

for (const page of pages) {
  const html = await readFile(resolve(root, page), "utf8");
  const isImst = /class="[^"]*imt-blue-page/.test(html);
  const hasRedesign = html.includes("./css/site-redesign.css?v=20261207-cleanup1");
  const hasGreenChrome = html.includes('name="theme-color" content="#171a18"');

  if (isImst) {
    imstPages += 1;
    assert.equal(hasRedesign, false, `${page} must remain outside the LSL design layer`);
    assert.match(html, /imt-microsite\.css\?v=20261207-cleanup1/, "IMST loads its separate blue design layer");
    assert.match(html, /theme-color" content="#001a3a"/, "IMST keeps its blue browser chrome");
  } else {
    themedPages += 1;
    assert.equal(hasRedesign, true, `${page} is missing the shared LSL design layer`);
    assert.equal(hasGreenChrome, true, `${page} browser chrome follows the new charcoal canvas`);
  }
}

assert.equal(imstPages, 1, "expected one independent IMST microsite");
assert.ok(themedPages >= 40, "all active LSL pages are covered by the shared design layer");
for (const token of ["--ls-canvas: #171a18", "--ls-surface: #222623", "--ls-card: #2b302c", "--ls-primary: #14532d", "--ls-gold: #d5b56f"]) {
  assert.ok(redesign.includes(token), `shared palette includes ${token}`);
}
assert.match(redesign, /body:not\(\.imt-blue-page\) \.section-panel\s*\{[\s\S]*?border-bottom:\s*1px solid var\(--ls-border\)[\s\S]*?background:\s*transparent/);
assert.match(redesign, /body:not\(\.imt-blue-page\) \.controls\s*\{[\s\S]*?border:\s*1px solid var\(--ls-border\)/);
assert.match(redesign, /nav-links\s*\{[\s\S]*grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/);
assert.match(redesign, /records-filter-bar\s*\{[\s\S]*grid-template-columns/);
assert.match(redesign, /@media \(max-width: 1180px\)/);
assert.match(redesign, /@media \(max-width: 760px\)/);
assert.match(redesign, /prefers-reduced-motion: reduce/);
assert.match(redesign, /history-best-team/);
assert.match(imstStyles, /body\.imt-blue-page/);
assert.match(imstStyles, /--imt-blue:\s*#0c3159/);
assert.match(imstStyles, /prefers-reduced-motion: reduce/);
assert.equal(manifest.theme_color, "#171a18");
assert.equal(manifest.background_color, "#171a18");
assert.match(worker, /lsl-cache-v175/);
assert.match(worker, /\.\/css\/site-redesign\.css\?v=20261207-cleanup1/);
assert.match(worker, /\.\/css\/imt-microsite\.css\?v=20261207-cleanup1/);
assert.match(worker, /\.\/js\/main\.js\?v=20261207-cleanup1/);
assert.match(main, /service-worker\.js\?v=20261207-cleanup1/);
assert.match(home, /On This Week/);

console.log(`Site design checks passed: ${themedPages} LSL pages, one separately themed IMST microsite, open section structure, palette, responsive controls, and cache version verified.`);
