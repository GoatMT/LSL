import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { joinWords, ordinal, plainText, readView, sharePlaces } from "../../js/features/statBook.js";

// All-Time Stats and Records share one set of tabs, filters and ranking rules (js/features/statBook.js).
const read = (file) => readFile(file, "utf8");
const [allTimePage, recordsPage, allTime, records, shared, allTimeCss, recordsCss, worker] = await Promise.all([
  "all-time.html", "records.html", "js/pages/allTime.js", "js/pages/records.js", "js/features/statBook.js",
  "css/pages/all-time.css", "css/pages/records.css", "service-worker.js",
].map(read));

// Equal numbers share a place, and the next place skips ahead.
const places = (values) => sharePlaces(values.map((value) => ({ value })), (row) => row.value).map((row) => row.place);
assert.deepEqual(places([9, 7, 7, 4]), [1, 2, 2, 4]);
assert.deepEqual(places([]), []);
assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "112th"]);
assert.equal(joinWords(["A", "B", "C"]), "A, B and C");
assert.equal(plainText("Kar\u00e9em "), "kareem");

// A link opens the same view, and a made-up choice falls back to the normal one.
const normal = { view: "players", season: "All", search: "" };
const allowed = { view: ["players", "teams"], season: ["All", "2026"] };
assert.deepEqual(readView(normal, allowed, "?view=teams&season=1999&search=ali&extra=1"), { view: "teams", season: "All", search: "ali" });
assert.deepEqual(readView(normal, allowed, ""), normal);

for (const [page, script] of [[allTimePage, "allTime"], [recordsPage, "records"]]) {
  assert.match(page, /css\/pages\/records\.css\?v=[\w.-]+/);
  assert.match(page, new RegExp(`js/pages/${script}\\.js\\?v=[\\w.-]+`));
}
assert.match(allTimePage, /css\/pages\/all-time\.css\?v=[\w.-]+/);

// The pages must say what each number means and be honest about what is missing.
assert.match(allTime, /What the numbers mean/);
assert.match(allTime, /no scorer on record/);
const stats = allTime.slice(allTime.indexOf("const STATS = {"), allTime.indexOf("const CUP_KEYS"));
assert.equal(stats.match(/\{ key: "/g).length, stats.match(/about: /g).length, "Every stat needs an explanation");
const book = records.slice(records.indexOf("const RECORDS = {"), records.indexOf("function gameResult"));
const ids = [...book.matchAll(/\{ id: "([\w-]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, "Record ids must be unique");
assert.equal(ids.length, book.match(/ title: "/g).length);
assert.match(book, /Needs at least \$\{MIN_GAMES_FOR_RATE\} games/);
assert.doesNotMatch(records, /\.slice\(0, 10\)/, "Rankings must stay whole so ties after tenth place are not hidden");

// Names reach the page as text, never as markup.
assert.match(shared, /value="\$\{escapeHTML\(value\)\}"/);
assert.match(allTime, /searching for "\$\{escapeHTML\(state\.search\.trim\(\)\)\}"/);
assert.match(records, /matches "\$\{escapeHTML\(query\)\}"/);

assert.match(allTimeCss, /@media \(max-width: 760px\)/);
assert.match(allTimeCss, /content: attr\(data-label\)/);
assert.match(allTimeCss, /prefers-reduced-motion: no-preference/);
assert.match(recordsCss, /@media \(max-width: 760px\)/);

assert.match(worker, /lsl-cache-v\d+/);
for (const file of ["all-time.html", "records.html"]) assert.ok(worker.includes(`"./${file}`), `${file} must work offline`);
for (const file of ["css/pages/all-time.css", "css/pages/records.css", "js/pages/allTime.js", "js/pages/records.js", "js/features/statBook.js"]) {
  assert.ok(worker.includes(`"./${file}?v=`), `${file} must work offline`);
}

console.log(`All-Time Stats and Records checks passed: ${ids.length} records, shared places for ties, links that keep their filters, explained stats, phone layout and offline files.`);
