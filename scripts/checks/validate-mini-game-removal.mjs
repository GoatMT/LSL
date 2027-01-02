import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NAV_LINKS } from "../../js/core/config.js";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
for (const file of [
  "franchise.html",
  "js/franchise.js",
  "js/franchiseCore.js",
  "data/franchise/config.json",
  "data/franchise/players.json",
]) {
  await assert.rejects(access(resolve(siteRoot, file)), `${file} should be removed`);
}

await access(resolve(siteRoot, "admin.html"));
assert.ok(!NAV_LINKS.some(link => link.href === "admin.html"), "Admin is not public navigation");
assert.ok(NAV_LINKS.every((link) => link.href !== "franchise.html"), "Franchise Mode is absent from navigation and search index");

const worker = await readFile(resolve(siteRoot, "service-worker.js"), "utf8");
assert.doesNotMatch(worker, /franchise\.html|franchise\.js|franchiseCore|data\/franchise/i, "the app shell has no mini-game assets");

for (const file of (await readdir(siteRoot)).filter((name) => name.endsWith(".html"))) {
  const html = await readFile(resolve(siteRoot, file), "utf8");
  assert.doesNotMatch(html, /franchise\.html/i, `${file} must not link to Franchise Mode`);
}

for (const file of ["css/base/components.css", "css/base/main.css"]) {
  assert.doesNotMatch(await readFile(resolve(siteRoot, file), "utf8"), /\.franchise-[\w-]+/, `${file} has no orphaned mini-game styles`);
}

const inventory = await readFile(resolve(siteRoot, "docs/technical/PAGE-STRUCTURE.md"), "utf8");
assert.doesNotMatch(inventory, /franchise\.html/i, "the active page inventory omits Franchise Mode");

const footer = await readFile(resolve(siteRoot, "components/footer.js"), "utf8");
assert.match(footer, /https:\/\/goatmt\.github\.io\/Lantern-Rush\//, "the separate Lantern Rush destination remains available");

console.log("Mini-game removal passed: Franchise Mode page, code, data, navigation, and styles are gone; Admin and the separate Lantern Rush link remain.");
