import { renderRatingGuide } from "../../components/ratingGuide.js?v=202701020241";
import { loadAllSeasons } from "../core/dataLoader.js?v=202701020241";
import { computeCombinedPlayerStats, computePlayerStats, playersWithOVR } from "../core/leagueEngine.js?v=202701020241";
import { setupLayout } from "../core/layout.js?v=202701020241";
import { SITE } from "../core/config.js?v=202701020241";
import { controlSelect, escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020241";

setupLayout("player-tiers.html");

const root = document.getElementById("page-root");
const state = {
  season: "All",
  division: "All",
  position: "All",
  stage: "all",
  metric: "ovr",
  expandedTiers: new Set(),
  minGames: "",
  search: "",
  collapsedTiers: new Set(),
  guideOpen: typeof window !== "undefined" && window.location.hash === "#how-overalls-work",
  filtersOpen: typeof window === "undefined" || window.innerWidth > 680,
};

const stageOptions = [
  { value: "all", label: "All Games" },
  { value: "regular", label: "Regular Season" },
  { value: "playoffs", label: "Playoffs" },
];

const metricOptions = [
  { value: "goals", label: "Goals" },
  { value: "goalsPerGame", label: "Goals per game" },
  { value: "championships", label: "Championships" },
  { value: "ovr", label: "OVR" },
  { value: "gamesPlayed", label: "Games Played" },
  { value: "wins", label: "Wins" },
  { value: "winsPerGame", label: "Wins per game" },
];

const goalkeeperMetricOptions = [
  { value: "goals", label: "Goals" },
  { value: "championships", label: "Championships" },
  { value: "ovr", label: "OVR" },
  { value: "gamesPlayed", label: "Games Played" },
  { value: "wins", label: "Wins" },
  { value: "winsPerGame", label: "Wins per game" },
  { value: "goalsAgainstPerGame", label: "Goals against per game" },
  { value: "cleanSheets", label: "Clean Sheets" },
];

const positionOptions = [
  { value: "All", label: "All Positions" },
  { value: "Goalkeeper", label: "Goalkeeper" },
  { value: "Defender", label: "Defender" },
  { value: "Midfielder", label: "Midfielder" },
  { value: "Forward", label: "Forward" },
  { value: "Other", label: "Other" },
];

const tierOrder = ["S", "A", "B", "C", "D", "F"];

function metricTier(value, metric) {
  if (!Number.isFinite(value)) return "F";
  if (metric === "ovr") {
    if (value >= 85) return "S";
    if (value >= 80) return "A";
    if (value >= 74) return "B";
    if (value >= 67) return "C";
    if (value >= 60) return "D";
    return "F";
  }
  if (metric === "losses") {
    if (value === 0) return "S";
    if (value <= 1) return "A";
    if (value <= 2) return "B";
    if (value <= 3) return "C";
    if (value <= 4) return "D";
    return "F";
  }
  if (metric === "goalsPerGame") {
    if (value >= 1.4) return "S";
    if (value >= 1) return "A";
    if (value >= 0.65) return "B";
    if (value >= 0.4) return "C";
    if (value >= 0.2) return "D";
    return "F";
  }
  if (metric === "winsPerGame") {
    if (value >= 0.75) return "S";
    if (value >= 0.6) return "A";
    if (value >= 0.45) return "B";
    if (value >= 0.33) return "C";
    if (value > 0) return "D";
    return "F";
  }
  if (metric === "goalsAgainstPerGame") {
    if (value <= 0.75) return "S";
    if (value <= 1.25) return "A";
    if (value <= 1.75) return "B";
    if (value <= 2.25) return "C";
    if (value <= 3) return "D";
    return "F";
  }
  if (metric === "cleanSheets") {
    if (value >= 10) return "S";
    if (value >= 7) return "A";
    if (value >= 5) return "B";
    if (value >= 3) return "C";
    if (value >= 1) return "D";
    return "F";
  }
  if (metric === "championships") {
    if (value >= 3) return "S";
    if (value >= 2) return "A";
    if (value >= 1) return "B";
    return "F";
  }
  if (metric === "ties") {
    if (value >= 4) return "S";
    if (value >= 3) return "A";
    if (value >= 2) return "B";
    if (value >= 1) return "C";
    return "F";
  }
  const thresholds = {
    goals: [10, 7, 5, 3, 1],
    gamesPlayed: [20, 15, 10, 7, 3],
    wins: [10, 7, 5, 3, 1],
  }[metric] || [10, 7, 5, 3, 1];
  if (value >= thresholds[0]) return "S";
  if (value >= thresholds[1]) return "A";
  if (value >= thresholds[2]) return "B";
  if (value >= thresholds[3]) return "C";
  if (value >= thresholds[4]) return "D";
  return "F";
}

function metricValue(player, metric, ovr) {
  if (metric === "ovr") return ovr;
  if (metric === "goalsPerGame" || metric === "winsPerGame") {
    const games = Number(player.gamesPlayed) || 0;
    if (!games) return 0;
    const total = metric === "goalsPerGame" ? Number(player.goals) || 0 : Number(player.wins) || 0;
    return total / games;
  }
  if (metric === "goalsAgainstPerGame" || metric === "cleanSheets") {
    return player.goalkeeperGames ? player[metric] : null;
  }
  const value = Number(player[metric]);
  return Number.isFinite(value) ? value : 0;
}

function formatMetric(value, metric) {
  if (!Number.isFinite(value)) return "N/A";
  if (["goalsPerGame", "winsPerGame", "goalsAgainstPerGame"].includes(metric)) return value.toFixed(2);
  return String(Math.round(value));
}

function selectedMetric() {
  const options = metricOptionsForPosition();
  return options.find((option) => option.value === state.metric) || options[0];
}

function selectedStageLabel() {
  return stageOptions.find((option) => option.value === state.stage)?.label || "All Games";
}

function metricOptionsForPosition() {
  const options = state.position === "Goalkeeper" ? goalkeeperMetricOptions : metricOptions;
  return state.stage === "regular" ? options.filter((option) => option.value !== "championships") : options;
}

function positionGroup(position = "") {
  const value = String(position).toLowerCase();
  if (/goal|keeper|goalie|gk/.test(value)) return "Goalkeeper";
  if (/defend|back|centre back|center back|cb/.test(value)) return "Defender";
  if (/mid|wing back/.test(value)) return "Midfielder";
  if (/forward|striker|winger|attack/.test(value)) return "Forward";
  return "Other";
}

function tierRange(tier, metric) {
  const ranges = {
    goals: { S: "10+", A: "7–9", B: "5–6", C: "3–4", D: "1–2", F: "0" },
    goalsPerGame: { S: "1.40+", A: "1.00–1.39", B: "0.65–0.99", C: "0.40–0.64", D: "0.20–0.39", F: "<0.20" },
    championships: { S: "3+", A: "2", B: "1", F: "0" },
    ovr: { S: "85–99", A: "80–84", B: "74–79", C: "67–73", D: "60–66", F: "0–59" },
    gamesPlayed: { S: "20+", A: "15–19", B: "10–14", C: "7–9", D: "3–6", F: "0–2" },
    wins: { S: "10+", A: "7–9", B: "5–6", C: "3–4", D: "1–2", F: "0" },
    winsPerGame: { S: "0.75+", A: "0.60–0.74", B: "0.45–0.59", C: "0.33–0.44", D: ">0–0.32", F: "0" },
    goalsAgainstPerGame: { S: "0.00–0.75", A: "0.76–1.25", B: "1.26–1.75", C: "1.76–2.25", D: "2.26–3.00", F: "3.01+" },
    cleanSheets: { S: "10+", A: "7–9", B: "5–6", C: "3–4", D: "1–2", F: "0" },
    ties: { S: "4+", A: "3", B: "2", C: "1", F: "0" },
    losses: { S: "0", A: "1", B: "2", C: "3", D: "4", F: "5+" },
  };
  return ranges[metric]?.[tier];
}

function seasonRows(allData) {
  if (state.season === "All") return computeCombinedPlayerStats(allData, { stage: state.stage });
  const season = allData.find((data) => String(data.year) === state.season);
  return season ? computePlayerStats(season, { stage: state.stage }) : [];
}

// Compute once per scope. Searching and changing tier metrics only filter the rated rows.
let cachedScope;
function ratedRows(allData) {
  const key = [state.season, state.stage, state.division].join(":");
  if (cachedScope?.key === key && cachedScope.data === allData) return cachedScope.rows;
  const everyone = seasonRows(allData);
  // Filter before combining careers so returning Seniors retain their Juniors records.
  const scoped = state.division === "All" ? everyone : seasonRows(allData.map((season) => ({
    ...season,
    players: season.players.filter((player) => player.division === state.division),
  })));
  const rows = playersWithOVR(scoped, everyone).map((player) => ({
    ...player,
    championships: player.ratingTally?.championships ??
      Object.values(player.ratingTallies || {}).reduce((sum, tally) => sum + tally.championships, 0),
  }));
  cachedScope = { key, data: allData, rows };
  return rows;
}

function ascending(metric) {
  return metric === "losses" || metric === "goalsAgainstPerGame";
}

function tierRows(allData) {
  let rows = ratedRows(allData);
  if (state.position !== "All") rows = rows.filter((player) => positionGroup(player.position) === state.position);
  const minGames = Math.max(0, Number(state.minGames) || 0);
  if (minGames > 0) rows = rows.filter((player) => (Number(player.gamesPlayed) || 0) >= minGames);
  const search = state.search.trim().toLowerCase();
  return rows
    .filter((player) => !search || `${player.name} ${player.teamName} ${player.position}`.toLowerCase().includes(search))
    .map((player) => {
      const value = metricValue(player, state.metric, player.ovr);
      return {
        ...player,
        value,
        tier: metricTier(value, state.metric),
      };
    })
    .filter((player) => Number.isFinite(player.value))
    .sort((a, b) => {
      if (a.value !== b.value) return ascending(state.metric) ? a.value - b.value : b.value - a.value;
      const goalsTie = (Number(b.goals) || 0) - (Number(a.goals) || 0);
      if (goalsTie) return goalsTie;
      const winsTie = (Number(b.wins) || 0) - (Number(a.wins) || 0);
      if (winsTie) return winsTie;
      const lossesTie = (Number(a.losses) || 0) - (Number(b.losses) || 0);
      if (lossesTie) return lossesTie;
      return (Number(b.ovr) || 0) - (Number(a.ovr) || 0) || String(a.name || "").localeCompare(String(b.name || ""));
    });
}

function metricButtonLabel(option) {
  return option.label;
}

function renderMetricToggle() {
  return `
    <div class="player-tiers-stat-type">
      <span class="player-tiers-filter-label">Tier Stat</span>
      <div class="player-tiers-metric-toggle" role="group" aria-label="Tier Stat">
        ${metricOptionsForPosition().map((option) => `
          <button
            type="button"
            class="player-tiers-metric-button${state.metric === option.value ? " active" : ""}"
            data-tier-metric="${escapeHTML(option.value)}"
            aria-pressed="${state.metric === option.value ? "true" : "false"}"
            aria-label="${escapeHTML(option.label)}: ${ascending(option.value) ? "lowest first" : "highest first"}"
          >${escapeHTML(metricButtonLabel(option))}</button>
        `).join("")}
      </div>
    </div>
  `;
}

function renderPlayerRow(player, metric) {
  const href = `./player.html?id=${encodeURIComponent(player.id)}`;
  const detail = [player.teamName, player.position].filter(Boolean).map(escapeHTML).join(" &middot; ");
  return `
    <a class="player-tier-row" href="${escapeHTML(href)}">
      <span class="player-tier-identity">
        <strong class="player-tier-name">${escapeHTML(player.name || "Player TBA")}</strong>
        <span>${detail}</span>
        <small>${player.gamesPlayed} GP &middot; ${Number.isFinite(player.ovr) ? `${player.ovr} OVR` : "Not rated"}</small>
      </span>
      <span class="player-tier-stat">
        <strong>${escapeHTML(formatMetric(player.value, state.metric))}</strong>
        <small>${escapeHTML(metric.label)}</small>
      </span>
    </a>
  `;
}

function renderTierColumn(tier, rows, metric) {
  const players = rows.filter((player) => player.tier === tier);
  const expanded = state.expandedTiers.has(tier);
  const visible = expanded ? players : players.slice(0, 5);
  const tierKey = tier.toLowerCase();
  const collapsed = state.collapsedTiers.has(tier);
  return `
    <section class="player-tier-column tier-${tierKey}" aria-labelledby="tier-${tierKey}-title">
      <div class="player-tier-column-head">
        <div>
          <span class="tier-mark">${tier === "F" ? "–" : tier}</span>
          <h2 id="tier-${tierKey}-title">${tier === "F" ? "Other results" : `${tier}-Tier`} <span class="player-tier-range" title="${escapeHTML(metric.label)} range: ${escapeHTML(tierRange(tier, state.metric))}">(${escapeHTML(tierRange(tier, state.metric))})</span></h2>
        </div>
        <div class="player-tier-column-actions">
          <span class="pill">${players.length} player${players.length === 1 ? "" : "s"}</span>
          <button class="player-tier-toggle" type="button" data-tier-toggle="${tier}" aria-expanded="${String(!collapsed)}" aria-controls="tier-players-${tierKey}" title="${collapsed ? "Show" : "Hide"} ${tier === "F" ? "other" : tier + "-Tier"} players">
            <span aria-hidden="true">${collapsed ? "+" : "-"}</span>
            <span>${collapsed ? "Show" : "Hide"}</span>
          </button>
        </div>
      </div>
      <div class="player-tier-list" id="tier-players-${tierKey}"${collapsed ? " hidden" : ""}>
        ${collapsed ? "" : players.length ? visible.map((player) => renderPlayerRow(player, metric)).join("") : `<p class="player-tier-empty">No players in ${tier}-Tier for this selection.</p>`}
        ${!collapsed && players.length > 5 ? `<button class="button secondary" data-tier-more="${tier}" aria-expanded="${expanded}">${expanded ? "Show less" : "Show all " + players.length}</button>` : ""}
      </div>
    </section>
  `;
}
function render(allData) {
  root.innerHTML = `
    <section class="section-panel page-title-panel player-tiers-hero">
      <span class="eyebrow">PLAYER RATINGS</span>
      <h1>Player Tiers</h1>
    </section>

    ${renderRatingGuide(state.guideOpen)}

    <section class="section-panel player-tiers-filter-card">
      <details class="player-tiers-filter-drawer" id="tier-filter-drawer"${state.filtersOpen ? " open" : ""}>
        <summary><span>Player filters</span></summary>
        <div class="player-tiers-controls">
          ${controlSelect("tier-season", "Season", [{ value: "All", label: "All Seasons" }, ...SITE.seasons.map((year) => ({ value: year, label: year }))], state.season)}
          ${controlSelect("tier-division", "Division", [{ value: "All", label: "All Divisions" }, ...SITE.divisions.map((division) => ({ value: division, label: division }))], state.division)}
          ${controlSelect("tier-position", "Position", positionOptions, state.position)}
          ${controlSelect("tier-stage", "Stats Type", stageOptions, state.stage)}
          <label class="player-tiers-min-games">
            <span>Minimum Games</span>
            <input type="number" min="0" step="1" data-tier-min-games value="${escapeHTML(state.minGames)}" placeholder="0">
          </label>
          <label class="player-tiers-search">
            <span>Search Players</span>
            <input type="search" data-tier-search value="${escapeHTML(state.search)}" placeholder="Search by name or team">
          </label>
          ${renderMetricToggle()}
        </div>
      </details>
      <div class="player-tiers-scope" aria-live="polite"></div>
    </section>
    <section class="section-panel player-tiers-main"></section>
  `;

  function updateBoard() {
    const rows = tierRows(allData);
    const metric = selectedMetric();
    const seasonLabel = state.season === "All" ? "All Seasons" : state.season;
    const divisionLabel = state.division === "All" ? "All Divisions" : state.division;
    const positionLabel = positionOptions.find((option) => option.value === state.position)?.label || "All Positions";
    const stageLabel = stageOptions.find((option) => option.value === state.stage)?.label || "All Games";
    const minGames = Math.max(0, Number(state.minGames) || 0);
    const minGamesLabel = minGames ? `Minimum ${minGames} GP` : "No GP minimum";
    const tiers = tierOrder.filter((tier) => rows.some((row) => row.tier === tier));
    const allTiersCollapsed = tiers.every((tier) => state.collapsedTiers.has(tier));
    root.querySelector(".player-tiers-scope").innerHTML = `
        <span>Showing</span>
        <strong>${escapeHTML(seasonLabel)}</strong>
        <strong>${escapeHTML(divisionLabel)}</strong>
        <strong>${escapeHTML(positionLabel)}</strong>
        <strong>${escapeHTML(stageLabel)}</strong>
        <strong>${escapeHTML(metric.label)}</strong>
        <strong>${escapeHTML(minGamesLabel)}</strong>
        <strong>${rows.length} player${rows.length === 1 ? "" : "s"}</strong>
    `;
    root.querySelector(".player-tiers-main").innerHTML = `
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Tier board</span>
          <h2>${escapeHTML(metric.label)}</h2>
          <p>${ascending(state.metric) ? "Lowest" : "Highest"} first. Ties: goals, wins, fewer losses, then OVR.</p>
        </div>
        ${rows.length ? `<button class="player-tier-all-toggle" type="button" data-tier-all-toggle>${allTiersCollapsed ? "Expand all" : "Collapse all"}</button>` : ""}
      </div>
      ${rows.length ? `<div class="player-tier-grid">${tiers.map((tier) => renderTierColumn(tier, rows, metric)).join("")}</div>` : statusMessage("empty", "No players match these filters.")}
    `;
  }

  root.querySelector(".player-tiers-main").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const tier = button.dataset.tierToggle;
    const more = button.dataset.tierMore;
    if (more) {
      if (state.expandedTiers.has(more)) state.expandedTiers.delete(more);
      else state.expandedTiers.add(more);
      updateBoard();
      root.querySelector(`[data-tier-more="${more}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (tier) {
      if (state.collapsedTiers.has(tier)) state.collapsedTiers.delete(tier);
      else state.collapsedTiers.add(tier);
    } else if (button.hasAttribute("data-tier-all-toggle")) {
      state.collapsedTiers = root.querySelector('[data-tier-toggle][aria-expanded="true"]') ? new Set(tierOrder) : new Set();
    } else return;
    updateBoard();
    root.querySelector(tier ? `[data-tier-toggle="${tier}"]` : "[data-tier-all-toggle]")?.focus({ preventScroll: true });
  });

  for (const key of ["season", "division", "position", "stage"]) {
    root.querySelector(`#tier-${key}`).addEventListener("change", (event) => {
      state[key] = event.target.value;
      if (key === "position" || key === "stage") {
        state.metric = selectedMetric().value;
        root.querySelector(".player-tiers-stat-type").outerHTML = renderMetricToggle();
      }
      updateBoard();
    });
  }
  root.querySelector(".player-tiers-controls").addEventListener("click", (event) => {
    const metric = event.target.closest("[data-tier-metric]")?.dataset.tierMetric;
    if (!metric || metric === state.metric) return;
    state.metric = metric;
    root.querySelectorAll("[data-tier-metric]").forEach((button) => {
      const active = button.dataset.tierMetric === metric;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    updateBoard();
  });
  root.querySelector("[data-tier-min-games]").addEventListener("input", (event) => {
    state.minGames = event.target.value;
    updateBoard();
  });
  root.querySelector("[data-tier-search]").addEventListener("input", (event) => {
    state.search = event.target.value;
    updateBoard();
  });
  updateBoard();
}

async function init() {
  setDocumentTitle("Player Tiers");
  root.innerHTML = statusMessage("loading", "Loading player tiers...");
  try {
    const allData = await loadAllSeasons(SITE.seasons, ["teams", "players", "matches", "awards", "playoffs"]);
    if (!allData.length) {
      root.innerHTML = statusMessage("empty", "Player tiers are coming soon.");
      return;
    }
    render(allData);
    if (state.guideOpen) document.getElementById("how-overalls-work")?.scrollIntoView();
  } catch (error) {
    console.error(error);
    root.innerHTML = statusMessage("error", "Could not load player tiers right now.");
  }
}

init();


