import { setupLayout } from "../core/layout.js?v=202701011535";
import { loadAllSeasons } from "../core/dataLoader.js?v=202701011535";
import { buildSeasonComparison } from "../models/seasonComparisonModel.js?v=202701011535";
import { escapeHTML, formatDate, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701011535";

setupLayout("season-comparison.html");

const root = document.getElementById("page-root");
let division = "All";
let seasonData = [];

function renderMatchRecord(record, key) {
  if (!record) return `<p class="source-note">No scored matches are published for this selection.</p>`;
  const score = record.match;
  return `<p class="comparison-record"><strong>${escapeHTML(key === "total" ? `${record.total} combined goals` : `${record.margin}-goal margin`)}</strong><br>${escapeHTML(record.homeName)} ${score.homeScore}-${score.awayScore} ${escapeHTML(record.awayName)}<small>${escapeHTML(formatDate(score.date))}</small></p>`;
}

function renderSnapshot(snapshot, maxGoals) {
  return `
    <article class="card comparison-season-card">
      <header><span class="eyebrow">Season</span><h2>${escapeHTML(snapshot.year)}</h2></header>
      <div class="comparison-goals"><span>Goals on recorded final scores</span><strong>${snapshot.goals.toLocaleString()}</strong><div class="comparison-bar" role="img" aria-label="${snapshot.goals} goals"><span style="width:${Math.round((snapshot.goals / maxGoals) * 100)}%"></span></div></div>
      <div class="comparison-kpis"><div><span>Scored matches</span><strong>${snapshot.scoredMatches}</strong></div><div><span>Divisions with tables</span><strong>${snapshot.standings.filter((group) => group.rows.length).length}</strong></div></div>
      <section class="comparison-subsection"><h3>Top Scorers</h3>${snapshot.topScorers.length ? `<ol class="comparison-leader-list">${snapshot.topScorers.map((row) => `<li><span>${escapeHTML(row.name)}</span><strong>${row.goals}</strong></li>`).join("")}</ol>` : `<p class="source-note">No scorer totals reconcile with the published final scores for this filter.</p>`}</section>
      <section class="comparison-subsection"><h3>Standings Leaders</h3>${snapshot.standings.map((group) => `<div class="comparison-division"><span>${escapeHTML(group.division)}</span>${group.rows.length ? group.rows.slice(0, 3).map((row) => `<div><strong>${row.rank}.</strong> ${escapeHTML(row.team.name)} <b>${row.pts} pts</b></div>`).join("") + `<details class="comparison-full-standings"><summary>Full ${escapeHTML(group.division)} table</summary><div class="comparison-table-wrap"><table><thead><tr><th>Rank</th><th>Team</th><th>GP</th><th>W-D-L</th><th>PTS</th><th>GF</th><th>GA</th></tr></thead><tbody>${group.rows.map((row) => `<tr><td>${row.rank}</td><th scope="row">${escapeHTML(row.team.name)}</th><td>${row.gp}</td><td>${row.w}-${row.d}-${row.l}</td><td>${row.pts}</td><td>${row.gf}</td><td>${row.ga}</td></tr>`).join("")}</tbody></table></div></details>` : `<small>Standings not recorded</small>`}</div>`).join("")}</section>
      <section class="comparison-subsection"><h3>Season Records</h3>${renderMatchRecord(snapshot.records.highestTotal, "total")}${renderMatchRecord(snapshot.records.largestMargin, "margin")}</section>
    </article>
  `;
}

function render() {
  const snapshots = seasonData.map((data) => buildSeasonComparison(data, { division }));
  const values = snapshots.map((snapshot) => snapshot.goals);
  const maxGoals = Math.max(1, ...values);
  const goalsChange = values.length > 1 ? values.at(-1) - values[0] : 0;
  root.innerHTML = `
    <section class="section-panel feature-page-heading">
      <span class="eyebrow">Verified Historical Comparison</span>
      <h1>Season Comparison Lab</h1>
      <p>Compare source-recorded 2024-2026 goals, standings leaders, scorer leaders, and match records.</p>
      <div class="feature-controls" role="group" aria-label="Choose division">
        ${[["All", "All Divisions"], ["Seniors", "Seniors"], ["Juniors", "Juniors"]].map(([key, label]) => `<button type="button" class="button ${division === key ? "primary" : "secondary"}" data-comparison-division="${key}" aria-pressed="${division === key}">${label}</button>`).join("")}
      </div>
    </section>
    <section class="section-panel comparison-overview" aria-label="Comparison summary">
      <div><span class="eyebrow">2024 to 2026</span><strong>${goalsChange > 0 ? "+" : ""}${goalsChange.toLocaleString()}</strong><span>goal difference between first and latest season shown</span></div>
      <p>Goals and season records count only regular-season and playoff matches with both final scores recorded. Scorer leaders include only matches where listed scorer goals equal the scoreboard total. These are comparisons of published league data, not an independent audit of original paper sheets.</p>
    </section>
    <section class="comparison-grid" aria-label="Season-by-season comparison">${snapshots.map((snapshot) => renderSnapshot(snapshot, maxGoals)).join("")}</section>
    <p class="source-note">Unrecorded scores and unlinked scorers are excluded, not estimated. Standings are calculated from scored regular-season fixtures only.</p>
  `;
  root.querySelectorAll("[data-comparison-division]").forEach((button) => button.addEventListener("click", () => {
    division = button.dataset.comparisonDivision || "All";
    render();
  }));
}

async function init() {
  root.innerHTML = `<section class="section-panel">${statusMessage("loading", "Loading verified season records...")}</section>`;
  try {
    seasonData = await loadAllSeasons(["2024", "2025", "2026"], ["teams", "matches"]);
    setDocumentTitle("Season Comparison Lab");
    render();
  } catch (error) {
    console.error("Could not load season comparison data", error);
    root.innerHTML = `<section class="section-panel">${statusMessage("error", "Season comparison data could not be loaded. Please try again.")}</section>`;
  }
}

init();
