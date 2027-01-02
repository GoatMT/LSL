import { renderPlayoffBracket } from "../../components/playoffBracket.js?v=202701020241";
import { renderStandingsTable } from "../../components/standingsTable.js?v=202701020241";
import { SITE } from "../core/config.js?v=202701020241";
import { loadAllSeasons, loadSeasonData } from "../core/dataLoader.js?v=202701020241";
import { calculateStandings, computePlayerStats } from "../core/leagueEngine.js?v=202701020241";
import { setupLayout } from "../core/layout.js?v=202701020241";
import { controlSelect, escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020241";

setupLayout("season-recap.html");
setDocumentTitle("Season Recap");

const root = document.getElementById("page-root");
const RECAP_SEASONS = SITE.seasons.filter((year) => Number(year) >= 2024 && Number(year) <= 2026);
const RECAP_DATA_FILES = ["teams", "players", "matches", "playoffs", "awards"];
let state = { season: "2026" };
let currentData = null;

function playoffDataForDivision(playoffs = {}, division) {
  if (Array.isArray(playoffs.divisions)) {
    return playoffs.divisions.find((item) => item.division === division) || { rounds: [] };
  }
  if (playoffs.division && playoffs.division !== division) return { rounds: [] };
  return playoffs;
}

function awardCard(award, category) {
  const item = award || { category, winner: "Not listed yet", sourceNote: "No source record has been added yet." };
  return `
    <article class="card recap-award-card">
      <span class="award-title">${escapeHTML(category)}</span>
      <h3>${escapeHTML(item.winner)}</h3>
      <p>${escapeHTML(item.sourceNote || "Source note not listed.")}</p>
    </article>
  `;
}

function leaderRows(players) {
  const top = players.filter((player) => player.goals > 0).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, 5);
  if (!top.length) return statusMessage("empty", "No scorer records listed yet.");
  return `
    <div class="team-player-list">
      ${top
        .map(
          (player, index) => `
            <a class="team-player-row recap-scorer-row" href="./player.html?id=${escapeHTML(player.id)}">
              <span class="rank-badge">${index + 1}</span>
              <strong>${escapeHTML(player.name)}</strong>
              <span class="recap-scorer-team">${escapeHTML(player.teamName || "Team TBA")}</span>
              <span class="recap-scorer-stat"><b>${player.goals}</b><small>Goals</small></span>
              <span class="recap-scorer-stat"><b>${player.points}</b><small>Points</small></span>
            </a>
          `
        )
        .join("")}
    </div>
  `;
}

function renderDivisionRecap(data, division) {
  const isCurrentSeason = String(data.year) === String(SITE.upcomingSeason) && !data.playoffs?.champion;
  const awards = (data.awards?.awards || []).filter((award) => award.division === division);
  const awardByCategory = new Map(awards.map((award) => [award.category, award]));
  const rows = calculateStandings(data, { division });
  const players = computePlayerStats(data, { stage: "regular" }).filter((player) => player.division === division);
  const uncredited = rows.reduce((sum, row) => sum + row.gf, 0) - players.reduce((sum, player) => sum + player.goals, 0);
  const playoffData = playoffDataForDivision(data.playoffs, division);

  // 2024 and 2025 both had an actual third-place game on Finals Day, so
  // that slot shows the real "3rd Place Team" award. 2026 didn't schedule
  // a third-place match, so that slot instead shows the regular-season
  // champion (Leeward Lions) under a "League Champions (Regular Season)"
  // label, reusing the existing "Best Regular Season Team" award record.
  const thirdSlot =
    String(data.year) === "2026"
      ? { lookup: "Best Regular Season Team", label: "League Champions (Regular Season)" }
      : { lookup: "3rd Place Team", label: "3rd Place Team" };

  const awardSlots = [
    { lookup: "Champion Team", label: "Champion Team" },
    thirdSlot,
    { lookup: "MVP", label: "MVP" },
    { lookup: "Golden Boot", label: "Golden Boot" },
  ];

  return `
    <section class="section-panel recap-division-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">${escapeHTML(division)}</span>
          <h2>${escapeHTML(data.year)} ${escapeHTML(division)} ${isCurrentSeason ? "Season So Far" : "Recap"}</h2>
          <p>${isCurrentSeason ? "Current table, leaders, honors status, and playoff picture for this active season." : "Champions, final table, leaders, and playoff bracket for this division."}</p>
        </div>
        ${isCurrentSeason ? '<span class="pill green">Live Season</span>' : '<span class="pill">Completed Season</span>'}
      </div>
      <div class="award-season-grid recap-award-grid">
        ${awardSlots.map((slot) => awardCard(awardByCategory.get(slot.lookup), slot.label)).join("")}
      </div>
      <div class="recap-split">
        <div class="card">
          <div class="player-detail-card-head">
            <span class="eyebrow">Top Scorers</span>
          </div>
          ${leaderRows(players)}
        </div>
        <div class="card">
          <div class="player-detail-card-head">
            <span class="eyebrow">Quick Numbers</span>
          </div>
          <div class="stat-grid">
            <div class="stat-box"><span>Teams</span><strong>${rows.length}</strong></div>
            <div class="stat-box"><span>Matches</span><strong>${(data.matches || []).filter((match) => match.division === division && match.stage === "regular").length}</strong></div>
            <div class="stat-box"><span>Goals</span><strong>${rows.reduce((sum, row) => sum + row.gf, 0)}</strong></div>
            <div class="stat-box"><span>Players</span><strong>${players.length}</strong></div>
          </div>
          ${uncredited > 0 ? `<p>${uncredited} regular-season goals have no recorded scorer.</p>` : ""}
        </div>
      </div>
      <div class="recap-block">
        <div class="section-head compact-head">
          <div>
            <span class="eyebrow">${isCurrentSeason ? "Current Table" : "Final Table"}</span>
            <h3>${isCurrentSeason ? "Standings So Far" : "Regular Season Standings"}</h3>
          </div>
        </div>
        ${renderStandingsTable(rows, data.year)}
      </div>
      <div class="recap-block">
        <div class="section-head compact-head">
          <div>
            <span class="eyebrow">Playoffs</span>
            <h3>Bracket</h3>
          </div>
        </div>
        ${renderPlayoffBracket(playoffData)}
      </div>
    </section>
  `;
}

