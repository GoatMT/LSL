// Run after changing any CSS or JS so returning visitors get the new files:
//   node scripts/bump-version.mjs            (uses today's date)
//   node scripts/bump-version.mjs my-label   (uses your own label)
// Every page, module import and service-worker entry gets the same version,
// and the service worker gets a new cache name.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { copyToFunctions } from "./copy-to-functions.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const label = (process.argv[2] || "").trim();
if (label && !/^[\w.-]+$/.test(label)) throw new Error("Use only letters, numbers, dots, dashes and underscores.");
const now = new Date();
const version = label || [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()]
  .map((part) => String(part).padStart(2, "0")).join("");

async function listFiles(directory, pattern) {
  const entries = await readdir(resolve(root, directory), { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = directory === "." ? entry.name : `${directory}/${entry.name}`;
    if (entry.isDirectory()) return directory === "." ? [] : listFiles(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  }));
  return nested.flat();
}

const files = [
  ...(await listFiles(".", /\.html$/)),
  "service-worker.js",
  ...(await listFiles("js", /\.js$/)),
  ...(await listFiles("components", /\.js$/)),
];
const versioned = /((?:\.\.?\/)[\w./-]+\.(?:js|css))\?v=[\w.-]+/g;
let changed = 0;

for (const file of files) {
  const path = resolve(root, file);
  const before = await readFile(path, "utf8");
  let after = before.replace(versioned, (match, asset) => (asset.endsWith("/service-worker.js") ? match : `${asset}?v=${version}`));
  if (file === "service-worker.js") {
    after = after.replace(/lsl-cache-v(\d+)/, (match, number) => `lsl-cache-v${Number(number) + 1}`);
  }
  if (after !== before) {
    await writeFile(path, after);
    changed += 1;
  }
}

console.log(`Version ${version} written to ${changed} files.`);
await copyToFunctions();
