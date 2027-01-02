import { missingGoalCount, goalsBySide, gameHref, isUpcoming, renderShootout, statusLabel } from "../../components/matchCard.js?v=202701020337";
import { essentials, watchKickoff } from "../features/matchday.js?v=202701020337";
import { matchToCalendarEvent, renderCalendarDownloadButton } from "../features/calendarLinks.js?v=202701020337";
import { SITE } from "../core/config.js?v=202701020337";
import { loadJSON, loadSeasonData } from "../core/dataLoader.js?v=202701020337";
import { getMatchTeams, playerMap, regularSeasonGameLabel, winnerTeamId } from "../core/leagueEngine.js?v=202701020337";
import { setupLayout } from "../core/layout.js?v=202701020337";
import { escapeHTML, getQueryParam, initials, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020337";

// Matches: one Saturday at a time. The arrows move a week, including Saturdays
// without games. Reasons for those come from noGameDays in the season's season-meta.json.
setupLayout("matches.html");
setDocumentTitle("Matches");

const root = document.getElementById("page-root");
const state = {
  season: SITE.seasons.includes(getQueryParam("season")) ? getQueryParam("season") : SITE.defaultSeason,
  division: SITE.divisions.includes(getQueryParam("division")) ? getQueryParam("division") : SITE.divisions[0],
  date: getQueryParam("date") || "",
};
let data;
let days = [];
let sponsors = []; // from data/shared/partners.json; some sponsored one game day

const STAGES = { regular: "Regular season", playoffs: "Playoffs", exhibition: "Exhibition" };
const arrow = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;

// ---------- Days ----------

function addDays(iso, count) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function dayText(iso, options) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-CA", options);
}

// Every game day, plus each Saturday between the first and the last one.
function seasonDays() {
  const dated = [...new Set((data.matches || []).map((match) => match.date).filter(Boolean))].sort();
  const all = new Set(dated);
  if (dated.length) for (let day = dated[0]; day < dated.at(-1); day = addDays(day, 7)) all.add(day);
  return [...all].sort();
}

function startMinutes(match) {
  const time = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(match.time || "");
  return time ? (Number(time[1]) % 12 + (/PM/i.test(time[3] || "") ? 12 : 0)) * 60 + Number(time[2]) : Infinity;
}

const matchesOn = (date) => (data.matches || []).filter((match) => match.date === date && match.division === state.division).sort((a, b) => startMinutes(a) - startMinutes(b));

function weekName(matches) {
  if (!matches.length) return "";
  const game = matches.find((match) => !match.activityTitle) || matches[0];
  const week = Number(game.week);
  return week === 0 ? "Preseason" : game.stage === "regular" || game.activityTitle ? `Week ${week}` : STAGES[game.stage] || `Week ${week}`;
}

// The next day with a game still to play. Once a season is over, its last game day.
function startDay() {
  const own = days.filter((day) => matchesOn(day).length);
  return own.find((day) => matchesOn(day).some((match) => !match.activityTitle && isUpcoming(match))) || own.at(-1) || days.at(-1) || "";
}

// ---------- Rows ----------

function scorerLinks(events, players) {
  return events
    .map((event) => {
      const name = escapeHTML(event.name || players.get(event.playerId)?.name || "Name not recorded");
      const goals = Number(event.goals) || 0;
      return `<span>${event.playerId ? `<a href="./player.html?id=${encodeURIComponent(event.playerId)}">${name}</a>` : name}${goals > 1 ? ` <b aria-label="${goals} goals">${goals}</b>` : ""}</span>`;
    })
    .join("");
}

function teamLine(team, name, score, lost, scorers) {
  const logo = team?.logo
    ? `<img src="${escapeHTML(team.logo)}" alt="" loading="lazy" style="background-color:${escapeHTML(team.logoBg || "#ffffff")}">`
    : `<i aria-hidden="true">${escapeHTML(initials(name, 2))}</i>`;
  return `<div class="score-team${lost ? " is-loser" : ""}">${logo}<strong>${escapeHTML(name)}</strong><p>${scorers}</p><b class="score-number">${Number.isFinite(score) ? score : ""}</b></div>`;
}