function render(data, errorMessage = "") {
  const seasons = Array.isArray(data) ? data : [data];
  const allYears = state.season === "all";
  const selectedSeason = seasons[0] || {};
  const isCurrentSeason = !allYears && String(selectedSeason.year) === String(SITE.upcomingSeason) && !selectedSeason.playoffs?.champion;
  const heading = allYears ? "All Years Recap" : `${selectedSeason.year} ${isCurrentSeason ? "Season So Far" : "Recap"}`;
  const description = allYears
    ? `Completed season recaps from ${RECAP_SEASONS[0]} to ${RECAP_SEASONS.at(-1)}.`
    : `${selectedSeason.event?.name || "Season summary"} | ${selectedSeason.event?.dates || "Dates TBA"}${isCurrentSeason ? " | Results update as games are completed" : ""}`;
  const seasonOptions = [
    { value: "all", label: "All Years" },
    ...RECAP_SEASONS.map((year) => ({ value: year, label: year })),
  ];
  root.innerHTML = `
    <section class="section-panel people-panel people-hero-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">${allYears ? "Season Archive" : isCurrentSeason ? "Active Season" : "Season Recap"}</span>
          <h1>${escapeHTML(heading)}</h1>
          <p>${escapeHTML(description)}</p>
        </div>
      </div>
      <div class="controls">
        ${controlSelect("season", "Season", seasonOptions, state.season)}
      </div>
    </section>
    ${errorMessage ? statusMessage("error", errorMessage) : ""}
    ${seasons.length ? seasons.map((season) => {
      const divisions = [...new Set((season.teams || []).map((team) => team.division).filter(Boolean))];
      return divisions.length
        ? divisions.map((division) => renderDivisionRecap(season, division)).join("")
        : statusMessage("empty", `No divisions are listed for ${escapeHTML(season.year)} yet.`);
    }).join("") : statusMessage("empty", "No season recaps are available yet.")}
  `;

  document.getElementById("season").addEventListener("change", async (event) => {
    const previousSeason = state.season;
    state.season = event.target.value;
    root.innerHTML = statusMessage("loading", state.season === "all" ? "Loading all season recaps..." : `Loading ${state.season} recap...`);
    try {
      currentData = state.season === "all"
        ? await loadAllSeasons(RECAP_SEASONS, RECAP_DATA_FILES)
        : await loadSeasonData(state.season, RECAP_DATA_FILES);
      render(currentData);
    } catch (error) {
      console.error("Could not load season recap", error);
      state.season = previousSeason;
      render(currentData, "The selected recap could not be loaded. Please try again.");
    }
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading season recap...");
  try {
    currentData = await loadSeasonData(state.season, RECAP_DATA_FILES);
    render(currentData);
  } catch (error) {
    console.error("Could not load the 2026 season recap", error);
    root.innerHTML = statusMessage("error", "The season recap could not be loaded. Please try again.");
  }
}

init();


