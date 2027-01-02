import { SITE } from "../core/config.js?v=202701020217";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020217";
import { decorateCoachGrade } from "../models/coachRatings.js?v=202701020217";
import { calculateTeamRecord, computeCombinedPlayerStats, computePlayerStats, playersWithOVR } from "../core/leagueEngine.js?v=202701020217";
import { escapeHTML, formatPercent, setDocumentTitle, slugify, statusMessage, teamProfileHref, unique } from "../core/utils.js?v=202701020217";
import { setupLayout } from "../core/layout.js?v=202701020217";
import { buildTeamCodeMap, formatTeamLabel, teamCodeFor } from "../core/teamNames.js?v=202701020217";
import { joinWords, ordinal, pickField, plainText, plural, readView, saveView, searchField, sharePlaces, tabRow, teamCrest } from "../features/statBook.js?v=202701020217";

setupLayout("all-time.html");
setDocumentTitle("All-Time Stats");

const root = document.getElementById("page-root");
const ALL_TIME_DATA_FILES = ["teams", "players", "coaches", "matches", "playoffs", "awards"];
const FIRST_ROWS = 10;
// A goals-per-game rate means little after one or two games.
const RATE_GAMES = 5;

const VIEWS = [
  { value: "players", label: "Players", one: "player", sort: "goals" },
  { value: "teams", label: "Teams", one: "team", sort: "points" },
  { value: "coaches", label: "Coaches", one: "coach", many: "coaches", sort: "championships" },
];
const GAMES = [
  { value: "regular", label: "Regular season" },
  { value: "playoffs", label: "Playoffs" },
  { value: "all", label: "Both together" },
];
const DIVISIONS = [
  { value: "All", label: "Both divisions" },
  { value: "Seniors", label: "Seniors" },
  { value: "Juniors", label: "Juniors" },
];
const MINIMUMS = ["0", "3", "5", "10"];

const TITLES_NOTE = "LSL Cup wins in the seasons you picked. They count even when you show regular season games only.";
// Every column: what it is called, the word after the number, and what it means.
const STATS = {
  players: [
    { key: "goals", label: "Goals", one: "goal", about: "Goals with this player written down as the scorer." },
    { key: "games", label: "Games", one: "game", about: "Finished games the player's team played while they were on the roster." },
    { key: "perGame", label: "Goals per game", many: "goals a game", show: (value) => value.toFixed(2), about: "Goals divided by games." },
    { key: "wins", label: "Wins", one: "win", about: "Games the player's team won while they were on the roster." },
    { key: "championships", label: "Titles", one: "title", about: TITLES_NOTE },
    { key: "ovr", label: "Rating", many: "rating", about: "An overall score from 0 to 99 for the player's whole LSL career. Every position and division uses the same league-wide comparison pool and formula; 90+ requires at least 10 games plus more than 0.75 goals per game. Filters do not change it." },
    { key: "seasons", label: "Seasons", one: "season", value: (row) => row.seasons.length, cell: (row) => row.seasons.join(", "), about: "Seasons the player was on a roster." },
  ],
  teams: [
    { key: "points", label: "Points", one: "point", about: "3 for a win, 1 for a tie, 0 for a loss." },
    { key: "games", label: "Games", one: "game", about: "Finished games." },
    { key: "wins", label: "Wins", one: "win", about: "Games won." },
    { key: "ties", label: "Ties", one: "tie", about: "Games that ended level." },
    { key: "losses", label: "Losses", one: "loss", many: "losses", about: "Games lost." },
    { key: "gf", label: "Goals for", many: "goals scored", one: "goal scored", about: "Goals the team scored." },
    { key: "ga", label: "Goals against", many: "goals let in", one: "goal let in", lowest: true, about: "Goals the team let in. Fewer is better, so the lowest number ranks first." },
    { key: "gd", label: "Goal difference", many: "goal difference", show: (value) => `${value > 0 ? "+" : ""}${value}`, about: "Goals for minus goals against." },
    { key: "championships", label: "Titles", one: "title", about: TITLES_NOTE },
  ],
  coaches: [
    { key: "championships", label: "Titles", one: "title", about: TITLES_NOTE },
    { key: "finals", label: "Finals", one: "final", about: "LSL Cup Finals reached, won or lost." },
    { key: "games", label: "Games", one: "game", about: "Finished games coached." },
    { key: "wins", label: "Wins", one: "win", about: "Games won." },
    { key: "ties", label: "Ties", one: "tie", about: "Games that ended level." },
    { key: "losses", label: "Losses", one: "loss", many: "losses", about: "Games lost." },
    { key: "winPctValue", label: "Win rate", many: "of games won", show: (value) => formatPercent(value), about: "Wins divided by all games coached. Ties count as games." },
    { key: "gradeValue", label: "Grade", many: "grade", show: (value, row) => row.overallGrade, about: "The coach grade on record, from D (lowest) to S (highest). Filters do not change it." },
    { key: "seasons", label: "Seasons", one: "season", value: (row) => row.seasons.length, cell: (row) => row.seasons.join(", "), about: "Seasons with this coach on record." },
  ],
};
const CUP_KEYS = ["championships", "finals"];

