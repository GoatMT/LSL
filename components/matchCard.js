import { getMatchTeams, isCompletedMatch, playerMap, playerTeamForMatch, regularSeasonGameLabel, winnerTeamId } from "../js/core/leagueEngine.js?v=202701020241";
import { matchToCalendarEvent, renderCalendarButtons } from "../js/features/calendarLinks.js?v=202701020241";
import { escapeHTML, initials, teamProfileHref } from "../js/core/utils.js?v=202701020241";

// Result and fixture card used on Standings (playoffs) and the game page.
// Styles: css/pages/match-card.css.

const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

export function gameHref(match, season) {
  return `./game.html?season=${encodeURIComponent(season)}&id=${encodeURIComponent(match.id)}`;
}

function longDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "Date to be announced" : date.toLocaleDateString("en-CA", { weekday: "short", month: "long", day: "numeric", year: "numeric" });
}

export function isUpcoming(match) {
  if (isCompletedMatch(match)) return false;
  return !match.date || new Date(`${match.date}T23:59:59`) >= new Date();
}

// ---------- People ----------

function personLink(event, players) {
  const player = players.get(event.playerId);
  const name = escapeHTML(event.name || player?.name || "Name not recorded");
  return event.playerId ? `<a href="./player.html?id=${encodeURIComponent(event.playerId)}">${name}</a>` : `<span>${name}</span>`;
}

// Sorts events into the two sides. Anyone whose team is not in the records is
// listed separately instead of being guessed onto a team.
export function bySide(events, match, players) {
  const sides = { home: [], away: [], unknown: [] };
  toList(events).forEach((event) => {
    const player = players.get(event.playerId);
    const teamId = event.teamId || (player && playerTeamForMatch(player, match)) || player?.teamId;
    const side = teamId && teamId === match.homeTeamId ? "home" : teamId && teamId === match.awayTeamId ? "away" : "unknown";
    sides[side].push(event);
  });
  return sides;
}