function renderRow(match) {
  const label = regularSeasonGameLabel(data.matches, match);
  if (match.activityTitle) {
    const notes = [].concat(match.notes || []);
    return `<li class="score-row is-activity"><header><h3>${escapeHTML(match.activityTitle)}</h3>${match.time ? `<span>${escapeHTML(match.time)}</span>` : ""}</header>${notes.length ? `<p>${notes.map(escapeHTML).join(" ")}</p>` : ""}</li>`;
  }
  const players = playerMap(data);
  const { home, away } = getMatchTeams(data, match);
  const names = { home: home?.name || match.homeTeamName || "Home team", away: away?.name || match.awayTeamName || "Away team" };
  const winner = winnerTeamId(match);
  const goals = goalsBySide(match, players);
  const missing = missingGoalCount(match);
  return `
    <li class="score-row">
      <header><h3><a href="${escapeHTML(gameHref(match, data.year))}" aria-label="${escapeHTML(`${label}: ${names.home} vs ${names.away}, full game page`)}">${escapeHTML(label)}</a></h3>${match.time ? `<span>${escapeHTML(match.time)}</span>` : ""}</header>
      <div class="score-teams">
        ${teamLine(home, names.home, match.homeScore, winner && winner !== match.homeTeamId, scorerLinks(goals.home, players))}
        ${teamLine(away, names.away, match.awayScore, winner && winner !== match.awayTeamId, scorerLinks(goals.away, players))}
        ${goals.unknown.length ? `<p class="score-unknown">Team not recorded: ${scorerLinks(goals.unknown, players)}</p>` : ""}
        ${missing ? `<p class="score-unknown">${missing} ${missing === 1 ? "goal has" : "goals have"} no recorded scorer.</p>` : ""}
      </div>
      <div class="score-status"><strong>${escapeHTML(statusLabel(match) || (isUpcoming(match) ? "Upcoming" : "Not recorded"))}</strong>${renderShootout(match, names)}</div>
      ${arrow("m9 6 6 6-6 6")}
      ${essentials(data, match)}
    </li>`;
}

function renderDay() {
  const matches = matchesOn(state.date);
  if (matches.length) return `<ol class="score-list">${matches.map(renderRow).join("")}</ol>`;
  if (!(data.matches || []).some((match) => match.division === state.division)) return `<div class="score-empty"><h3>No ${state.division} games recorded in ${escapeHTML(state.season)}</h3></div>`;
  const reason = (data.noGameDays || []).find((day) => day.date === state.date);
  const played = (data.matches || []).some((match) => match.date === state.date);
  return `
    <div class="score-empty">
      <h3>${escapeHTML(reason?.title || (played ? `No ${state.division} games this Saturday` : "No games recorded"))}</h3>
      <p>${escapeHTML(reason?.note || (played ? "The other division played this day." : "There are no results on record for this Saturday."))}</p>
      ${reason?.href ? `<a class="button secondary" href="${escapeHTML(reason.href)}">${escapeHTML(reason.linkLabel || "See more")}</a>` : ""}
    </div>`;
}

// ---------- Page ----------

function renderSeasonSoon() {
  return `
    <div class="season-soon">
      <h2>The ${escapeHTML(state.season)} schedule is not out yet</h2>
      <p>Score predictions open when the league posts games with confirmed kickoff times.</p>
      <div><a class="button primary" href="./signup.html">2027 dates and sign-up</a><button type="button" class="button secondary" data-go-season="${SITE.defaultSeason}">See ${SITE.defaultSeason} results</button></div>
    </div>`;
}

function calendarButton() {
  const events = (data.matches || [])
    .filter((match) => match.division === state.division && isUpcoming(match))
    .map((match) => {
      const { home, away } = getMatchTeams(data, match);
      return matchToCalendarEvent(match, data, { home: home?.name || match.homeTeamName, away: away?.name || match.awayTeamName });
    })
    .filter(Boolean);
  return events.length ? renderCalendarDownloadButton(events, `lsl-${state.division.toLowerCase()}-matches.ics`, `Add ${events.length} upcoming to calendar`) : "";
}

function renderDaySponsor() {
  const sponsor = sponsors.find((item) => item.supported.some((day) => day.date === state.date));
  if (!sponsor) return "";
  return `<a class="week-sponsor" href="${escapeHTML(sponsor.instagram || sponsor.website || "./unites.html")}" target="_blank" rel="noopener noreferrer"><img src="${escapeHTML(sponsor.logo)}" alt=""><span>Sponsored by <strong>${escapeHTML(sponsor.name)}</strong></span></a>`;
}