const NORMAL = { view: "players", games: "all", season: "All", week: "All", division: "All", team: "All", min: "0", sort: "", order: "best", search: "" };
let state = { ...NORMAL };
let expanded = false;
let seasonsData = [];
let aliases = {};
let coachRatings = {};
let playerRatings = new Map();
let teamCodeMap = new Map();
let teamById = new Map();

// ---------- Adding up the seasons ----------

const matchesDivision = (item) => state.division === "All" || item.division === state.division;
const viewInfo = () => VIEWS.find((view) => view.value === state.view);
const nouns = (count) => plural(count, viewInfo().one, viewInfo().many);

function canonicalKey(item) {
  const id = item.id || slugify(item.name);
  return aliases[id] || id || slugify(item.name);
}

function addNumber(target, key, value) {
  target[key] += Number(value) || 0;
}

function championTeamIds(season) {
  return new Set(
    (season.awards?.awards || [])
      .filter((award) => award.category === "Champion Team")
      .filter((award) => state.division === "All" || award.division === state.division)
      .map((award) => award.teamId)
      .filter(Boolean)
  );
}

function emptyPlayoffs(playoffs) {
  if (!playoffs) return playoffs;
  if (Array.isArray(playoffs.divisions)) {
    return {
      ...playoffs,
      divisions: playoffs.divisions.map((division) => ({ ...division, rounds: [] })),
    };
  }
  if (Array.isArray(playoffs.rounds)) return { ...playoffs, rounds: [] };
  return playoffs;
}

function weeksIn(year) {
  const season = seasonsData.find((item) => item.year === year);
  return unique((season?.matches || []).filter((match) => match.stage === "regular").map((match) => Number(match.week)).filter(Number.isFinite)).sort((a, b) => a - b).map(String);
}

function seasonsInView() {
  const seasons = state.season === "All" ? seasonsData : seasonsData.filter((season) => season.year === state.season);
  if (state.week === "All") return seasons;
  return seasons.map((season) => ({
    ...season,
    matches: (season.matches || []).filter((match) => match.stage === "regular" && Number(match.week) === Number(state.week)),
    playoffs: emptyPlayoffs(season.playoffs),
  }));
}

function buildAllTimePlayers(seasons, stage) {
  const rows = new Map();
  const includeChampionshipHonors = state.week === "All";

  seasons.forEach((season) => {
    const championTeams = championTeamIds(season);
    computePlayerStats(season, { stage }).filter(matchesDivision).forEach((player) => {
      const key = canonicalKey(player);
      const row = rows.get(key) || {
        id: key,
        name: player.name || "Unknown Player",
        teams: [],
        seasons: [],
        games: 0,
        goals: 0,
        shots: 0,
        assists: 0,
        points: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        playerOfMatch: 0,
        achievements: [],
        championships: 0,
        championshipKeys: [],
      };

      row.name = player.name || row.name;
      row.teamId = player.teamId || row.teamId;
      row.teams = unique([...row.teams, player.previousTeamName, player.teamName]);
      row.seasons = unique([...row.seasons, season.year]).sort((a, b) => Number(a) - Number(b));
      addNumber(row, "games", player.gamesPlayed);
      addNumber(row, "goals", player.goals);
      addNumber(row, "shots", player.shots);
      addNumber(row, "assists", player.assists);
      addNumber(row, "points", player.points);
      addNumber(row, "wins", player.wins);
      addNumber(row, "ties", player.ties);
      addNumber(row, "losses", player.losses);
      addNumber(row, "playerOfMatch", player.playerOfMatch);
      row.achievements = unique([...(row.achievements || []), ...(player.achievements || [])]);
      if (includeChampionshipHonors && championTeams.has(player.teamId)) {
        const championshipKey = `${season.year}:${player.teamId}`;
        if (!row.championshipKeys.includes(championshipKey)) {
          row.championshipKeys.push(championshipKey);
          row.championships = row.championshipKeys.length;
        }
      }
      rows.set(key, row);
    });
  });

  return [...rows.values()].map((row) => ({ ...row, perGame: row.games ? row.goals / row.games : 0 })).sort(
    (a, b) =>
      b.goals - a.goals ||
      b.wins - a.wins ||
      b.championships - a.championships ||
      a.name.localeCompare(b.name)
  );
}

