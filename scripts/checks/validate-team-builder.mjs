import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
const removedFiles = [
  "team-builder.html",
  "js/teamBuilder.js",
  "js/teamBuilderCore.js",
  "css/team-builder.css",
];

for (const file of removedFiles) {
  await assert.rejects(access(resolve(siteRoot, file)), `${file} should be removed`);
}

const [config, worker, inventory] = await Promise.all([
  readFile(resolve(siteRoot, "js/core/config.js"), "utf8"),
  readFile(resolve(siteRoot, "service-worker.js"), "utf8"),
  readFile(resolve(siteRoot, "docs/technical/PAGE-STRUCTURE.md"), "utf8"),
]);
assert.doesNotMatch(config, /team-builder\.html|label:\s*["']Team Builder["']/i, "navigation must not link to Team Builder");
assert.doesNotMatch(worker, /team-builder\.html|teamBuilder\.js|teamBuilderCore\.js|team-builder\.css/i, "service worker must not cache Team Builder assets");
assert.doesNotMatch(inventory, /team-builder\.html|11v11 Team Builder/i, "active page inventory must not list Team Builder");

const pageFiles = (await readdir(siteRoot)).filter((file) => file.endsWith(".html"));
for (const file of pageFiles) {
  assert.doesNotMatch(await readFile(resolve(siteRoot, file), "utf8"), /team-builder\.html/i, `${file} must not link to Team Builder`);
}

console.log(`Team Builder removal checks passed: ${removedFiles.length} page assets removed; navigation, active inventory, and precache are clear.`);
