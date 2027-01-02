// Run the local checks from any directory. No package install or deployment needed.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const checks = readdirSync(new URL("./checks/", import.meta.url))
  .filter((file) => /^validate-.*\.mjs$/.test(file)).sort();
const failed = [];

for (const file of checks) {
  const args = ["scripts/checks/" + file];
  if (file === "validate-competition-data.mjs") args.push("--runtime");
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", timeout: 90000 });
  const name = file.slice("validate-".length, -4);
  if (result.status === 0) {
    console.log("PASS", name);
  } else {
    failed.push(name);
    const reason = String(result.error || result.stderr || result.stdout).slice(0, 1200);
    console.error(`FAIL ${name}: ${reason}\nRe-run: node ${args.join(" ")}`);
  }
}

console.log(`${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length || !checks.length) process.exitCode = 1;
