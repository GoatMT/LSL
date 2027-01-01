import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("../../", import.meta.url));
globalThis.fetch = async (request) => {
  const relativePath = String(request).replace(/^\.\//, "").replaceAll("/", "\\");
  try {
    const body = await readFile(resolve(siteRoot, relativePath), "utf8");
    return { ok: true, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, statusText: "Not Found" };
  }
};

const { loadAllSeasons } = await import("../../js/core/dataLoader.js");
const [partners, seasons, page, moduleSource, styles, config, serviceWorker] = await Promise.all([
  readFile(resolve(siteRoot, "data/shared/partners.json"), "utf8").then(JSON.parse),
  loadAllSeasons(["2024", "2025", "2026"], ["teams"]),
  readFile(resolve(siteRoot, "unites.html"), "utf8"),
  readFile(resolve(siteRoot, "js/pages/unites.js"), "utf8"),
  readFile(resolve(siteRoot, "css/pages/unites.css"), "utf8"),
  readFile(resolve(siteRoot, "js/core/config.js"), "utf8"),
  readFile(resolve(siteRoot, "service-worker.js"), "utf8"),
]);

assert.equal(partners.partners.length, 1, "the known footer partner is recorded once");
assert.equal(partners.partners[0].name, "Lantern of Knowledge Academy");
assert.equal(partners.partners[0].seasons, null, "unrecorded partnership seasons remain unknown");
// Sponsors confirmed by the league owner on 2027-01-01: the 2025 Inter-Madrasah team, and every league team.
const sponsoredTeams = [];
assert.equal(new Set(partners.sponsors.map((sponsor) => sponsor.id)).size, partners.sponsors.length, "sponsor ids are unique");
for (const sponsor of partners.sponsors) {
  assert.ok(sponsor.name && sponsor.supported.length, `${sponsor.id} has a name and something it sponsored`);
  for (const image of [sponsor.logo, sponsor.photo].filter(Boolean)) await access(resolve(siteRoot, image.replace(/^\.\//, "")));
  for (const day of sponsor.supported.filter((item) => item.date)) assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/);
  for (const link of [sponsor.website, sponsor.instagram].filter(Boolean)) assert.match(link, /^https:\/\//);
  if (sponsor.phone) assert.match(sponsor.phone, /^\d{3}-\d{3}-\d{4}$/);
  sponsoredTeams.push(...sponsor.supported.filter((item) => item.teamId).map((item) => `${item.season}|${item.teamId}`));
}
assert.doesNotMatch(moduleSource, /jersey/i, "the jersey photo stays off the site");
await access(resolve(siteRoot, partners.partners[0].logo.replace(/^\.\//, "")));

assert.deepEqual(sponsoredTeams.sort(), seasons.flatMap((season) => (season.teams || []).map((team) => `${season.year}|${team.id}`)).sort(), "every team has exactly one sponsor");

const teamCount = seasons.reduce((total, season) => total + (season.teams || []).length, 0);
assert.ok(teamCount > 0, "historical team identities load from real season data");
for (const season of seasons) {
  for (const team of season.teams || []) {
    assert.ok(team.id && team.name, "team archive entries retain stable ids and names");
    if (team.logo) await access(resolve(siteRoot, team.logo.replace(/^\.\//, "")));
  }
}

assert.match(page, /\| Sponsors</);
assert.match(page, /unites\.css\?v=[\w.-]+/);
assert.match(page, /unites\.js\?v=[\w.-]+/);
assert.match(moduleSource, /data-team-sponsors/);
assert.match(moduleSource, /aria-pressed/);
assert.match(styles, /@media \(max-width: 620px\)/);
assert.match(styles, /prefers-reduced-motion/);
assert.match(config, /label: "Sponsors", href: "unites\.html"/);
assert.match(serviceWorker, /lsl-cache-v\d+/);
assert.match(serviceWorker, /\.\/unites\.html/);
assert.match(serviceWorker, /\.\/data\/shared\/partners\.json/);
assert.match(serviceWorker, /\.\/js\/pages\/unites\.js\?v=[\w.-]+/);
assert.match(serviceWorker, /\/js\/pages\/unites\.js/);

console.log(`Sponsors page checks passed: ${partners.sponsors.length} sponsors cover all ${teamCount} teams, with their logos and links.`);
