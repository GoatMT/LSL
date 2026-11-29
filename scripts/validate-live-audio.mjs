import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [dock, page, html, css, config, main, worker, tournament] = await Promise.all([
  readFile("components/liveAudioDock.js", "utf8"),
  readFile("js/liveAudioPage.js", "utf8"),
  readFile("live-audio.html", "utf8"),
  readFile("css/live-audio.css", "utf8"),
  readFile("js/config.js", "utf8"),
  readFile("js/main.js", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/tournament.js", "utf8"),
]);

assert.match(dock, /https:\/\/emasjidlive\.co\.uk\/miniplayer\/flemindonmusalla\?theme=light/);
assert.match(dock, /aria-expanded/);
assert.match(dock, /panel\.hidden/);
assert.match(dock, /frameSlot\.replaceChildren\(\)/);
assert.match(dock, /setOpen\(true\)/);
assert.doesNotMatch(`${dock}\n${page}`, /\.m3u8|\.mp3|\.aac|\.mp4/);
assert.doesNotMatch(`${dock}\n${page}`, /allow="[^"]*autoplay|autoplay\s*=/i);
assert.match(page, /Flemingdon Musalla live audio player/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/listen\/flemindonmusalla/);
assert.match(page, /https:\/\/emasjidlive\.co\.uk\/recordings\/flemindonmusalla/);
assert.match(page, /published by the Musalla/);
assert.match(html, /class="live-audio-page"/);
assert.match(html, /liveAudioPage\.js\?v=20261129-imasjid1/);
assert.match(config, /Flemingdon Live[\s\S]*live-audio\.html/);
assert.match(main, /initGlobalAudioDock\(\)/);
assert.match(tournament, /liveAudioDock\.js\?v=20261129-imasjid1/);
assert.match(tournament, /initGlobalAudioDock\(\)/);
assert.match(worker, /lsl-cache-v155/);
assert.match(worker, /\.\/live-audio\.html/);
assert.match(worker, /\.\/components\/liveAudioDock\.js\?v=20261129-imasjid1/);
assert.match(worker, /\.\/js\/liveAudioPage\.js\?v=20261129-imasjid1/);
assert.match(css, /@media \(max-width: 600px\)/);
assert.match(css, /prefers-reduced-motion: reduce/);

console.log("Live audio checks passed: official embed, click-to-load playback, recordings link, shared dock, full page, responsive styles, and cache wiring.");
