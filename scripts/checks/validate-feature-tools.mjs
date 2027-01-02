import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { NAV_LINKS } from "../../js/core/config.js";
import { matchToCalendarEvent, buildIcsCalendar, googleCalendarUrl, parseCalendarDateKey } from "../../js/features/calendarLinks.js";
import { inspectMatchRecord } from "../../js/models/matchRecordModel.js";
import { buildSeasonComparison } from "../../js/models/seasonComparisonModel.js";
import { getUserCollections, isFollowed, recordRecentlyViewed, renderFollowButton, toggleFollow } from "../../js/features/userCollections.js";
import { scheduleMatches } from "../../js/models/tournamentData.js";

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.get(key) || null,
  setItem: (key, value) => values.set(key, String(value)),
};
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };
globalThis.window = { dispatchEvent() {} };

const complete = inspectMatchRecord({
  homeScore: 2,
  awayScore: 1,
  scorers: [{ name: "A", goals: 2 }, { name: "B", goals: 1 }],
  assists: [],
  shots: [],
  dataAvailability: { score: true, scorers: true, assists: true, shots: true },
});
assert.equal(complete.scorerTotalsMatch, true);
assert.equal(inspectMatchRecord({ homeScore: 1, awayScore: 0, scorers: null, dataAvailability: { score: true, scorers: false } }).scoringStatus, "Score recorded; scorers not recorded");
assert.equal(inspectMatchRecord({ homeScore: 2, awayScore: 0, scorers: [{ goals: 1 }], dataAvailability: { score: true, scorers: true } }).scorerTotalsMatch, false);
assert.equal(inspectMatchRecord({ homeScore: null, awayScore: null, dataAvailability: { score: false } }).scoreRecorded, false);
const scorerWithoutScore = inspectMatchRecord({ scorers: [{ goals: 1 }], dataAvailability: { score: false, scorers: true } });
assert.equal(scorerWithoutScore.scorerTotal, 1);
assert.equal(scorerWithoutScore.scoreboardTotal, null, "do not invent a score total when the score is missing");

const baseEntry = { type: "player", id: "test-player", name: "Test Player", href: "./player.html?id=test-player" };
assert.match(renderFollowButton(baseEntry), /aria-pressed="false"/);
assert.equal(toggleFollow(baseEntry), true);
assert.equal(isFollowed("player", "test-player"), true);
assert.equal(toggleFollow(baseEntry), false);
recordRecentlyViewed(baseEntry);
assert.equal(getUserCollections().recent[0].id, "test-player");
assert.equal(toggleFollow({ ...baseEntry, href: "javascript:alert(1)" }), null);

const allDayEvent = matchToCalendarEvent({ id: "no-time", date: "2026-06-13", division: "Seniors" }, { year: "2026" }, { home: "Home", away: "Away" });
assert.equal(allDayEvent.allDay, true);
const ics = buildIcsCalendar([allDayEvent]);
assert.match(ics, /DTSTART;VALUE=DATE:20260613/);
assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z/);
assert.doesNotMatch(ics, /T090000/);
assert.match(googleCalendarUrl(allDayEvent), /dates=20260613%2F20260614/);
const timed = matchToCalendarEvent({ id: "timed", date: "2026-06-13", time: "10:30 AM - 11:15 AM" }, { year: "2026" });
assert.equal(timed.allDay, false);
assert.equal(timed.start.getHours(), 10);
assert.equal(timed.end.getHours(), 11);
const timedStartOnly = matchToCalendarEvent({ id: "start-only", date: "2026-06-13", time: "10:30 AM" }, { year: "2026" });
assert.equal(timedStartOnly.end, null, "do not invent an end time when the source has only a kickoff");
assert.doesNotMatch(buildIcsCalendar([timedStartOnly]), /DTEND:/, "a source without an end time must not get an estimated duration");
const compactRange = matchToCalendarEvent({ id: "compact-range", date: "2026-07-11", time: "1:00-1:25 PM" }, { year: "2026" });
assert.equal(compactRange.start.getHours(), 13);
assert.equal(compactRange.end.getMinutes(), 25);
const textRange = matchToCalendarEvent({ id: "text-range", date: "2026-07-11", time: "9:00 AM to 9:45 AM" }, { year: "2026" });
assert.equal(textRange.end.getMinutes(), 45);
const onwards = matchToCalendarEvent({ id: "onwards", date: "2026-07-11", time: "2:45 PM onwards" }, { year: "2026" });
assert.equal(onwards.start.getHours(), 14);
assert.equal(onwards.end, null);
assert.equal(parseCalendarDateKey("Saturday, August 2, 2025"), "2025-08-02");
assert.equal(parseCalendarDateKey("Friday, August 2, 2025"), "", "reject an inconsistent source weekday");
assert.equal(parseCalendarDateKey("2026-02-30"), "", "reject impossible ISO dates");
const tournament2025 = JSON.parse(await readFile(new URL("../../data/2025/inter-madrasah-soccer-tournament/tournament.json", import.meta.url), "utf8"));
const tournament2026 = JSON.parse(await readFile(new URL("../../data/2026/inter-madrasah-soccer-tournament/tournament.json", import.meta.url), "utf8"));
assert.ok(scheduleMatches(tournament2025).length > 0);
const tournamentGames = scheduleMatches(tournament2026);
assert.equal(tournamentGames.length, 18);
assert.equal(tournamentGames.filter(match => match.round === "Final").length, 1);
assert.equal(tournamentGames.find(match => match.round === "Final").time, "5:50-6:20 PM");
const imt2026Match = scheduleMatches(tournament2026)[0];
const imtCalendarEvent = matchToCalendarEvent({ ...imt2026Match, date: tournament2026.event.isoDate }, { year: "2026", event: tournament2026.event }, { home: imt2026Match.homeTeamName, away: imt2026Match.awayTeamName });
assert.equal(imtCalendarEvent.start.getHours(), 9);
assert.equal(imtCalendarEvent.end.getMinutes(), 25);
assert.equal(imtCalendarEvent.location, `${tournament2026.event.venue}, ${tournament2026.event.address}`);

