import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { posix } from "node:path";

const [page, html, css, config, navbar, main, worker, tournament] = await Promise.all([
  readFile("js/pages/liveAudioPage.js", "utf8"),
  readFile("live-audio.html", "utf8"),
  readFile("css/pages/live-audio.css", "utf8"),
  readFile("js/core/config.js", "utf8"),
  readFile("components/navbar.js", "utf8"),
  readFile("js/core/layout.js", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/pages/tournament.js", "utf8"),
]);

assert.match(page, /https:\/\/emasjidlive\.co\.uk\/miniplayer\/flemindonmusalla\?theme=light/);
assert.doesNotMatch(page, /\.m3u8|\.mp3|\.aac|\.mp4/);
assert.doesNotMatch(page, /allow="[^"]*autoplay|autoplay\s*=/i);
assert.match(page, /Flemingdon Musalla live audio player/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/listen\/flemindonmusalla/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/recordings\/flemindonmusalla/);
assert.match(page, /published by the Musalla/);
assert.match(html, /class="live-audio-page"/);
assert.match(html, /live-audio\.css\?v=[\w.-]+/);
assert.match(html, /liveAudioPage\.js\?v=[\w.-]+/);
assert.match(config, /Flemingdon Live[\s\S]*live-audio\.html/);
assert.match(config, /label: "Flemingdon Live", href: "live-audio\.html", group: "Info"/);
assert.match(navbar, /const secondary = NAV_LINKS\.filter\(\(link\) => link\.group !== "Main"\)/);
assert.match(navbar, /\$\{secondary[\s\S]*?nav-dropdown-menu/);
assert.match(navbar, /if \(isOpen && toggle\?\.getClientRects\(\)\.length\)/);
assert.doesNotMatch(main, /initGlobalAudioDock|liveAudioDock\.js/);
assert.doesNotMatch(tournament, /initGlobalAudioDock|liveAudioDock\.js/);
assert.match(worker, /lsl-cache-v\d+/);
assert.match(worker, /\.\/live-audio\.html/);
assert.match(worker, /\.\/css\/base\/site-redesign\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/components\/navbar\.js\?v=[\w.-]+/);
assert.doesNotMatch(worker, /liveAudioDock\.js/);
assert.match(worker, /\.\/css\/pages\/live-audio\.css\?v=[\w.-]+/);
assert.match(worker, /\.\/js\/pages\/liveAudioPage\.js\?v=[\w.-]+/);
assert.match(css, /@media \(max-width: 600px\)/);
assert.doesNotMatch(css, /lsl-audio-dock/);
assert.match(css, /\.live-audio-player-frame iframe/);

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
  assert.equal(loadsDock, false, `${pageName} should not load the shared LOK Live Audio dock`);
  dockCoveredPages += 1;
}
assert.ok(dockCoveredPages >= 44, `Expected to check every public page; found ${dockCoveredPages}`);
console.log(`Flemingdon Live is menu-only. Checked ${dockCoveredPages} other pages for the retired dock.`);
