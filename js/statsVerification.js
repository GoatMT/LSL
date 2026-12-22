import { setupLayout } from "./main.js?v=20261221-lighttheme1";
import { loadAllSeasons, loadJSON } from "./dataLoader.js?v=20261206-data-availability1";
import { inspectMatchRecord } from "./statsVerificationModel.js";
import { getMatchTeams, regularSeasonGameLabel, scoreText } from "./leagueEngine.js?v=3.24-playoff-threshold";
import { escapeHTML, formatDate, setDocumentTitle, statusMessage } from "./utils.js";

setupLayout("stats-verification.html");

const root = document.getElementById("page-root");
let allMatches = [];
let corrections = [];
let filters = { year: "All", division: "All", state: "all" };

function currentMatches() {
  return allMatches.filter(({ data, match }) =>
    (filters.year === "All" || data.year === filters.year) &&
    (filters.division === "All" || match.division === filters.division) &&
    (filters.state === "all" || (filters.state === "review" ? !inspectMatchRecord(match).scorerTotalsMatch : inspectMatchRecord(match).scorerTotalsMatch))
  );
}

function statusClass(audit) {
  if (!audit.scoreRecorded) return "is-missing";
  if (!audit.scorersRecorded || !audit.scorerTotalsMatch) return "is-review";
  return "is-reconciled";
}

function renderMatchRow({ data, match }) {
  const audit = inspectMatchRecord(match);
  const { home, away } = getMatchTeams(data, match);
  const missing = [];
  if (!audit.scoreRecorded) missing.push("Final score not recorded");
  if (!audit.scorersRecorded) missing.push("Scorers not recorded");
  else if (audit.scoreRecorded && !audit.scorerTotalsMatch && audit.scorerTotal !== null) missing.push(`Scorers account for ${audit.scorerTotal} of ${audit.scoreboardTotal} goals`);
  else if (!audit.scoreRecorded && audit.scorerTotal !== null) missing.push("Scorers are listed, but no final score is available for comparison");
  else if (audit.scoreRecorded && !audit.scorerTotalsMatch) missing.push("Scorer totals cannot be checked");
  if (!audit.assistsRecorded) missing.push("Assists not recorded");
  if (!audit.shotsRecorded) missing.push("Shots not recorded");
  const title = `${home?.name || match.homeTeamName || "Team name not recorded"} vs ${away?.name || match.awayTeamName || "Team name not recorded"}`;
  const label = match.stage === "regular"
    ? regularSeasonGameLabel(data.matches, match)
    : match.label || "Playoffs";
  return `
    <article class="verification-match-row ${statusClass(audit)}">
      <div class="verification-match-heading"><div><span class="eyebrow">${escapeHTML(data.year)} ${escapeHTML(match.division || "LSL")} | ${escapeHTML(label)}</span><h3><a href="./game.html?id=${encodeURIComponent(match.id)}&season=${encodeURIComponent(data.year)}">${escapeHTML(title)}</a></h3><span class="source-note">${escapeHTML(formatDate(match.date))} | ${escapeHTML(scoreText(match))}</span></div><span class="verification-status">${escapeHTML(audit.scoringStatus)}</span></div>
      <div class="verification-field-grid">
        <span class="${audit.scoreRecorded ? "field-recorded" : "field-missing"}">Final score: ${audit.scoreRecorded ? "Recorded" : "Missing"}</span>
        <span class="${audit.scorersRecorded ? "field-recorded" : "field-missing"}">Scorers: ${audit.scorersRecorded ? (audit.scorerTotalsMatch ? `Recorded (${audit.scorerTotal})` : "Recorded, review total") : "Not recorded"}</span>
        <span class="${audit.assistsRecorded ? "field-recorded" : "field-missing"}">Assists list: ${audit.assistsRecorded ? "Included" : "Not recorded"}</span>
        <span class="${audit.shotsRecorded ? "field-recorded" : "field-missing"}">Shots list: ${audit.shotsRecorded ? "Included" : "Not recorded"}</span>
        <span class="${audit.matchSheetLinked ? "field-recorded" : "field-unknown"}">Sheet file: ${audit.matchSheetLinked ? "Linked" : "No file linked"}</span>
      </div>
      ${missing.length ? `<p class="verification-missing-list"><strong>Record gaps:</strong> ${escapeHTML(missing.join(" · "))}</p>` : ""}
    </article>
  `;
}

function correctionHistory() {
  const rows = corrections
    .filter((item) => filters.year === "All" || String(item.season || item.year || "") === filters.year)
    .slice()
    .sort((a, b) => String(b.correctedAt || "").localeCompare(String(a.correctedAt || "")));
  if (!rows.length) return `<div class="empty-state">No dated stat corrections are published in the correction register. Current data is shown as provided; past edits cannot be reconstructed from the available records.</div>`;
  return `<div class="correction-history-list">${rows.map((item) => `
    <article><time datetime="${escapeHTML(item.correctedAt || "")}">${escapeHTML(formatDate(String(item.correctedAt || "").slice(0, 10)))}</time><div><strong>${escapeHTML(item.field || "Field not specified")}</strong><p>${escapeHTML(item.note || "Correction note not provided")}</p><span>${escapeHTML(item.season || item.year || "Season not listed")} | ${escapeHTML(item.source || "Source not listed")}</span>${item.matchId ? `<a href="./game.html?id=${encodeURIComponent(item.matchId)}&season=${encodeURIComponent(item.season || item.year || "")}">Open match</a>` : ""}</div></article>
  `).join("")}</div>`;
}