const comparison = buildSeasonComparison({
  year: "2026",
  teams: [
    { id: "a", name: "Alpha FC", division: "Seniors" },
    { id: "b", name: "Beta FC", division: "Seniors" },
  ],
  matches: [
    { id: "m1", stage: "regular", division: "Seniors", homeTeamId: "a", awayTeamId: "b", homeScore: 2, awayScore: 1, scorers: [{ playerId: "p1", name: "Scorer", goals: 2 }, { playerId: "p2", name: "Player Two", goals: 1 }], dataAvailability: { score: true, scorers: true } },
    { id: "m2", stage: "regular", division: "Seniors", homeTeamId: "b", awayTeamId: "a", homeScore: null, awayScore: null, winnerId: "b", scorers: null, dataAvailability: { score: false, scorers: false } },
  ],
}, { division: "Seniors" });
assert.equal(comparison.goals, 3);
assert.equal(comparison.scoredMatches, 1);
assert.equal(comparison.standings[0].rows[0].teamId, "a");
assert.equal(comparison.topScorers[0].goals, 2);

const actualSeasonTotals = [];
for (const year of ["2024", "2025", "2026"]) {
  const [seniorTeams, juniorTeams, seniorMatches, juniorMatches] = await Promise.all([
    readFile(new URL(`../../data/${year}/seniors/teams.json`, import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL(`../../data/${year}/juniors/teams.json`, import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL(`../../data/${year}/seniors/matches.json`, import.meta.url), "utf8").then(JSON.parse),
    readFile(new URL(`../../data/${year}/juniors/matches.json`, import.meta.url), "utf8").then(JSON.parse),
  ]);
  const actualData = {
    year,
    teams: [...(seniorTeams.teams || []), ...(juniorTeams.teams || [])],
    matches: [...(seniorMatches.matches || []), ...(juniorMatches.matches || [])].map((match) => ({
      ...match,
      dataAvailability: {
        score: match.homeScore != null && match.awayScore != null && Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore)),
        scorers: match.scorers != null,
        assists: match.assists != null,
        shots: match.shots != null,
      },
    })),
  };
  const snapshot = buildSeasonComparison(actualData, { division: "All" });
  const sourceScoredCount = actualData.matches.filter((match) => ["regular", "playoffs"].includes(match.stage) && match.dataAvailability.score).length;
  const sourceGoals = actualData.matches.filter((match) => ["regular", "playoffs"].includes(match.stage) && match.dataAvailability.score)
    .reduce((sum, match) => sum + Number(match.homeScore) + Number(match.awayScore), 0);
  assert.equal(snapshot.scoredMatches, sourceScoredCount, `${year}: comparison only includes complete scorelines`);
  assert.equal(snapshot.goals, sourceGoals, `${year}: goals match recorded scorelines`);
  actualSeasonTotals.push(`${year}: ${snapshot.scoredMatches} scored matches, ${snapshot.goals} goals`);
}

for (const [label, file] of [
  ["My LSL", "my-lsl.html"],
  ["LSL Timeline", "lsl-timeline.html"],
  ["Calendar", "calendar.html"],
]) {
  assert.ok(NAV_LINKS.some((link) => link.label === label && link.href === file), `${label} is in More navigation`);
  const html = await readFile(new URL(`../../${file}`, import.meta.url), "utf8");
  assert.match(html, /feature-tools\.css/);
}
const calendarSource = await readFile(new URL("../../js/pages/calendar.js", import.meta.url), "utf8");
assert.match(calendarSource, /createTournamentEvents/);
assert.match(calendarSource, /Inter-Madrasah/);
const tournamentPageSource = await readFile(new URL("../../js/pages/tournament.js", import.meta.url), "utf8");
assert.match(tournamentPageSource, /URLSearchParams\(window\.location\.search\)\.get\("season"\)/);

const corrections = JSON.parse(await readFile(new URL("../../data/shared/stat-corrections.json", import.meta.url), "utf8"));
assert.deepEqual(corrections.corrections, [], "no historical correction records are invented");
console.log(`Feature checks passed: local follows/recent history, honest score auditing, source-backed comparisons (${actualSeasonTotals.join("; ")}), timed/all-day ICS, navigation, and empty correction register.`);
