import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { posix } from "node:path";

const [dock, page, html, css, config, navbar, main, worker, tournament] = await Promise.all([
  readFile("components/liveAudioDock.js", "utf8"),
  readFile("js/pages/liveAudioPage.js", "utf8"),
  readFile("live-audio.html", "utf8"),
  readFile("css/pages/live-audio.css", "utf8"),
  readFile("js/core/config.js", "utf8"),
  readFile("components/navbar.js", "utf8"),
  readFile("js/core/layout.js", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/pages/tournament.js", "utf8"),
]);

assert.match(dock, /https:\/\/emasjidlive\.co\.uk\/miniplayer\/flemindonmusalla\?theme=light/);
assert.match(dock, /aria-expanded/);
assert.match(dock, /panel\.hidden/);
assert.match(dock, /frameSlot\.replaceChildren\(\)/);
assert.match(dock, /matchMedia\?\.\("\(max-width: 600px\)"\)/);
assert.match(dock, /if \(isMobile\)[\s\S]*?existingDock\?\.querySelector\("\[data-audio-frame-slot\]"\)\?\.replaceChildren\(\)[\s\S]*?existingDock\?\.remove\(\)[\s\S]*?return;/);
assert.match(dock, /setOpen\(dockWasOpened\(\)\)/, "the player starts closed unless it was left open");
assert.match(dock, /classList\.toggle\?\.\("lsl-audio-expanded", open\)/);
assert.match(dock, /live-audio\.css\?v=[\w.-]+/);
assert.doesNotMatch(`${dock}\n${page}`, /\.m3u8|\.mp3|\.aac|\.mp4/);
assert.doesNotMatch(`${dock}\n${page}`, /allow="[^"]*autoplay|autoplay\s*=/i);
assert.match(page, /Flemingdon Musalla live audio player/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/listen\/flemindonmusalla/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/recordings\/flemindonmusalla/);
assert.match(page, /published by the Musalla/);
assert.match(html, /class="live-audio-page"/);
assert.match(html, /live-audio\.css\?v=[\w.-]+/);
assert.match(html, /liveAudioPage\.js\?v=[\w.-]+/);
assert.match(config, /Flemingdon Live[\s\S]*live-audio\.html/);
assert.match(config, /label: "Flemingdon Live", href: "live-audio\.html", group: "Info"/);
assert.match(navbar, /const secondary = NAV_LINKS\.filter\(\(link\) => !MAIN_NAV_HREFS\.has\(link\.href\)\)/);
assert.match(navbar, /\$\{secondary[\s\S]*?nav-dropdown-menu/);
assert.match(navbar, /window\.matchMedia\?\.\("\(max-width: 1040px\)"\)\?\.matches \?\? window\.innerWidth <= 1040/);
assert.match(main, /initGlobalAudioDock\(\)/);
assert.match(main, /liveAudioDock\.js\?v=[\w.-]+/);
assert.match(tournament, /liveAudioDock\.js\?v=[\w.-]+/);
assert.match(tournament, /initGlobalAudioDock\(\)/);
assert.match(worker, /lsl-cache-v\d+/);
assert.match(worker, /\.\/live-audio\.html/);
assert.match(worker, /\.\/css\/base\/site-redesign\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/components\/navbar\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/components\/liveAudioDock\.js\?v=[\w.-]+/);
assert.match(worker, /\.\/css\/pages\/live-audio\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/js\/pages\/liveAudioPage\.js\?v=[\w.-]+/);
assert.match(css, /@media \(max-width: 600px\)/);
assert.match(css, /\.lsl-audio-dock\s*\{\s*display:\s*none\s*!important;/);
assert.match(css, /body\.has-lsl-audio-dock:not\(\.live-audio-page\)\s*\{\s*padding-bottom:\s*0;/);
assert.match(css, /body\.has-lsl-audio-dock:not\(\.live-audio-page\) \.site-footer\s*\{\s*padding-bottom:\s*calc\(82px/);
assert.match(css, /body\.has-lsl-audio-dock\.lsl-audio-expanded:not\(\.live-audio-page\) \.site-footer\s*\{\s*padding-bottom:\s*calc\(266px/);
assert.match(css, /prefers-reduced-motion: reduce/);

const rootPages = (await readdir(".")).filter((file) => file.endsWith(".html"));
let dockCoveredPages = 0;
for (const pageName of rootPages) {
  const source = await readFile(pageName, "utf8");
  if (/class="live-audio-page"/.test(source)) continue;
  const entries = [...source.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
    .map((match) => match[1].split("?")[0].replace(/^\.\//, ""));
  const visited = new Set();
  const pending = [...entries];
  let loadsDock = false;
  while (pending.length) {
    const modulePath = pending.pop();
    if (!modulePath || visited.has(modulePath)) continue;
    visited.add(modulePath);
    if (modulePath === "components/liveAudioDock.js") {
      loadsDock = true;
      break;
    }
    const moduleSource = await readFile(modulePath, "utf8");
    for (const match of moduleSource.matchAll(/(?:\bfrom\s*|\bimport\s*)["']([^"']+\.js(?:\?[^"']*)?)["']/g)) {
      const specifier = match[1].split("?")[0];
      if (specifier.startsWith(".")) {
        pending.push(posix.normalize(posix.join(posix.dirname(modulePath), specifier)));
      }
    }
  }
  assert.equal(loadsDock, true, `${pageName} should load the shared LOK Live Audio dock`);
  dockCoveredPages += 1;
}
assert.ok(dockCoveredPages >= 44, `Expected the dock on every non-IMST LSL page; found ${dockCoveredPages}`);

const makeElement = (tagName) => ({
  tagName,
  dataset: {},
  children: [],
  listeners: new Map(),
  attributes: new Map(),
  hidden: false,
  setAttribute(name, value) { this.attributes.set(name, value); },
  addEventListener(name, callback) {
    const callbacks = this.listeners.get(name) || [];
    callbacks.push(callback);
    this.listeners.set(name, callbacks);
  },
  append(child) { child.parentElement = this; this.children.push(child); },
  replaceChildren() { this.children = []; },
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((item) => item !== this);
  },
  focus() {},
  get firstElementChild() { return this.children[0] || null; },
});

const mediaListeners = [];
const viewport = {
  matches: true,
  addEventListener(type, callback) {
    if (type === "change") mediaListeners.push(callback);
  },
};
const head = makeElement("head");
const body = makeElement("body");
const bodyClasses = new Set();
body.classList = {
  add(value) { bodyClasses.add(value); },
  remove(value) { bodyClasses.delete(value); },
  toggle(value, force) {
    const shouldAdd = force ?? !bodyClasses.has(value);
    if (shouldAdd) bodyClasses.add(value);
    else bodyClasses.delete(value);
    return shouldAdd;
  },
  contains(value) { return bodyClasses.has(value); },
};
const dockParts = new Map();
const fakeDocument = {
  body,
  head,
  documentElement: { dataset: {} },
  createElement: (tagName) => makeElement(tagName),
  addEventListener() {},
  querySelector(selector) {
    if (selector.startsWith('link[href="')) {
      const href = selector.slice(11, -2);
      return head.children.find((item) => item.href === href) || null;
    }
    if (selector === "[data-global-live-audio]") return body.children.find((item) => item.dataset.globalLiveAudio !== undefined) || null;
    return null;
  },
};
fakeDocument.createElement = (tagName) => {
  const element = makeElement(tagName);
  if (tagName === "aside") {
    const toggle = makeElement("button");
    const panel = makeElement("div");
    const slot = makeElement("div");
    const fullLink = makeElement("a");
    element.querySelector = (selector) => ({
      "[data-audio-toggle]": toggle,
      "[data-audio-panel]": panel,
      "[data-audio-frame-slot]": slot,
      ".lsl-audio-full-link": fullLink,
    })[selector] || null;
    element.remove = () => { body.children = body.children.filter((item) => item !== element); };
    dockParts.set("parts", { slot, toggle });
  }
  return element;
};
globalThis.document = fakeDocument;
globalThis.window = {
  innerWidth: 375,
  matchMedia: () => viewport,
};
const { initGlobalAudioDock } = await import("../../components/liveAudioDock.js");
initGlobalAudioDock();
assert.equal(body.children.some((item) => item.dataset.globalLiveAudio !== undefined), false, "mobile does not mount the dock or iframe");

viewport.matches = false;
mediaListeners.at(-1)();
assert.equal(body.children.some((item) => item.dataset.globalLiveAudio !== undefined), true, "desktop restores the dock");
assert.equal(dockParts.get("parts").slot.firstElementChild, null, "the player starts closed and loads nothing");
assert.equal(bodyClasses.has("lsl-audio-expanded"), false, "a closed player reserves no footer area");
dockParts.get("parts").toggle.listeners.get("click")[0]();
assert.equal(dockParts.get("parts").slot.firstElementChild?.tagName, "iframe", "opening it loads the player iframe");
assert.equal(bodyClasses.has("lsl-audio-expanded"), true, "expanded player marks its reserved footer area");
dockParts.get("parts").toggle.listeners.get("click")[0]();
assert.equal(bodyClasses.has("lsl-audio-expanded"), false, "collapsing player releases expanded footer clearance");
assert.equal(dockParts.get("parts").slot.firstElementChild, null, "collapsing player unloads the iframe");
dockParts.get("parts").toggle.listeners.get("click")[0]();
assert.equal(bodyClasses.has("lsl-audio-expanded"), true, "reopening player restores its footer clearance");

viewport.matches = true;
mediaListeners.at(-1)();
assert.equal(dockParts.get("parts").slot.firstElementChild, null, "switching to mobile unloads the iframe");
assert.equal(body.children.some((item) => item.dataset.globalLiveAudio !== undefined), false, "switching to mobile removes the dock");
assert.equal(bodyClasses.has("has-lsl-audio-dock"), false, "mobile leaves no bottom spacer class");
assert.equal(bodyClasses.has("lsl-audio-expanded"), false, "mobile clears expanded footer spacing");

console.log(`Live audio checks passed: ${dockCoveredPages} pages load the shared dock, Flemingdon Live is in More, footer clearance follows dock state, mobile unload/removal works, and cache/reduced-motion checks pass.`);