// The goals, with one more step: a scorer whose team is not written down goes on a side
// only when the final score leaves exactly one way to place those goals.
export function goalsBySide(match, players) {
  const sides = bySide(match.scorers, match, players);
  const { unknown } = sides;
  if (!unknown.length || unknown.length > 8 || !Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return sides;
  const total = (events) => events.reduce((sum, event) => sum + (Number(event.goals) || 0), 0);
  const homeMissing = match.homeScore - total(sides.home);
  const awayMissing = match.awayScore - total(sides.away);
  const fits = [];
  for (let choice = 0; choice < 2 ** unknown.length; choice += 1) {
    const home = unknown.filter((_, index) => choice & (1 << index));
    const away = unknown.filter((_, index) => !(choice & (1 << index)));
    if (total(home) === homeMissing && total(away) === awayMissing) fits.push({ home, away });
  }
  return fits.length === 1 ? { home: [...sides.home, ...fits[0].home], away: [...sides.away, ...fits[0].away], unknown: [] } : sides;
}

function eventList(events, players, key) {
  return events
    .map((event) => {
      const count = Number(event[key]) || 0;
      return `<li>${personLink(event, players)}${count > 1 ? `<b aria-label="${count} ${key}">${count}</b>` : ""}</li>`;
    })
    .join("");
}

function statGroup(title, events, key, match, players, names) {
  const { home, away, unknown } = key === "goals" ? goalsBySide(match, players) : bySide(events, match, players);
  if (!home.length && !away.length && !unknown.length) return "";
  return `
    <section class="fixture-stat">
      <h4>${title}</h4>
      <ul aria-label="${escapeHTML(`${names.home} ${title.toLowerCase()}`)}">${eventList(home, players, key)}</ul>
      <ul aria-label="${escapeHTML(`${names.away} ${title.toLowerCase()}`)}">${eventList(away, players, key)}</ul>
      ${unknown.length ? `<div class="fixture-unknown"><span>Team not recorded</span><ul>${eventList(unknown, players, key)}</ul></div>` : ""}
    </section>`;
}

// ---------- Teams ----------

function teamLogo(team, name) {
  return team?.logo
    ? `<img class="fixture-logo" src="${escapeHTML(team.logo)}" alt="" loading="lazy" decoding="async" style="background-color:${escapeHTML(team.logoBg || "#ffffff")}">`
    : `<span class="fixture-logo" aria-hidden="true">${escapeHTML(initials(name, 3))}</span>`;
}

function teamSide(team, name, result, season, side) {
  const inside = `${teamLogo(team, name)}<strong>${escapeHTML(name)}</strong>`;
  const className = `fixture-team is-${side}${result ? ` is-${result}` : ""}`;
  return team ? `<a class="${className}" href="${escapeHTML(teamProfileHref(team.id, season))}">${inside}</a>` : `<div class="${className}">${inside}</div>`;
}

function scoreBox(match, homeResult, awayResult) {
  if (Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) {
    return `
      <p class="fixture-score" aria-label="Final score ${match.homeScore} to ${match.awayScore}">
        <span class="${homeResult === "loser" ? "is-loser" : ""}">${match.homeScore}</span><i aria-hidden="true"></i><span class="${awayResult === "loser" ? "is-loser" : ""}">${match.awayScore}</span>
      </p>`;
  }
  return `<p class="fixture-score is-text">${match.winnerId ? "Score not recorded" : "vs"}</p>`;
}

// A level score with a recorded winner was settled on penalties.
export function renderShootout(match, names) {
  if (!match.winnerId || match.homeScore !== match.awayScore || !match.penalties) return "";
  const { homeScore, awayScore } = match.penalties;
  return `<p class="fixture-shootout">${escapeHTML(match.winnerId === match.homeTeamId ? names.home : names.away)} won ${Math.max(homeScore, awayScore)}-${Math.min(homeScore, awayScore)} on penalties</p>`;
}

// ---------- Details ----------

function renderStars(match, players) {
  const stars = toList(match.stars).filter((star) => star.name || star.playerId);
  if (!stars.length) return "";
  return `
    <section class="fixture-stars">
      <h4>Stars of the match</h4>
      <ol>${stars.map((star) => `<li><div>${personLink(star, players)}${star.note ? `<p>${escapeHTML(star.note)}</p>` : ""}</div></li>`).join("")}</ol>
    </section>`;
}

function renderPlayerOfMatch(match, players) {
  if (!match.playerOfMatchId && !match.playerOfMatch) return "";
  return `<p class="fixture-best"><span>Player of the match</span>${personLink({ playerId: match.playerOfMatchId, name: match.playerOfMatch }, players)}</p>`;
}

function renderNotes(match) {
  const notes = toList(match.notes);
  return notes.length ? `<section class="fixture-notes"><h4>Match notes</h4><ul>${notes.map((note) => `<li>${escapeHTML(note)}</li>`).join("")}</ul></section>` : "";
}

function renderDetails(content, match, label) {
  if (!content.trim()) return "";
  return `<details class="fixture-details"${match.detailsOpen ? " open" : ""}><summary>${label}</summary><div>${content}</div></details>`;
}

export function missingGoalCount(match) {
  if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return 0;
  const credited = toList(match.scorers).reduce((sum, event) =>
    sum + (event.playerId || event.name ? Number(event.goals) || 0 : 0), 0);
  return Math.max(0, match.homeScore + match.awayScore - credited);
}

export function statusLabel(match) {
  const status = String(match.status || "").trim();
  if (isCompletedMatch(match)) return "Final";
  return /^(scheduled|scheduled activity|complete|completed)?$/i.test(status) ? "" : status;
}

function renderTop(data, match) {
  const status = statusLabel(match);
  return `
    <header class="fixture-top">
      <h3>${escapeHTML(regularSeasonGameLabel(data.matches, match))}</h3>
      ${status ? `<span class="fixture-status">${escapeHTML(status)}</span>` : ""}
      <p><time datetime="${escapeHTML(match.date || "")}">${escapeHTML(longDate(match.date))}</time>${match.time ? `<span>${escapeHTML(match.time)}</span>` : ""}</p>
    </header>`;
}

function renderActivity(data, match) {
  return `
    <article class="fixture-card is-activity" data-match-id="${escapeHTML(match.id)}">
      ${renderTop(data, match)}
      ${match.activityTitle === match.label ? "" : `<p class="fixture-activity">${escapeHTML(match.activityTitle)}</p>`}
      ${renderNotes(match)}
      ${isUpcoming(match) ? renderCalendarButtons(matchToCalendarEvent(match, data, {}), { compact: true }) : ""}
    </article>`;
}

/**
 * @param data   one season from loadSeasonData
 * @param match  a match from data.matches; detailsOpen: true starts it expanded
 * @param gameLink  false on the game page itself
 */
export function renderMatchCard(data, match, { gameLink = true } = {}) {
  if (match.activityTitle) return renderActivity(data, match);

  const players = playerMap(data);
  const { home, away } = getMatchTeams(data, match);
  const names = { home: home?.name || match.homeTeamName || "Home team", away: away?.name || match.awayTeamName || "Away team" };
  const winner = winnerTeamId(match);
  const result = (teamId) => (winner ? (winner === teamId ? "winner" : "loser") : "");
  const goals = statGroup("Goals", match.scorers, "goals", match, players, names);
  const missing = missingGoalCount(match);
  const details = [
    statGroup("Assists", match.assists, "assists", match, players, names),
    statGroup("Shots", match.shots, "shots", match, players, names),
    renderStars(match, players),
    renderPlayerOfMatch(match, players),
    renderNotes(match),
  ].join("");

  return `
    <article class="fixture-card${match.stage === "playoffs" ? " is-playoff" : ""}" data-match-id="${escapeHTML(match.id)}">
      ${renderTop(data, match)}
      <div class="fixture-board">
        ${teamSide(home, names.home, result(match.homeTeamId), data.year, "home")}
        ${scoreBox(match, result(match.homeTeamId), result(match.awayTeamId))}
        ${teamSide(away, names.away, result(match.awayTeamId), data.year, "away")}
      </div>
      ${renderShootout(match, names)}
      ${goals}
      ${missing > 0 && Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore) ? `<p class="source-note">${missing} ${missing === 1 ? "goal has" : "goals have"} no recorded scorer.</p>` : ""}
      ${isUpcoming(match) ? renderCalendarButtons(matchToCalendarEvent(match, data, names), { compact: true }) : ""}
      ${renderDetails(details, match, toList(match.assists).length ? "Assists and notes" : "Match notes")}
      ${gameLink ? `<a class="button primary fixture-link" href="${escapeHTML(gameHref(match, data.year))}" aria-label="${escapeHTML(`Full game page: ${names.home} vs ${names.away}`)}">Full game page</a>` : ""}
    </article>`;
}
