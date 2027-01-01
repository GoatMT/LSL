import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [recap, bracket, bracketCss, calendar, hall, styles, worker, dates, main] = await Promise.all([
  readFile("js/pages/seasonRecap.js", "utf8"),
  readFile("components/playoffBracket.js", "utf8"),
  readFile("css/pages/playoff-bracket.css", "utf8"),
  readFile("js/pages/calendar.js", "utf8"),
  readFile("js/pages/hallOfFame.js", "utf8"),
  readFile("css/base/site-redesign.css", "utf8"),
  readFile("service-worker.js", "utf8"),
  readFile("js/core/seasonDates.js", "utf8"),
  readFile("js/pages/home.js", "utf8"),
]);

assert.doesNotMatch(recap, /lookup:\s*"2nd Place Team"|label:\s*"2nd Place Team"/);
assert.match(recap, /class="team-player-row recap-scorer-row"/);
assert.match(recap, /class="recap-scorer-team"/);
assert.match(recap, /class="recap-scorer-stat"/);
assert.match(bracket, /<details class="bracket-details"><summary>Scorers &amp; match details<\/summary>/);
assert.match(bracketCss, /\.bracket-details summary::before/);
assert.match(bracketCss, /\.bracket-details\[open\] summary::before/);
assert.match(bracketCss, /@media \(prefers-reduced-motion: reduce\)/);
assert.match(calendar, /data-calendar-day="\$\{key\}" aria-controls="calendar-selected-events"/);
assert.match(calendar, /id="calendar-selected-events"/);
assert.match(calendar, /render\("#calendar-selected-day-title"\)/);
assert.match(calendar, /focusTarget\?\.scrollIntoView/);
assert.ok(calendar.indexOf('id="calendar-selected-events"') < calendar.indexOf("${renderSeasonDateNotes()}"), "Past Season Dates is the final calendar section");
assert.ok(dates.indexOf('isoDate: "2027-05-24"') < dates.indexOf('isoDate: "2027-06-02"'), "2027 expected dates start in chronological order");
assert.ok(dates.indexOf('isoDate: "2027-06-02"') < dates.indexOf('isoDate: "2027-06-05"'), "2027 first week follows the June 2 planning dates");
assert.match(calendar, /seasonDates\.js\?v=[\w.-]+/);
assert.match(main, /seasonDates\.js\?v=[\w.-]+/);
assert.match(hall, /const LEGACY_HOF_CANDIDATE_NOTES = \[/);
assert.match(hall, /let HALL_OF_FAME_CLASS = \[\]/);
assert.match(hall, /member\.inducted === true && Number\(career\?\.gamesPlayed\) > 0 && !activePlayerIds\.has\(member\.id\)/);
assert.match(hall, /No players are currently inducted/);
assert.match(hall, /Retirement alone is not enough/);
assert.match(hall, /HALL_OF_FAME_CLASS = eligibleHallOfFameClass\(allData\)/);
assert.match(styles, /\.nav-links\.open\s*\{[\s\S]*?position:\s*relative/);
assert.match(styles, /\.nav-dropdown-menu\s*\{[\s\S]*?width:\s*min\(340px, calc\(100vw - 32px\)\)/);
assert.match(styles, /\.recap-scorer-team\s*\{[\s\S]*?grid-column:\s*1 \/ -1/);
assert.match(styles, /\.recap-scorer-stat\s*\{[\s\S]*?border:\s*1px solid var\(--ls-border-soft\)/);
assert.match(worker, /lsl-cache-v\d+/);

console.log("Recap, playoff disclosure, Selected Day calendar, Hall of Fame eligibility, and navigation overlap checks passed.");
