import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../../service-worker.js", import.meta.url), "utf8");
const scope = "https://example.org/LSL/";
const active = source.match(/lsl-cache-v\d+/)[0];
const names = new Set([active, "lsl-cache-v1", "lsl-preferences", "other-site-v2"]);
const callbacks = {};
const stored = new Map();
const lookups = [];
let offline = false;

runInNewContext(source, {
  URL, Request, Response, console: { warn() {} },
  self: {
    registration: { scope },
    addEventListener: (name, fn) => { callbacks[name] = fn; },
    clients: { claim() {} },
    skipWaiting() {},
  },
  caches: {
    keys: async () => [...names],
    delete: async (name) => names.delete(name),
    open: async () => ({
      add: async (file) => stored.set(new URL(file, scope).href, "cached"),
      put: async () => { throw new Error("Storage full"); },
    }),
    match: async (request, options) => {
      lookups.push(options?.cacheName);
      const key = options?.ignoreSearch ? request.url.split("?")[0] : request.url;
      return stored.has(key) ? new Response(stored.get(key)) : undefined;
    },
  },
  fetch: async () => {
    if (offline) throw new Error("Offline");
    return new Response("live");
  },
});

for (const event of ["install", "activate"]) {
  let task;
  callbacks[event]({ waitUntil: (promise) => { task = promise; } });
  await task;
}
assert.deepEqual([...names], [active, "lsl-preferences", "other-site-v2"]);

function request(path, options = {}) {
  const req = new Request(new URL(path, scope), options);
  if (options.navigate) Object.defineProperty(req, "mode", { value: "navigate" });
  let response;
  callbacks.fetch({ request: req, respondWith: (promise) => { response = promise; } });
  return response;
}
for (const path of ["../Other/game.js", "https://example.net/LSL/", "api/user", "auth/login"]) {
  assert.equal(request(path), undefined);
}
assert.equal(request("media/video.mp4", { headers: { Range: "bytes=0-99" } }), undefined);
assert.equal(request("index.html", { method: "POST" }), undefined);
const asset = [...stored.keys()].find((key) => key.includes("/js/pages/home.js?v="));
assert.ok(asset);
assert.equal(await (await request(asset)).text(), "cached");
for (const path of [asset + "-next", "js/pulse/lslPulse.js", "data/shared/news-articles.json", "lsl-pulse.html"]) {
  assert.equal(await (await request(path)).text(), "live");
}
assert.equal(await (await request("index.html", { navigate: true })).text(), "live");
offline = true;
assert.equal(await (await request("player.html?id=example", { navigate: true })).text(), "cached");
assert.equal((await request("unknown.html", { navigate: true })).status, 503);
assert.ok(lookups.length > 0 && lookups.every((name) => name === active));
console.log("LSL cache isolation, release assets, quota failures and offline profiles passed.");