function render(focusSelector = "") {
  const rows = currentMatches();
  const audits = rows.map(({ match }) => inspectMatchRecord(match));
  const scores = audits.filter((item) => item.scoreRecorded).length;
  const reconciled = audits.filter((item) => item.scorerTotalsMatch).length;
  const assistFields = audits.filter((item) => item.assistsRecorded).length;
  const shotFields = audits.filter((item) => item.shotsRecorded).length;
  const sheetFiles = audits.filter((item) => item.matchSheetLinked).length;
  root.innerHTML = `
    <section class="section-panel feature-page-heading">
      <span class="eyebrow">Source Data Audit</span><h1>Stats Verification Center</h1>
      <p>See which published match records include scores and event fields, where scorer totals need review, and whether a source sheet file is linked.</p>
      <div class="calendar-filters verification-filters">
        <label>Season<select id="verify-year">${["All", "2024", "2025", "2026"].map((value) => `<option value="${value}"${filters.year === value ? " selected" : ""}>${value === "All" ? "All Years" : value}</option>`).join("")}</select></label>
        <label>Division<select id="verify-division">${["All", "Seniors", "Juniors"].map((value) => `<option value="${value}"${filters.division === value ? " selected" : ""}>${value === "All" ? "All Divisions" : value}</option>`).join("")}</select></label>
        <label>Scoring Status<select id="verify-state"><option value="all"${filters.state === "all" ? " selected" : ""}>All records</option><option value="review"${filters.state === "review" ? " selected" : ""}>Needs score review</option><option value="complete"${filters.state === "complete" ? " selected" : ""}>Scorers reconcile</option></select></label>
      </div>
    </section>
    <section class="section-panel verification-summary" aria-label="Current data coverage">
      ${[["Match records", rows.length], ["Final scores", `${scores} / ${rows.length}`], ["Scorer totals reconcile", `${reconciled} / ${rows.length}`], ["Assist fields present", `${assistFields} / ${rows.length}`], ["Shot fields present", `${shotFields} / ${rows.length}`], ["Sheet files linked", sheetFiles]].map(([label, value]) => `<article><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong></article>`).join("")}
    </section>
    <p class="source-note verification-disclosure">A field being present does not independently verify the original match sheet. “No file linked” means the site data contains no sheet attachment; it does not prove that a paper sheet was never completed. Missing stats are never inferred.</p>
    <section class="section-panel verification-matches-panel"><div class="section-head compact-head"><div><span class="eyebrow">Regular Season and Playoffs</span><h2>Match Record Coverage</h2><p>${rows.length} records in this filter</p></div></div>${rows.length ? `<div class="verification-match-list">${rows.map(renderMatchRow).join("")}</div>` : `<div class="empty-state">No match records match these filters.</div>`}</section>
    <section class="section-panel correction-panel"><div class="section-head compact-head"><div><span class="eyebrow">Dated Audit Trail</span><h2>Correction History</h2><p>Entries appear only when a dated source record is supplied.</p></div></div>${correctionHistory()}</section>
  `;
  if (focusSelector) root.querySelector(focusSelector)?.focus({ preventScroll: true });
  root.querySelector("#verify-year").addEventListener("change", (event) => { filters.year = event.target.value; render("#verify-year"); });
  root.querySelector("#verify-division").addEventListener("change", (event) => { filters.division = event.target.value; render("#verify-division"); });
  root.querySelector("#verify-state").addEventListener("change", (event) => { filters.state = event.target.value; render("#verify-state"); });
}

async function init() {
  root.innerHTML = `<section class="section-panel">${statusMessage("loading", "Checking published match records...")}</section>`;
  try {
    const [seasons, correctionData] = await Promise.all([
      loadAllSeasons(["2024", "2025", "2026"], ["teams", "matches"]),
      loadJSON("./data/shared/stat-corrections.json", { corrections: [] }),
    ]);
    allMatches = seasons.flatMap((data) => (data.matches || [])
      .filter((match) => ["regular", "playoffs"].includes(match.stage))
      .map((match) => ({ data, match })));
    corrections = Array.isArray(correctionData?.corrections) ? correctionData.corrections : [];
    setDocumentTitle("Stats Verification Center");
    render();
  } catch (error) {
    console.error("Could not load stats verification records", error);
    root.innerHTML = `<section class="section-panel">${statusMessage("error", "Match record coverage could not be loaded. Please try again.")}</section>`;
  }
}

init();