function buildPlayerRatings(allData) {
  const ratedPlayers = playersWithOVR(computeCombinedPlayerStats(allData, { stage: "all" }));
  const ratings = new Map(ratedPlayers.map((player) => [player.id, player.ovr]));
  Object.entries(aliases).forEach(([aliasId, canonicalId]) => {
    if (!ratings.has(canonicalId) && ratings.has(aliasId)) ratings.set(canonicalId, ratings.get(aliasId));
  });
  return ratings;
}

function buildAllTimeCoaches(seasons, stage) {
  const rows = new Map();
  const includePostseasonHonors = state.week === "All";

  seasons.forEach((season) => {
    const coachList = Array.isArray(season.coaches)
      ? season.coaches
      : season.coaches && typeof season.coaches === "object"
        ? [season.coaches]
        : [];
    coachList.filter(matchesDivision).forEach((coach) => {
      const key = coach.id || slugify(coach.name);
      const teamStats = calculateTeamRecord(season, coach.teamId, { stage }) || {};
      const row = rows.get(key) || {
        id: key,
        name: coach.name || "Unknown Coach",
        teams: [],
        seasons: [],
        games: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        points: 0,
        finals: 0,
        championships: 0,
        winPctValue: 0,
      };

      row.name = coach.name || row.name;
      row.teamId = coach.teamId || row.teamId;
      row.teams = unique([...row.teams, coach.teamName]);
      row.seasons = unique([...row.seasons, season.year]).sort((a, b) => Number(a) - Number(b));
      addNumber(row, "games", teamStats.gp);
      addNumber(row, "wins", teamStats.w);
      addNumber(row, "ties", teamStats.d);
      addNumber(row, "losses", teamStats.l);
      addNumber(row, "points", teamStats.pts);
      if (includePostseasonHonors) {
        addNumber(row, "finals", coach.finals);
        addNumber(row, "championships", coach.championships);
      }
      row.winPctValue = row.games ? (row.wins / row.games) * 100 : 0;
      rows.set(key, row);
    });
  });

  return [...rows.values()].sort(
    (a, b) =>
      b.championships - a.championships ||
      b.finals - a.finals ||
      b.points - a.points ||
      b.wins - a.wins ||
      b.winPctValue - a.winPctValue ||
      a.name.localeCompare(b.name)
  );
}

