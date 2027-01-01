// Copied by scripts/copy-to-functions.mjs. Edit js/models/countdownAlert.js instead.
import { SITE } from "../core/config.js";
import { isCompletedMatch, matchStartMinutes } from "../core/leagueEngine.js";
import { COMBINE_DAY, SEASON_START } from "../core/seasonDates.js";

// The words of the emergency alert. The admin page shows them as a preview and
// scripts/send-alerts.mjs writes them again when it sends, so the count is never old.
// Days are always counted in Toronto time, wherever this runs.
export const COUNTDOWN_KINDS = {
  nextGame: "Countdown to the next game",
  seasonStart: "Countdown to the new season",
};

function torontoNow(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const dayName = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const inDays = (days) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

function nextGame(matches, now) {
  const today = torontoNow(now);
  const upcoming = (matches || [])
    .filter((match) => /^\d{4}-\d{2}-\d{2}$/.test(match.date || "") && match.homeTeamName && match.awayTeamName)
    .filter((match) => !isCompletedMatch(match) && !/cancel|postpone/i.test(match.status || ""))
    .filter((match) => match.date > today.date || (match.date === today.date && (!match.time || matchStartMinutes(match.time) > today.minutes)))
    .sort((a, b) => a.date.localeCompare(b.date) || matchStartMinutes(a.time) - matchStartMinutes(b.time));
  const [first] = upcoming;
  if (!first) return null;
  const time = String(first.time || "").split(/\s+(?:-|to|–)\s+/i)[0].trim();
  return {
    title: `Next LSL game is ${inDays(dayNumber(first.date) - dayNumber(today.date))}`,
    body: `${first.homeTeamName} vs ${first.awayTeamName}, ${dayName(first.date)}${time ? ` at ${time}` : ""}.`,
    url: "./matches.html",
  };
}

function seasonStart(now) {
  const today = torontoNow(now).date;
  const left = dayNumber(SEASON_START) - dayNumber(today);
  if (left < 0) return null;
  const combine = dayNumber(COMBINE_DAY) - dayNumber(today);
  return {
    title: left > 1 ? `${left} days until the ${SEASON_START.slice(0, 4)} LSL season` : `The ${SEASON_START.slice(0, 4)} LSL season starts ${inDays(left)}`,
    body: `Week 1 is expected on ${dayName(SEASON_START)}.${combine >= 0 ? ` Combine Day is expected on ${dayName(COMBINE_DAY)}, ${inDays(combine)}.` : ""}`,
    url: "./signup.html",
  };
}

// { title, body, url }, or null when there is nothing to count down to.
export function countdownAlert(kind, matches, now = new Date()) {
  if (kind === "nextGame") return nextGame(matches, now);
  if (kind === "seasonStart") return seasonStart(now);
  return null;
}

// The newest season on the site is the one with games still to come.
export const countdownSeason = () => SITE.seasons.at(-1);
