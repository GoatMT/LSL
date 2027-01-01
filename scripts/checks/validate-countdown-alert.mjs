// The words of the emergency alert, counted in Toronto time.
import assert from "node:assert/strict";
import { countdownAlert } from "../../js/models/countdownAlert.js";

const at = (time) => new Date(time);
const games = [
  { date: "2027-06-04", homeTeamName: "X", awayTeamName: "Y", status: "Cancelled" },
  { date: "2027-06-05", time: "10:00 AM - 10:45 AM", homeTeamName: "B", awayTeamName: "C" },
  { date: "2027-06-05", time: "9:15 AM - 10:00 AM", homeTeamName: "A", awayTeamName: "D" },
  { date: "2027-06-12", homeTeamName: "E", awayTeamName: "F" },
];
const next = (time, list = games) => countdownAlert("nextGame", list, at(time));

// 10 PM on June 1 in Toronto is already June 2 in London.
assert.equal(next("2027-06-02T02:00:00Z").title, "Next LSL game is in 4 days");
assert.equal(next("2027-06-02T02:00:00Z").body, "A vs D, Saturday, June 5 at 9:15 AM.");
assert.equal(next("2027-06-05T02:00:00Z").title, "Next LSL game is tomorrow");
assert.equal(next("2027-06-05T13:20:00Z").body, "B vs C, Saturday, June 5 at 10:00 AM.", "a game that started is skipped");
assert.equal(next("2027-06-06T16:00:00Z").body, "E vs F, Saturday, June 12.", "no made-up time");
assert.equal(next("2027-06-02T16:00:00Z", games.map((game) => ({ ...game, homeScore: 1, awayScore: 0 }))), null, "played games are skipped");
assert.equal(next("2027-06-02T16:00:00Z", null), null);

assert.equal(countdownAlert("seasonStart", null, at("2027-01-02T03:00:00Z")).title, "155 days until the 2027 LSL season");
assert.match(countdownAlert("seasonStart", null, at("2027-01-02T03:00:00Z")).body, /Combine Day is expected on Monday, May 24, in 143 days\.$/);
assert.equal(countdownAlert("seasonStart", null, at("2027-06-05T02:00:00Z")).title, "The 2027 LSL season starts tomorrow");
assert.doesNotMatch(countdownAlert("seasonStart", null, at("2027-06-01T12:00:00Z")).body, /Combine/);
assert.equal(countdownAlert("seasonStart", null, at("2027-07-01T12:00:00Z")), null);
assert.equal(countdownAlert("anything", games), null);

console.log("Countdown alert checks passed: Toronto days, next unplayed game, season start, and nothing invented.");