function buildAllTimeTeams(seasons) {
  const rows = new Map();

  seasons.forEach((season) => {
    const champions = championTeamIds(season);
    (season.teams || []).filter(matchesDivision).forEach((team) => {
      const record = calculateTeamRecord(season, team.id, { stage: state.games }) || {};
      const row = rows.get(team.id) || {
        id: team.id,
        name: team.name || "Unknown Team",
        seasons: [],
        games: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        points: 0,
        championships: 0,
        gf: 0,
        ga: 0,
      };

      row.name = team.name || row.name;
      row.teamId = team.id;
      row.teams = [team.name];
      row.seasons = unique([...row.seasons, season.year]).sort((a, b) => Number(a) - Number(b));
      addNumber(row, "games", record.gp);
      addNumber(row, "wins", record.w);
      addNumber(row, "ties", record.d);
      addNumber(row, "losses", record.l);
      addNumber(row, "points", record.pts);
      addNumber(row, "gf", record.gf);
      addNumber(row, "ga", record.ga);
      if (state.week === "All" && champions.has(team.id)) row.championships += 1;
      rows.set(team.id, row);
    });
  });

  return [...rows.values()]
    .map((row) => ({ ...row, gd: row.gf - row.ga }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.gd - a.gd || a.name.localeCompare(b.name));
}

// ---------- Ranking ----------

const statsInView = () => STATS[state.view].filter((stat) => state.week === "All" || !CUP_KEYS.includes(stat.key));
// Titles do not exist inside a single week, so coaches fall back to wins there.
const activeStat = () => [state.sort, viewInfo().sort, "wins"].map((key) => statsInView().find((stat) => stat.key === key)).find(Boolean);
const valueOf = (row, stat) => (stat.value ? stat.value(row) : Number(row[stat.key]) || 0);
const showValue = (row, stat) => {
  if (stat.key === "ovr" && !Number.isFinite(row.ovr)) return "N/A";
  return stat.show ? stat.show(valueOf(row, stat), row) : String(valueOf(row, stat));
};
const unitOf = (value, stat) => (value === 1 && stat.one ? stat.one : stat.many || `${stat.one}s`);

function rowsFor(view, seasons) {
  if (view === "teams") return buildAllTimeTeams(seasons);
  if (view === "coaches") return buildAllTimeCoaches(seasons, state.games).map((coach) => decorateCoachGrade(coach, coachRatings));
  return buildAllTimePlayers(seasons, state.games).map((player) => ({ ...player, ovr: playerRatings.get(player.id) ?? "N/A" }));
}

// Best first. Equal numbers share a place and keep the page's usual order (goals, then wins, then titles for players).
function rankRows(rows, stat) {
  const notPlayed = (row) => (stat.lowest && !row.games ? 1 : 0);
  const sorted = rows
    .map((row, index) => ({ ...row, usual: index }))
    .sort((a, b) => notPlayed(a) - notPlayed(b) || (stat.lowest ? 1 : -1) * (valueOf(a, stat) - valueOf(b, stat)) || a.usual - b.usual);
  return sharePlaces(sorted, (row) => (notPlayed(row) ? "none" : valueOf(row, stat)));
}

const codesOf = (row) => row.teams.filter(Boolean).map((team) => teamCodeFor(teamCodeMap, null, team));

// One name per team code, so "Umer Memon F.C." and "Umer Memon FC" do not both show.
function teamsLabel(teams = []) {
  const names = new Map(teams.filter(Boolean).map((team) => [teamCodeFor(teamCodeMap, null, team), team]));
  return names.size ? [...names.values()].join(", ") : "Team not recorded";
}

function rowLink(row) {
  if (state.view === "teams") return `<a href="${escapeHTML(teamProfileHref(row.id, row.seasons.at(-1) || ""))}">${escapeHTML(formatTeamLabel(teamCodeMap, row.id, row.name))}</a>`;
  return `<a href="./${state.view === "coaches" ? "coach" : "player"}.html?id=${escapeHTML(encodeURIComponent(row.id))}">${escapeHTML(row.name)}</a>`;
}

function rowNote(row) {
  return escapeHTML(state.view === "teams" ? row.seasons.join(", ") || "Season not recorded" : teamsLabel(row.teams));
}

// ---------- Drawing ----------

function renderFilters(teamOptions) {
  const years = seasonsData.filter(hasResults).map((season) => season.year);
  const weeks = state.season === "All" || state.games === "playoffs" ? [] : weeksIn(state.season);
  const sorts = statsInView();
  return `
    ${pickField({ name: "sort", label: "Rank by", value: activeStat().key, normal: viewInfo().sort, options: sorts.map((stat) => ({ value: stat.key, label: stat.label })) })}
    ${pickField({ name: "season", label: "Season", value: state.season, normal: "All", options: [{ value: "All", label: "All seasons" }, ...years.map((year) => ({ value: year, label: year }))] })}
    ${weeks.length ? pickField({ name: "week", label: "Week", value: state.week, normal: "All", options: [{ value: "All", label: "All weeks" }, ...weeks.map((week) => ({ value: week, label: `Week ${week}` }))] }) : ""}
    ${pickField({ name: "games", label: "Games", value: state.games, normal: NORMAL.games, options: GAMES })}
    ${pickField({ name: "division", label: "Division", value: state.division, normal: "All", options: DIVISIONS })}
    ${state.view === "teams" ? "" : pickField({ name: "team", label: "Team", value: state.team, normal: "All", options: [{ value: "All", label: "All teams" }, ...teamOptions] })}
    ${pickField({ name: "min", label: "Minimum games", value: state.min, normal: "0", options: MINIMUMS.map((count) => ({ value: count, label: count === "0" ? "Any" : `${count} or more` })) })}`;
}

const hasResults = (season) => (season.matches || []).some((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore));

function scopeWords() {
  const games = state.games === "regular" ? "regular season games" : state.games === "playoffs" ? "playoff games" : "games";
  const when = state.week !== "All" ? `Week ${state.week} of ${state.season}` : state.season === "All" ? "every season" : state.season;
  return `${state.division === "All" ? "" : `${state.division} `}${games}, ${when}`;
}

// Team scores are complete, but older games do not always say who scored.
function renderTotals(teams, players) {
  const games = teams.reduce((sum, team) => sum + team.games, 0) / 2;
  const goals = teams.reduce((sum, team) => sum + team.gf, 0);
  const named = players.reduce((sum, player) => sum + player.goals, 0);
  const missing = goals - named;
  if (!games) return "";
  return `<p class="stat-totals"><b>${goals}</b> ${plural(goals, "goal")} in <b>${games}</b> ${plural(games, "game")}.${state.view === "players" && missing > 0 ? ` ${missing} of those goals ${plural(missing, "has", "have")} no scorer on record, so some players may have more than the list shows.` : ""}</p>`;
}

function headline(leaders, stat) {
  const top = leaders[0];
  const amount = `${showValue(top, stat)} ${unitOf(valueOf(top, stat), stat)}`;
  const name = (row) => escapeHTML(row.name);
  if (leaders.length === 1) return `${name(top)} ${stat.lowest ? "has the fewest" : "leads"} with ${amount}`;
  if (leaders.length < 4) return `${joinWords(leaders.map(name))} are tied on ${amount}`;
  return `${leaders.length} ${nouns(leaders.length)} are tied on ${amount}`;
}

function renderPodium(ranked, stat) {
  const counted = ranked.filter((row) => (stat.lowest ? row.games > 0 : valueOf(row, stat) > 0));
  if (counted.length < 2) return "";
  const shared = (row) => counted.filter((item) => item.place === row.place).length > 1;
  return `
    <section class="stat-podium" aria-labelledby="stat-headline">
      <h2 id="stat-headline">${headline(counted.filter((row) => row.place === 1), stat)}</h2>
      <ol>
        ${counted.slice(0, 3).map((row) => `
          <li class="${row.place === 1 ? "is-first" : ""}">
            <span class="stat-place">${shared(row) ? "Tied " : ""}${ordinal(row.place)}</span>
            <strong>${escapeHTML(showValue(row, stat))}<small>${escapeHTML(unitOf(valueOf(row, stat), stat))}</small></strong>
            <div>${teamCrest(teamById.get(row.teamId), teamById.get(row.teamId)?.name || row.name)}<p>${rowLink(row)}<span>${rowNote(row)}</span></p></div>
          </li>`).join("")}
      </ol>
    </section>`;
}

function renderHead(stats, active) {
  const lowFirst = (state.order === "best") === Boolean(active.lowest);
  return `
    <tr role="row">
      <th role="columnheader" scope="col" class="stat-rank">Place</th>
      <th role="columnheader" scope="col">${escapeHTML(viewInfo().label.replace(/(es|s)$/, ""))}</th>
      ${stats.map((stat) => `
        <th role="columnheader" scope="col" class="num" aria-sort="${stat === active ? (lowFirst ? "ascending" : "descending") : "none"}">
          <button type="button" data-sort="${stat.key}" title="${escapeHTML(stat.about)}">${escapeHTML(stat.label)}</button>
        </th>`).join("")}
    </tr>`;
}

function renderRow(row, stats, active, best) {
  const share = best > 0 && !active.lowest ? Math.max(0, valueOf(row, active) / best) : 0;
  return `
    <tr role="row">
      <td role="cell" class="stat-rank">${row.place}</td>
      <th role="rowheader" scope="row">${rowLink(row)}<span>${rowNote(row)}</span></th>
      ${stats.map((stat) => `<td role="cell" class="num${stat === active ? " is-active" : ""}" data-label="${escapeHTML(stat.label)}">${escapeHTML(stat.cell ? stat.cell(row) : showValue(row, stat))}${stat === active ? `<i style="--share:${share.toFixed(3)}" aria-hidden="true"></i>` : ""}</td>`).join("")}
    </tr>`;
}

function renderTable(ranked, shown, stats, active) {
  const query = state.search.trim();
  const list = expanded || query ? shown : shown.slice(0, FIRST_ROWS);
  const best = Math.max(0, ...ranked.map((row) => valueOf(row, active)));
  const count = query ? `${shown.length} ${nouns(shown.length)} ${plural(shown.length, "matches", "match")} "${query}"` : `${shown.length} ${nouns(shown.length)}`;
  return `
    <section class="stat-board" aria-labelledby="stat-board-title">
      <header>
        <div>
          <h2 id="stat-board-title">${escapeHTML(active.label)}${state.order === "best" ? "" : ", last place first"}</h2>
          <p role="status">${escapeHTML(count)}, ${escapeHTML(scopeWords())}.</p>
        </div>
        <button type="button" class="button" data-flip>${state.order === "best" ? "Start from last place" : "Start from first place"}</button>
      </header>
      <p class="stat-about">${escapeHTML(active.about)}${state.team !== "All" && state.view !== "teams" ? " Totals include games for other teams too." : ""}${state.view === "teams" ? " Each team is listed once for every season it played." : ""}</p>
      <div class="stat-scroll">
        <table class="stat-rows" role="table" aria-labelledby="stat-board-title">
          <thead role="rowgroup">${renderHead(stats, active)}</thead>
          <tbody role="rowgroup">${list.map((row) => renderRow(row, stats, active, best)).join("")}</tbody>
        </table>
      </div>
      ${!query && shown.length > FIRST_ROWS ? `<button type="button" class="button stat-more" data-more>${expanded ? `Show the top ${FIRST_ROWS} only` : `Show all ${shown.length} ${nouns(shown.length)}`}</button>` : ""}
    </section>`;
}

function renderMeanings(stats) {
  return `
    <section class="stat-meanings" aria-labelledby="stat-meanings-title">
      <h2 id="stat-meanings-title">What the numbers mean</h2>
      <dl>${stats.map((stat) => `<div><dt>${escapeHTML(stat.label)}</dt><dd>${escapeHTML(stat.about)}</dd></div>`).join("")}</dl>
    </section>`;
}

const isFiltered = () => Object.keys(NORMAL).some((key) => !["view", "sort", "order"].includes(key) && state[key] !== NORMAL[key]);

function tidyState() {
  if (state.season === "All" || state.games === "playoffs" || !weeksIn(state.season).includes(state.week)) state.week = "All";
  if (state.week !== "All") state.games = "regular";
  if (state.view === "teams") state.team = "All";
  state.sort = activeStat().key;
}

function update() {
  tidyState();
  const seasons = seasonsInView();
  const teams = rowsFor("teams", seasons);
  const players = rowsFor("players", seasons);
  const everyone = state.view === "teams" ? teams : state.view === "players" ? players : rowsFor("coaches", seasons);
  // A minimum nobody can reach, such as 5 games inside one week, would only ever show an empty list.
  if (!everyone.some((row) => row.games >= Number(state.min))) state.min = "0";
  const teamNames = new Map(everyone.flatMap((row) => row.teams.filter(Boolean).map((team) => [teamCodeFor(teamCodeMap, null, team), team])));
  if (state.team !== "All" && !teamNames.has(state.team)) teamNames.set(state.team, [...teamById.values()].find((team) => teamCodeFor(teamCodeMap, team.id, team.name) === state.team)?.name || state.team);
  const teamOptions = [...teamNames].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));

  const stats = statsInView();
  const active = activeStat();
  const pool = everyone.filter((row) => row.games >= Number(state.min) && (state.team === "All" || codesOf(row).includes(state.team)));
  const ranked = rankRows(pool, active);
  const query = plainText(state.search);
  const found = query ? ranked.filter((row) => plainText(`${row.name} ${row.teams.join(" ")} ${codesOf(row).join(" ")}`).includes(query)) : ranked;
  const shown = state.order === "best" ? found : [...found].reverse();

  root.querySelectorAll("[data-tab]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.tab === state.view)));
  root.querySelector("[data-fields]").innerHTML = renderFilters(teamOptions);
  root.querySelector("[data-clear]").hidden = !isFiltered();
  root.querySelector("[data-totals]").innerHTML = renderTotals(teams, players);
  root.querySelector("[data-results]").innerHTML = shown.length
    ? `${query ? "" : renderPodium(ranked, active)}${renderTable(ranked, shown, stats, active)}${renderMeanings(stats)}`
    : `<div class="book-empty"><h2>Nothing matches those choices</h2><p>No ${nouns(2)} found for ${escapeHTML(scopeWords())}${query ? `, searching for "${escapeHTML(state.search.trim())}"` : ""}.</p><button type="button" class="button primary" data-clear-all>Clear filters</button></div>`;
  saveView({ ...state, sort: state.sort === viewInfo().sort ? "" : state.sort }, NORMAL);
}