function renderWeekBar() {
  const index = days.indexOf(state.date);
  const matches = matchesOn(state.date);
  const stage = matches.find((match) => !match.activityTitle)?.stage;
  const name = weekName(matches);
  return `
    <div class="week-bar">
      <button type="button" data-step="-1" aria-label="Previous week"${index <= 0 ? " disabled" : ""}>${arrow("m15 5-7 7 7 7")}</button>
      <div aria-live="polite"><h2>${escapeHTML(dayText(state.date, { weekday: "long", month: "long", day: "numeric" }))}</h2><p>${escapeHTML([name, STAGES[stage] !== name && STAGES[stage]].filter(Boolean).join(", ") || "No games")}</p></div>
      <button type="button" data-step="1" aria-label="Next week"${index >= days.length - 1 ? " disabled" : ""}>${arrow("m9 5 7 7-7 7")}</button>
    </div>
    ${renderDaySponsor()}`;
}
const checkKickoff = watchKickoff(root, () => draw());
window.addEventListener("pageshow", event => { if (event.persisted && data) draw(); });



function draw(direction = 0) {
  if (!days.includes(state.date)) state.date = startDay();
  root.innerHTML = `
    <header class="scores-head"><div><h1>LSL Scores</h1><p><a class="text-link" href="./my-lsl.html#picks">My predictions &rarr;</a></p></div>${calendarButton()}</header>
    <div class="scores-bar">
      <div class="scores-switch" role="group" aria-label="Division">${SITE.divisions.map((division) => `<button type="button" data-division="${division}" aria-pressed="${division === state.division}">${division}</button>`).join("")}</div>
      <label><span>Season</span><select data-season>${[...SITE.seasons].reverse().map((season) => `<option${season === state.season ? " selected" : ""}>${season}</option>`).join("")}</select></label>
      ${days.length ? `<label><span>Go to week</span><select data-day>${days.map((day) => `<option value="${day}"${day === state.date ? " selected" : ""}>${escapeHTML(`${dayText(day, { month: "long", day: "numeric" })}, ${weekName(matchesOn(day)) || "no games"}`)}</option>`).join("")}</select></label>` : ""}
    </div>
    ${days.length ? `${renderWeekBar()}<div class="score-day${direction ? (direction > 0 ? " from-right" : " from-left") : ""}">${renderDay()}</div>` : state.season === SITE.upcomingSeason ? renderSeasonSoon() : statusMessage("empty", "No matches are recorded for this season.")}`;
  const url = new URL(window.location.href);
  url.searchParams.set("season", state.season);
  url.searchParams.set("division", state.division);
  if (state.date) url.searchParams.set("date", state.date);
  else url.searchParams.delete("date");
  checkKickoff();
  window.history.replaceState(null, "", url);
}

async function openSeason(season) {
  const next = await loadSeasonData(season);
  state.season = season;
  data = next;
  days = seasonDays();
  draw();
}

root.addEventListener("change", async ({ target }) => {
  if (target.matches("[data-season]")) {
    state.date = "";
    await openSeason(target.value);
    root.querySelector("[data-season]").focus();
  } else if (target.matches("[data-day]")) {
    const direction = target.value > state.date ? 1 : -1;
    state.date = target.value;
    draw(direction);
    root.querySelector("[data-day]").focus();
  }
});

root.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { step, division, goSeason } = button.dataset;
  if (step) {
    state.date = days[days.indexOf(state.date) + Number(step)];
    draw(Number(step));
    const same = root.querySelector(`[data-step="${step}"]`);
    (same.disabled ? root.querySelector(`[data-step="${-step}"]`) : same).focus({ preventScroll: true });
  } else if (division) {
    state.division = division;
    draw();
    root.querySelector(`[data-division="${division}"]`).focus({ preventScroll: true });
  } else if (goSeason) {
    state.date = "";
    await openSeason(goSeason);
  }
});

root.innerHTML = statusMessage("loading", "Loading matches...");
loadJSON("./data/shared/partners.json", { sponsors: [] }).then((file) => {
  sponsors = file.sponsors || [];
  return openSeason(state.season);
}).catch((error) => {
  console.error("Could not load matches", error);
  root.innerHTML = `<section class="section-panel">${statusMessage("error", "Matches could not be loaded. Please try again.")}</section>`;
});
