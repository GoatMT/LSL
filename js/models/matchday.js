import { isCompletedMatch, matchGameNumberForWeek, matchStartMinutes, playerTeamForMatch, regularSeasonGameLabel } from "../core/leagueEngine.js?v=202701020337";

const toronto = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// Compare league wall times, even when a visitor's phone is in another time zone.
export function leagueMinute(now = Date.now()) {
  const t = Object.fromEntries(toronto.formatToParts(now).map(({ type, value }) => [type, value]));
  return t.year + "-" + t.month + "-" + t.day + "T" + t.hour + ":" + t.minute;
}

function validDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day;
}

export function kickoff(match) {
  const start = String(match.time || "").split(/\s*(?:-|to|\u2013)\s*/i)[0].trim();
  if (!validDay(match.date) || !/^(?:(?:0?[1-9]|1[0-2])(?::[0-5]\d)?\s*[ap]m|(?:[01]?\d|2[0-3]):[0-5]\d)$/i.test(start)) return "";
  const minutes = matchStartMinutes(start);
  return match.date + "T" + String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

function leagueGame(m) {
  return m.id && !m.activityTitle && !m.projected && !m.hypothetical && !m.simulated &&
    m.homeTeamId && m.awayTeamId && m.awayTeamId !== m.homeTeamId &&
    ![m.homeTeamId, m.awayTeamId].some(id => /^(tbd|tba|unknown)/i.test(id));
}

const score = n => Number.isInteger(n) && n >= 0;
const finalStatus = /^(?:complete(?:d| \(.+\))?|final(?: after extra time.*)?|finished(?: early)?|full time|ft|official|verified|.+ (?:champions?|3rd place winner|on penalties))$/i;

export function fixtureState(m, now = leagueMinute()) {
  if (!leagueGame(m)) return "hidden";
  const status = String(m.status || "").trim();
  if (/^(postponed|cancelled|canceled|suspended|delayed)$/i.test(status)) return "changed";
  if (isCompletedMatch(m)) {
    if (m.verified === false || m.resultVerified === false || m.provisional || m.forfeit ||
        (!finalStatus.test(status) && !(m.verified === true && !status))) return "closed";
    return score(m.homeScore) && score(m.awayScore) ? "final" : "closed";
  }
  if (!/^(scheduled|upcoming|rescheduled|confirmed)?$/i.test(status) || m.homeScore != null || m.awayScore != null ||
      !validDay(m.date) || m.date < now.slice(0, 10)) return "closed";
  const start = kickoff(m);
  if (!start) return "untimed";
  return start > now ? "open" : "closed";
}

export function pickKey(year, m) {
  return JSON.stringify([String(year), m.id, m.homeTeamId, m.awayTeamId]);
}

export function validPick(pick) {
  return pick && [pick.home, pick.away].every(n => score(n) && n <= 99) &&
    Number.isSafeInteger(pick.saved) && pick.saved > 0 && pick.saved < 8640000000000000;
}

// A published final is authoritative. Penalty shootout totals are separate.
export function pickPoints(m, pick, now = leagueMinute()) {
  const start = kickoff(m);
  if (!validPick(pick) || fixtureState(m, now) !== "final" || !start ||
      start > now || leagueMinute(pick.saved) >= start) return null;
  if (pick.home === m.homeScore && pick.away === m.awayScore) return 3;
  return Number(Math.sign(pick.home - pick.away) === Math.sign(m.homeScore - m.awayScore));
}

export function mediaBelongsToMatch(item, match, matches) {
  if (!item || !match) return false;
  const ids = [item.matchId, item.gameId, ...(Array.isArray(item.matchIds) ? item.matchIds : [])]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());
  if (ids.length) return ids.includes(String(match.id || "").toLowerCase());
  if (item.division && item.division !== "All" && item.division !== match.division) return false;

  const week = Number(match.week);
  const game = matchGameNumberForWeek(matches, match);
  const itemWeek = Number(item.week ?? item.matchWeek);
  const itemGame = Number(item.game ?? item.gameNumber ?? item.matchNumber);
  if (Number.isFinite(week) && Number.isFinite(game) && itemWeek === week && itemGame === game) return true;

  const references = [item.matchReference, item.matchLabel, item.gameLabel, item.title, item.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const label = regularSeasonGameLabel(matches, match).toLowerCase();
  const normalizedLabel = label.replace(/[^a-z0-9]+/g, " ").trim();
  return Boolean(normalizedLabel && (" " + references + " ").includes(" " + normalizedLabel + " "));
}

export function matchdayFeed(seasons, follows, articles, now = leagueMinute()) {
  const players = new Set(follows.filter(f => f.type === "player").map(f => f.id));
  const teams = new Set(follows.filter(f => f.type === "team").map(f => f.id));
  const names = new Set(follows.map(f => f.name.toLowerCase()));
  const upcoming = [], results = [], photos = [];
  for (const data of seasons) {
    const roster = data.players.filter(p => players.has(p.id));
    for (const match of data.matches) {
      const state = fixtureState(match, now);
      const sides = [match.homeTeamId, match.awayTeamId];
      if (!sides.some(id => teams.has(id)) &&
          !roster.some(p => sides.includes(playerTeamForMatch(p, match))) &&
          ![].concat(match.scorers || []).some(s => players.has(s?.playerId))) continue;
      const entry = { data, match, state, order: kickoff(match) || (match.date || data.year) + "T23:59" };
      if (state === "final") {
        results.push(entry);
        for (const photo of data.photos) {
          if (photo.imageUrl && mediaBelongsToMatch(photo, match, data.matches)) photos.push({ ...entry, photo });
        }
      } else if (["open", "untimed"].includes(state) || (state === "changed" && match.date >= now.slice(0, 10))) {
        upcoming.push(entry);
      }
    }
  }
  const chronological = (a, b) => a.order.localeCompare(b.order);
  const news = articles.filter(a => a.id && a.headline).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const relevant = news.filter(a => [].concat(a.playerProfiles || []).some(p => players.has(p?.id)) ||
    (a.tags || []).some(tag => names.has(tag.toLowerCase())));
  return {
    upcoming: upcoming.sort(chronological).slice(0, 3),
    results: results.sort(chronological).reverse().slice(0, 4),
    photos: photos.sort(chronological).reverse().slice(0, 3),
    updates: [...new Set([...news.slice(0, 1), ...relevant])].slice(0, 3),
  };
}
