import { SITE } from "../core/config.js?v=202701020314";
import { loadAllSeasons } from "../core/dataLoader.js?v=202701020314";
import { computePlayerStats, computeCombinedPlayerStats, playersWithOVR } from "../core/leagueEngine.js?v=202701020314";
import { setupLayout } from "../core/layout.js?v=202701020314";
import { escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020314";

setupLayout("players.html");
setDocumentTitle("Players");

const root = document.getElementById("page-root");

const defaults = {
  metric: "goals",
  stage: "all",
  season: "All",
  division: "All",
  position: "All",
  minGames: "0",
  search: "",
  sortDirection: "desc",
  leaderboardExpanded: false,
};

let state = { ...defaults };
let careerOvrCache = { source: null, ratings: null };
let aggregateCache = { source: null, key: "", players: null };

const metricOptions = [
  { value: "goals", label: "Goals" },
  { value: "goalsPerGame", label: "Goals per game" },
  { value: "championships", label: "Championships" },
  { value: "ovr", label: "OVR" },
  { value: "gamesPlayed", label: "Games Played" },
  { value: "wins", label: "Wins" },
  { value: "winsPerGame", label: "Wins per game" },
  { value: "ties", label: "Ties" },
  { value: "losses", label: "Losses" },
];

const stageOptions = [
  { value: "all", label: "All Games" },
  { value: "regular", label: "Regular Season" },
  { value: "playoffs", label: "Playoffs" },
];

function unique(values = []) {
  return [...new Set(values.filter(Boolean))];
}

function selectedSeasons(allData) {
  return state.season === "All" ? allData : allData.filter((season) => season.year === state.season);
}

function metricLabel() {
  return metricOptions.find((option) => option.value === state.metric)?.label || "Goals";
}

function sortDirectionLabel() {
  return state.sortDirection === "asc" ? "ascending" : "descending";
}

function metricButtonLabel(option) {
  if (state.metric !== option.value) return option.label;
  return `${option.label} ${state.sortDirection === "asc" ? "↑" : "↓"}`;
}

function stageLabel() {
  return stageOptions.find((option) => option.value === state.stage)?.label || "All Games";
}

function positionGroup(position = "") {
  const value = String(position).toLowerCase();
  if (/goal\s*keeper|goalie|\bgk\b/.test(value)) return "Goalkeeper";
  if (/defend|back|centre back|center back|cb/.test(value)) return "Defender";
  if (/mid|wing back/.test(value)) return "Midfielder";
  if (/forward|striker|winger|attack/.test(value)) return "Forward";
  return position ? "Other" : "Other";
}

function positionOptions(allData) {
  const groups = unique(
    selectedSeasons(allData)
      .flatMap((season) => season.players || [])
      .filter((player) => state.division === "All" || player.division === state.division)
      .map((player) => positionGroup(player.position))
  );
  const order = ["Goalkeeper", "Defender", "Midfielder", "Forward", "Other"];
  return ["All", "Non-Goalies", ...order.filter((group) => groups.includes(group))];
}

const teamCodeOverrides = {
  "gangat-warriors": "GNG",
};

function teamCode(team = {}) {
  const override = teamCodeOverrides[team.id];
  if (override) return override;
  const existing = String(team.shortName || team.abbreviation || "").trim();
  if (existing) return existing.toUpperCase();
  const initialsCode = String(team.name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return initialsCode.slice(0, 3) || "TBA";
}

function careerOVRMap(allData) {
  if (careerOvrCache.source === allData && careerOvrCache.ratings) return careerOvrCache.ratings;
  const careerPool = computeCombinedPlayerStats(allData, { stage: "all" });
  const ratings = new Map(playersWithOVR(careerPool, careerPool).map((player) => [player.id, player.ovr]));
  careerOvrCache = { source: allData, ratings };
  return ratings;
}

function championshipMap(seasons) {
  const champions = new Map();

  seasons.forEach((season) => {
    const awards = season.awards?.awards || [];
    awards
      .filter((award) => award.category === "Champion Team")
      .filter((award) => state.division === "All" || award.division === state.division)
      .forEach((award) => {
        const team = (season.teams || []).find((candidate) => candidate.id === award.teamId);
        (team?.roster || []).forEach((player) => {
          const current = champions.get(player.id) || { count: 0, labels: [] };
          current.count += 1;
          current.labels.push(`${season.year} ${award.division || team.division || ""} - ${award.winner}`.trim());
          champions.set(player.id, current);
        });
      });
  });

  return champions;
}

function aggregatePlayers(allData) {
  const cacheKey = `${state.season}|${state.stage}|${state.division}`;
  if (aggregateCache.source === allData && aggregateCache.key === cacheKey && aggregateCache.players) {
    return aggregateCache.players;
  }
  const seasons = selectedSeasons(allData);
  const map = new Map();

  seasons.forEach((season) => {
    computePlayerStats(season, { stage: state.stage })
      .filter((player) => state.division === "All" || player.division === state.division)
      .forEach((player) => {
        const current = map.get(player.id) || {
          id: player.id,
          name: player.name,
          goals: 0,
          wins: 0,
          ties: 0,
          losses: 0,
          gamesPlayed: 0,
          seasons: [],
          divisions: [],
          teamHistory: [],
        };

        current.name = player.name || current.name;
        current.photo = player.photo || current.photo || "";
        current.position = player.position || current.position || "";
        current.positionGroup = positionGroup(current.position);
        current.teamId = player.teamId || current.teamId || "";
        current.teamName = player.teamName || current.teamName || "";
        current.latestYear = season.year;
        current.goals += Number(player.goals) || 0;
        current.wins += Number(player.wins) || 0;
        current.ties += Number(player.ties) || 0;
        current.losses += Number(player.losses) || 0;
        current.gamesPlayed += Number(player.gamesPlayed) || 0;
        current.seasons.push(season.year);
        current.divisions.push(player.division);
        if (player.teamId || player.teamName) {
          const seasonTeam = (season.teams || []).find((team) => team.id === player.teamId);
          current.teamHistory.push({
            id: player.teamId || "",
            name: player.teamName || "Team coming soon",
            shortName: teamCode(seasonTeam || { id: player.teamId, name: player.teamName }),
            year: season.year,
          });
        }
        map.set(player.id, current);
      });
  });

  const players = [...map.values()].map((player) => ({
    ...player,
    seasons: unique(player.seasons),
    divisions: unique(player.divisions),
    goalsPerGame: player.gamesPlayed ? player.goals / player.gamesPlayed : 0,
    winsPerGame: player.gamesPlayed ? player.wins / player.gamesPlayed : 0,
    teamHistory: player.teamHistory.filter(
      (team, index, list) => list.findIndex((item) => item.id === team.id && item.year === team.year) === index
    ),
  }));
  aggregateCache = { source: allData, key: cacheKey, players };
  return players;
}

function sortPlayers(players) {
  const direction = state.sortDirection === "desc" ? 1 : -1;
  const tieBreakers = {
    goals: ["goals", "wins", "ovr"],
    goalsPerGame: ["goalsPerGame", "goals", "wins", "ovr"],
    championships: ["championships", "goals", "wins", "ovr"],
    ovr: ["ovr", "goals", "wins"],
    gamesPlayed: ["gamesPlayed", "goals", "wins", "ovr"],
    wins: ["wins", "goals", "ovr"],
    winsPerGame: ["winsPerGame", "wins", "goals", "ovr"],
    ties: ["ties", "wins", "goals", "ovr"],
    losses: ["losses", "goals", "wins", "ovr"],
  }[state.metric] || ["goals", "wins", "ovr"];

  return [...players].sort((a, b) => {
    for (const key of tieBreakers) {
      const difference = ((Number(b[key]) || 0) - (Number(a[key]) || 0)) * direction;
      if (difference) return difference;
    }
    return a.name.localeCompare(b.name) * direction;
  });
}

function filteredPlayers(allData) {
  const ratings = careerOVRMap(allData);
  const championships = championshipMap(selectedSeasons(allData));
  const min = Math.max(0, Number(state.minGames) || 0);
  const query = state.search.trim().toLowerCase();

  const players = aggregatePlayers(allData)
    .map((player) => {
      const titleRecord = championships.get(player.id) || { count: 0, labels: [] };
      return {
        ...player,
        ovr: ratings.get(player.id) ?? null,
        championships: titleRecord.count,
        championshipLabels: titleRecord.labels,
      };
    })
    .filter((player) => {
      if (state.position === "All") return true;
      if (state.position === "Non-Goalies") return player.positionGroup !== "Goalkeeper";
      return player.positionGroup === state.position;
    })
    .filter((player) => player.gamesPlayed >= min)
    .filter((player) => {
      if (!query) return true;
      const teams = player.teamHistory.map((team) => `${team.name} ${team.shortName}`).join(" ");
      return [player.name, teams, player.position, player.positionGroup, ...player.seasons]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });

  return sortPlayers(players);
}

function playerAvatar(player) {
  return player.photo ? `<img src="${escapeHTML(player.photo)}" alt="" loading="lazy">` : escapeHTML(initials(player.name));
}

function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "PL";
}

function teamLabel(player) {
  const codes = unique(player.teamHistory.map((team) => team.shortName || teamCode(team)));
  if (!codes.length) return teamCode({ id: player.teamId, name: player.teamName });
  return codes.join(" / ");
}

function teamLinks(player) {
  if (!player.teamHistory.length) return escapeHTML(teamLabel(player));
  return player.teamHistory.map((team) => {
    const code = escapeHTML(team.shortName);
    if (!team.id) return code;
    const label = escapeHTML(`${team.name} (${team.year})`);
    return `<a class="players-team-link" href="./team.html?season=${encodeURIComponent(team.year)}&amp;id=${encodeURIComponent(team.id)}" aria-label="${label}" title="${label}">${code}</a>`;
  }).join(" / ");
}

function metricValue(player) {
  const value = Number(player[state.metric]) || 0;
  return ["goalsPerGame", "winsPerGame"].includes(state.metric) ? value.toFixed(2) : value;
}

function gameRangeLabel() {
  const min = Math.max(0, Number(state.minGames) || 0);
  return min ? `${min}+ games` : "Any games played";
}

function filterScopePills() {
  return [
    state.season === "All" ? "All Seasons" : state.season,
    state.division === "All" ? "All Divisions" : state.division,
    state.position === "All" ? "All Positions" : state.position,
    stageLabel(),
  ]
    .map((label) => `<span class="players-scope-pill">${escapeHTML(label)}</span>`)
    .join("");
}

function renderMetricToggle() {
  return `
    <div class="players-stat-type">
      <span class="players-filter-label">Stats Type</span>
      <div class="players-metric-toggle" role="group" aria-label="Stats Type">
        ${metricOptions
          .map(
            (option) => `
              <button
                type="button"
                class="players-metric-button${state.metric === option.value ? " active" : ""}"
                data-player-metric="${escapeHTML(option.value)}"
                aria-pressed="${state.metric === option.value ? "true" : "false"}"
                aria-label="${escapeHTML(option.label)}${state.metric === option.value ? `: ${escapeHTML(sortDirectionLabel())}` : ""}"
              >${escapeHTML(metricButtonLabel(option))}</button>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}
function selectControl(id, label, options, selected) {
  return `
    <div class="control">
      <label for="${escapeHTML(id)}">${escapeHTML(label)}</label>
      <select id="${escapeHTML(id)}">
        ${options
          .map((option) => {
            const value = typeof option === "object" ? option.value : option;
            const text = typeof option === "object" ? option.label : option;
            return `<option value="${escapeHTML(value)}"${String(value) === String(selected) ? " selected" : ""}>${escapeHTML(text)}</option>`;
          })
          .join("")}
      </select>
    </div>
  `;
}

function numberControl(id, label, placeholder, value) {
  return `
    <div class="control">
      <label for="${escapeHTML(id)}">${escapeHTML(label)}</label>
      <input id="${escapeHTML(id)}" type="number" inputmode="numeric" min="0" step="1" placeholder="${escapeHTML(placeholder)}" value="${escapeHTML(value)}">
    </div>
  `;
}

function leaderSpotlight(player) {
  if (!player) return "";
  return `
    <article class="players-leader-spotlight">
      <div class="players-leader-rank">1</div>
      <div class="players-avatar large" aria-hidden="true">${playerAvatar(player)}</div>
      <div class="players-leader-copy">
      <span class="eyebrow">${state.sortDirection === "asc" ? "Lowest in" : "Number One in"} ${escapeHTML(metricLabel())}</span>
        <h3><a href="./player.html?id=${escapeHTML(player.id)}">${escapeHTML(player.name)}</a></h3>
        <p>${escapeHTML(teamLabel(player))} | ${escapeHTML(player.positionGroup)}</p>
      </div>
      <div class="players-leader-value">
        <strong>${escapeHTML(metricValue(player))}</strong>
        <span>${escapeHTML(metricLabel())}</span>
      </div>
      <a class="button secondary" href="./player.html?id=${escapeHTML(player.id)}">View Profile</a>
    </article>
  `;
}

function metricCell(player, metric, label) {
  const active = state.metric === metric ? " active-metric" : "";
  const numericValue = Number(player[metric]) || 0;
  const displayValue = ["goalsPerGame", "winsPerGame"].includes(metric) ? numericValue.toFixed(2) : numericValue;
  const value =
    metric === "ovr"
      ? `<span class="players-ovr-badge">${escapeHTML(player.ovr ?? "N/A")}</span>`
      : metric === "championships" && player.championships > 0
        ? `<span class="players-title-count" title="${escapeHTML(player.championshipLabels.join(" | "))}">${escapeHTML(player.championships)}</span>`
        : escapeHTML(displayValue);
  return `<td class="numeric${active}" data-label="${escapeHTML(label)}">${value}</td>`;
}

function leaderboardTable(players) {
  const rows = state.leaderboardExpanded ? players : players.slice(0, 10);
  if (!rows.length) return statusMessage("empty", "No players match these filters.");
  const showSelectedMetric = !["goals", "gamesPlayed"].includes(state.metric);
  const selectedMetricLabel = metricLabel();
  const canExpand = players.length > 10;
  const resultsLabel = state.leaderboardExpanded ? "All qualifying players" : `First ${rows.length} players`;

  return `
    <div class="players-table-wrap">
      <table class="players-rank-table">
        <caption class="sr-only">${escapeHTML(resultsLabel)} ranked by ${escapeHTML(metricLabel())} ${escapeHTML(sortDirectionLabel())}</caption>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Name</th>
            <th scope="col">Team</th>
            <th scope="col">Position</th>
            <th scope="col">Season</th>
            <th scope="col" class="numeric${state.metric === "gamesPlayed" ? " active-metric" : ""}">GP</th>
            <th scope="col" class="numeric${state.metric === "goals" ? " active-metric" : ""}">Goals</th>
            ${showSelectedMetric ? `<th scope="col" class="numeric active-metric">${escapeHTML(selectedMetricLabel)}</th>` : ""}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (player, index) => `
                <tr>
                  <td data-label="Rank"><span class="players-table-rank${index < 3 ? " top-three" : ""}">#${index + 1}</span></td>
                  <td data-label="Name">
                    <div class="players-name-cell">
                      <span class="players-avatar" aria-hidden="true">${playerAvatar(player)}</span>
                      <span>
                        <a href="./player.html?id=${escapeHTML(player.id)}">${escapeHTML(player.name)}</a>
                        <small>${escapeHTML(player.divisions.join(" / ") || "Division coming soon")}</small>
                      </span>
                    </div>
                  </td>
                  <td data-label="Team">
                    <span>${teamLinks(player)}</span>
                  </td>
                  <td data-label="Position">${escapeHTML(player.positionGroup)}</td>
                  <td data-label="Season">${escapeHTML(player.seasons.join(", "))}</td>
                  ${metricCell(player, "gamesPlayed", "GP")}
                  ${metricCell(player, "goals", "Goals")}
                  ${showSelectedMetric ? metricCell(player, state.metric, selectedMetricLabel) : ""}
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    </div>
    ${canExpand ? `
      <div class="players-list-actions">
        <span>Showing ${escapeHTML(rows.length)} of ${escapeHTML(players.length)} players</span>
        <button class="button secondary" id="toggle-leaderboard" type="button" aria-expanded="${String(state.leaderboardExpanded)}">
          ${state.leaderboardExpanded ? "Show Less" : "Show More"}
        </button>
      </div>
    ` : ""}
  `;
}

function summaryTiles(players) {
  const leader = players[0];
  return `
    <div class="players-summary-row">
      <div><span>Eligible Players</span><strong>${escapeHTML(players.length)}</strong></div>
      <div><span>${state.sortDirection === "asc" ? "First listed" : "Current Leader"}</span><strong>${escapeHTML(leader.name)}</strong></div>
      <div><span>${state.sortDirection === "asc" ? "Lowest" : "Leading"} ${escapeHTML(metricLabel())}</span><strong>${escapeHTML(metricValue(leader))}</strong></div>
      <div><span>Games Range</span><strong>${escapeHTML(gameRangeLabel())}</strong></div>
    </div>
  `;
}

function render(allData) {
  const positions = positionOptions(allData);
  if (!positions.includes(state.position)) state.position = "All";
  root.innerHTML = `
    <div class="players-dashboard">
      <section class="section-panel players-page-hero">
        <div>
          <span class="eyebrow">LSL Player Rankings</span>
          <h1>Players</h1>
        </div>
        <div class="players-hero-actions">
          <a class="button primary" href="./player-vs-player.html">Compare Players</a>
          <a class="button secondary" href="./all-time.html">All Time Stats</a>
        </div>
      </section>

      <section class="section-panel players-filter-card">
        <div class="players-section-heading">
          <div>
            <span class="eyebrow">Filters</span>
            <h2>Build Your Leaderboard</h2>
          </div>
          <button class="button secondary players-reset-button" id="reset-filters" type="button">Reset</button>
        </div>

        ${renderMetricToggle()}

        <div class="players-filter-grid">
          ${selectControl("stage", "Game Type", stageOptions, state.stage)}
          ${selectControl("season", "Season", [{ value: "All", label: "All Seasons" }, ...SITE.seasons.map((season) => ({ value: season, label: season }))], state.season)}
          ${selectControl("division", "Division", [
            { value: "All", label: "All Divisions" },
            { value: "Seniors", label: "Seniors" },
            { value: "Juniors", label: "Juniors" },
          ], state.division)}
          ${selectControl("position", "Position", positions, state.position)}
          ${numberControl("minGames", "Minimum Games", "0", state.minGames)}
          <div class="control players-search-control">
            <label for="search">Search Players</label>
            <input id="search" type="search" placeholder="Player or team" value="${escapeHTML(state.search)}">
          </div>
        </div>
      </section>

      <section class="section-panel players-leaderboard-card"></section>
    </div>
  `;

  const results = root.querySelector(".players-leaderboard-card");
  function updateResults() {
    const players = filteredPlayers(allData);
    results.innerHTML = `
        <div class="players-section-heading players-results-heading">
          <div>
            <span class="eyebrow">${state.leaderboardExpanded || players.length <= 10 ? "Results" : state.sortDirection === "asc" ? "Bottom 10" : "Top 10"}</span>
            <h2>${escapeHTML(metricLabel())} Rankings</h2>
            <p>${players.length} ${players.length === 1 ? "player" : "players"} &middot; ${state.sortDirection === "asc" ? "Lowest first" : "Highest first"}</p>
          </div>
          <div class="players-scope-row">${filterScopePills()}</div>
        </div>

        ${players.length ? summaryTiles(players) : ""}
        ${leaderSpotlight(players[0])}
        ${leaderboardTable(players)}
    `;
  }
  updateResults();

  root.querySelectorAll("[data-player-metric]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextMetric = button.dataset.playerMetric;
      state.sortDirection = state.metric === nextMetric && state.sortDirection === "desc" ? "asc" : "desc";
      state.metric = nextMetric;
      state.leaderboardExpanded = false;
      root.querySelectorAll("[data-player-metric]").forEach((control) => {
        const option = metricOptions.find((item) => item.value === control.dataset.playerMetric);
        const active = control === button;
        control.classList.toggle("active", active);
        control.setAttribute("aria-pressed", String(active));
        control.setAttribute("aria-label", active ? `${option.label}: ${sortDirectionLabel()}` : option.label);
        control.textContent = metricButtonLabel(option);
      });
      updateResults();
    });
  });

  ["stage", "season", "division", "position"].forEach((id) => {
    document.getElementById(id).addEventListener("change", (event) => {
      state[id] = event.target.value;
      state.leaderboardExpanded = false;
      if (id === "season" || id === "division") {
        state.position = "All";
        render(allData);
        document.getElementById(id).focus({ preventScroll: true });
      } else updateResults();
    });
  });
  for (const id of ["minGames", "search"]) {
    document.getElementById(id).addEventListener("input", (event) => {
      state[id] = event.target.value;
      state.leaderboardExpanded = false;
      updateResults();
    });
  }

  results.addEventListener("click", (event) => {
    if (!event.target.closest("#toggle-leaderboard")) return;
    state.leaderboardExpanded = !state.leaderboardExpanded;
    updateResults();
    const focus = state.leaderboardExpanded
      ? results.querySelector("tbody tr:nth-child(11) .players-name-cell a")
      : results.querySelector("#toggle-leaderboard");
    focus?.focus();
  });

  document.getElementById("reset-filters").addEventListener("click", () => {
    state = { ...defaults };
    render(allData);
    document.getElementById("reset-filters").focus({ preventScroll: true });
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading players...");
  try {
    render(await loadAllSeasons(SITE.seasons, ["teams", "players", "matches", "awards", "playoffs"]));
  } catch (error) {
    console.error(error);
    root.innerHTML = `
      <section class="section-panel">
        ${statusMessage("error", "Could not load player rankings. Please try again.")}
      </section>
    `;
  }
}

init();