// Drawing replaces the buttons, so put the keyboard back on the one just used.
function updateAndFocus(selector) {
  update();
  root.querySelector(selector)?.focus({ preventScroll: true });
}

function sortBy(key) {
  state.order = state.sort === key && state.order === "best" ? "last" : "best";
  state.sort = key;
  if (key !== "perGame" || state.min !== "0") return;
  const most = Math.max(0, ...rowsFor("players", seasonsInView()).map((row) => row.games));
  if (most >= RATE_GAMES) state.min = String(RATE_GAMES);
}

function clearFilters() {
  state = { ...NORMAL, view: state.view, sort: state.sort };
  root.querySelector("[data-book-search]").value = "";
}

function renderShell() {
  root.innerHTML = `
    <header class="book-title">
      <h1>All-Time Stats</h1>
      <div>
        <p>Every LSL season added together. Pick a number to rank by, then narrow it down.</p>
        <div data-totals></div>
      </div>
    </header>
    <section class="book-controls" aria-label="Choose what to show">
      ${tabRow("Show", VIEWS, state.view)}
      <div class="book-choices">
        ${searchField("Find", "Player, team or coach name", state.search)}
        <div class="book-fields" data-fields></div>
        <button type="button" class="button book-clear" data-clear hidden>Clear filters</button>
      </div>
    </section>
    <div class="book-results" data-results></div>`;

  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { tab, sort } = button.dataset;
    if (tab) {
      state = { ...state, view: tab, sort: "", order: "best" };
      expanded = false;
      update();
    } else if (sort) {
      sortBy(sort);
      updateAndFocus(`[data-sort="${sort}"]`);
    } else if ("flip" in button.dataset) {
      state.order = state.order === "best" ? "last" : "best";
      updateAndFocus("[data-flip]");
    } else if ("more" in button.dataset) {
      expanded = !expanded;
      updateAndFocus("[data-more]");
      if (!expanded) root.querySelector(".stat-board").scrollIntoView({ block: "start" });
    } else if ("clear" in button.dataset || "clearAll" in button.dataset) {
      clearFilters();
      updateAndFocus("[data-book-search]");
    }
  });
  root.addEventListener("change", (event) => {
    const name = event.target.dataset.filter;
    if (!name) return;
    if (name === "sort") {
      state.sort = "";
      sortBy(event.target.value);
    } else {
      state[name] = event.target.value;
      if (name === "games" && state.games !== "regular") state.week = "All";
    }
    updateAndFocus(`[data-filter="${name}"]`);
  });
  root.querySelector("[data-book-search]").addEventListener("input", (event) => {
    state.search = event.target.value;
    update();
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading all-time stats...");
  const [allData, knownAliases, ratings] = await Promise.all([
    loadAllSeasons(SITE.seasons, ALL_TIME_DATA_FILES),
    loadJSON("./data/shared/player-aliases.json", {}),
    loadJSON("./data/shared/coach-ratings.json", { coaches: {} }),
  ]);
  seasonsData = allData;
  aliases = knownAliases || {};
  coachRatings = ratings;
  teamCodeMap = buildTeamCodeMap(allData);
  teamById = new Map(allData.flatMap((season) => (Array.isArray(season.teams) ? season.teams : []).map((team) => [team.id, team])));
  playerRatings = buildPlayerRatings(allData);
  state = readView(NORMAL, {
    view: VIEWS.map((view) => view.value),
    games: GAMES.map((option) => option.value),
    division: DIVISIONS.map((option) => option.value),
    season: ["All", ...allData.filter(hasResults).map((season) => season.year)],
    min: MINIMUMS,
    order: ["best", "last"],
  });
  renderShell();
  update();
}

init().catch((error) => {
  console.error("Could not load all-time stats", error);
  root.innerHTML = `<section class="section-panel">${statusMessage("error", "All-Time stats could not be loaded. Please try again.")}</section>`;
});
