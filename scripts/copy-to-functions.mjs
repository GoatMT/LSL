// Copies the fun fact code into functions/site, because Firebase only uploads the
// functions folder. Runs by itself after bump-version.mjs and before a deploy.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = resolve(root, "functions/site");

// The starting file and everything it imports, without the ?v= versions.
export async function filesToCopy(start = "js/models/funFactData.js") {
  const files = new Map();
  const waiting = [start];
  while (waiting.length) {
    const file = waiting.pop();
    if (files.has(file)) continue;
    const text = (await readFile(resolve(root, file), "utf8")).replace(/(\.js)\?v=[\w.-]+/g, "$1");
    files.set(file, text);
    for (const [, path] of text.matchAll(/from "(\.[^"]+)"/g)) waiting.push(posix.join(posix.dirname(file), path));
  }
  return files;
}

export async function copyToFunctions() {
  const files = await filesToCopy();
  await rm(target, { recursive: true, force: true });
  for (const [file, text] of files) {
    await mkdir(dirname(resolve(target, file)), { recursive: true });
    await writeFile(resolve(target, file), `// Copied by scripts/copy-to-functions.mjs. Edit ${file} instead.\n${text}`);
  }
  await writeFile(resolve(target, "package.json"), '{ "type": "module" }\n');
  console.log(`${files.size} files copied to functions/site.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await copyToFunctions();
