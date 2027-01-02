import assert from "node:assert/strict";
import { fixtureState, kickoff, leagueMinute, matchdayFeed, pickKey, pickPoints, validPick } from "../../js/models/matchday.js";

const scheduled = {
  id: "fixture", date: "2027-06-05", time: "10:30 AM - 11:15 AM", status: "Scheduled",
  homeTeamId: "a", awayTeamId: "b", homeScore: null, awayScore: null,
};
const saved = Date.parse("2027-06-05T14:29:59Z");
const before = leagueMinute(saved);
const start = leagueMinute(saved + 1000);
const after = leagueMinute(saved + 3600000);
assert.equal(before, "2027-06-05T10:29");
assert.equal(leagueMinute(Date.parse("2027-01-05T14:30Z")), "2027-01-05T09:30");
assert.equal(kickoff(scheduled), start);
assert.equal(kickoff({ ...scheduled, time: "12 PM" }), "2027-06-05T12:00");
assert.equal(kickoff({ ...scheduled, time: "17:30" }), "2027-06-05T17:30");
assert.equal(fixtureState(scheduled, before), "open");
assert.equal(fixtureState(scheduled, start), "closed");
assert.equal(fixtureState({ ...scheduled, time: "TBA" }, before), "untimed");
for (const patch of [{ status: "Postponed" }, { projected: true }, { activityTitle: "Warm up" },
  { awayTeamId: "TBD" }, { homeScore: 0 }, { date: "2027-02-30" }, { time: "25:77" }]) {
  assert.notEqual(fixtureState({ ...scheduled, ...patch }, before), "open");
}
const final = { ...scheduled, status: "Complete", homeScore: 2, awayScore: 1 };
const exact = { home: 2, away: 1, saved };
assert.equal(pickPoints(final, exact, after), 3);
assert.equal(pickPoints(final, { ...exact, home: 3 }, after), 1);
assert.equal(pickPoints(final, { ...exact, home: 0 }, after), 0);
assert.equal(pickPoints({ ...final, homeScore: 1, winnerId: "a" }, { ...exact, home: 0, away: 0 }, after), 1);
assert.equal(pickPoints(final, exact, before), null);
assert.equal(pickPoints(final, { ...exact, saved: saved + 1000 }, after), null);
for (const patch of [{ status: "Live" }, { status: "Cancelled" }, { status: "Scheduled" }, { verified: false },
  { provisional: true }, { resultVerified: false }, { forfeit: true }, { homeScore: null }, { projected: true }]) {
  assert.equal(pickPoints({ ...final, ...patch }, exact, after), null);
}
assert.ok(!validPick({ ...exact, home: -1 }));
assert.ok(!validPick({ ...exact, away: 1.5 }));
assert.notEqual(pickKey(2027, scheduled), pickKey(2027, { ...scheduled, awayTeamId: "c" }));
assert.notEqual(pickKey(2027, scheduled), pickKey(2028, scheduled));
const season = {
  year: "2027",
  players: [{ id: "player", teamId: "c", previousTeamId: "a", tradeEffectiveDate: "2027-06-06" }],
  matches: [final, { ...scheduled, id: "old", date: "2027-06-12" },
    { ...scheduled, id: "new", homeTeamId: "c", date: "2027-06-12" }],
  photos: [{ imageUrl: "x", matchId: "fixture" }, { imageUrl: "y", matchId: "old" }],
};
const news = [{ id: "league", date: "2027-06-01", headline: "League" },
  { id: "story", date: "2027-05-01", headline: "Story", playerProfiles: { id: "player" } }];
const feed = matchdayFeed([season], [{ type: "player", id: "player", name: "Test" }], news, after);
assert.deepEqual(feed.upcoming.map(row => row.match.id), ["new"]);
assert.deepEqual(feed.results.map(row => row.match.id), ["fixture"]);
assert.deepEqual(feed.photos.map(row => row.photo.imageUrl), ["x"]);
assert.equal(feed.updates.length, 2);
assert.equal(matchdayFeed([season], [], news, after).results.length, 0);
assert.equal(matchdayFeed([season], [{ type: "team", id: "a", name: "A" }], news, after).upcoming[0].match.id, "old");
console.log("Matchday feed, kickoff locks and prediction scoring passed.");
