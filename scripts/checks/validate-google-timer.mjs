// Runs scripts/google-timer.gs with stand-ins for Google and GitHub. Nothing is sent.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = async (path) => (await readFile(new URL(`../../${path}`, import.meta.url), "utf8")).replace(/\r/g, "");
const [code, workflow] = await Promise.all([read("scripts/google-timer.gs"), read(".github/workflows/notifications.yml")]);

function google({ token = " secret ", answers = [] } = {}) {
  const calls = [];
  const timers = ["old timer"];
  const world = vm.createContext({
    console: { log() {}, warn() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => token }) },
    UrlFetchApp: {
      fetch(url, options) {
        calls.push({ url, ...options });
        const [status, text = ""] = answers.shift() || [204];
        return { getResponseCode: () => status, getContentText: () => text };
      },
    },
    ScriptApp: {
      getProjectTriggers: () => [...timers],
      deleteTrigger: (timer) => timers.splice(timers.indexOf(timer), 1),
      newTrigger: (name) => ({ timeBased: () => ({ everyMinutes: (minutes) => ({ create: () => timers.push(`${name} ${minutes}`) }) }) }),
    },
  });
  vm.runInContext(code, world);
  return { world, calls, timers };
}

let test = google();
test.world.start();
test.world.start();
assert.deepEqual(test.timers, ["sendAlerts 5"], "starting twice leaves one timer");
const [{ url, method, headers, payload }] = test.calls;
assert.equal(url, "https://api.github.com/repos/GoatMT/LSL/actions/workflows/notifications.yml/dispatches");
assert.equal(method, "post");
assert.equal(headers.Authorization, "Bearer secret");
const { ref, inputs } = JSON.parse(payload);
assert.equal(ref, "main");
assert.deepEqual(inputs, { test: "false", auto: "true" }, "an automatic run is never a test, so facts are not repeated");
for (const name of Object.keys(inputs)) assert.match(workflow, new RegExp(`^      ${name}:$`, "m"), `notifications.yml knows the input ${name}`);
assert.match(workflow, /MANUAL_RUN: .*inputs\.auto/, "automatic runs do not email the owner about every problem");

test = google({ answers: [[422, "Cannot trigger a 'workflow_dispatch' on a disabled workflow"]] });
test.world.sendAlerts();
assert.deepEqual(test.calls.map((call) => call.url.split("/").at(-1)), ["dispatches", "enable", "dispatches"], "a workflow GitHub turned off is turned back on");

google({ answers: [[502]] }).world.sendAlerts();
assert.throws(() => google({ token: null }).world.start(), /Add GITHUB_TOKEN/);
for (const [status, words] of [[401, /expired/], [403, /Read and write/], [404, /cannot see/], [422, /newest website files/]]) {
  test = google({ answers: [[status, "no"]] });
  assert.throws(() => test.world.start(), words);
  assert.deepEqual(test.timers, ["old timer"], "no new timer when the test run fails");
}
assert.doesNotMatch(code, /github_pat_|ghp_/, "the token is never in the code");

console.log("Google timer checks passed: one timer, never a test run, turns the workflow back on, and clear messages.");
