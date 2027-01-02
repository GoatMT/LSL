import { renderCoachCareerTable } from "../../components/careerTable.js?v=202701020241";
import { renderFormStrip } from "../../components/formStrip.js?v=202701020241";
import { loadAllSeasons } from "../core/dataLoader.js?v=202701020241";
import { buildCoachCareer, calculateCoachForm, computeCoachSummary, getCurrentCoach, getNextTeamMatch } from "../core/leagueEngine.js?v=202701020241";
import { setupLayout } from "../core/layout.js?v=202701020241";
import { emptyPage, escapeHTML, formatDate, getQueryParam, initials, setDocumentTitle, statusMessage, unique } from "../core/utils.js?v=202701020241";

setupLayout("coaches.html");

const root = document.getElementById("page-root");

function renderAchievements(coach) {
  const computed = [];
  if (Number(coach.championships) > 0) computed.push(`${coach.championships} championship${Number(coach.championships) === 1 ? "" : "s"}`);
  if (Number(coach.finals) > 0) computed.push(`${coach.finals} finals appearance${Number(coach.finals) === 1 ? "" : "s"}`);
  const achievements = unique([...(coach.ratingAchievements || []), ...computed]);
  if (!achievements.length) return '<p class="muted-text">No listed achievements yet.</p>';
  return '<ul class="coach-detail-list">' + achievements.map((item) => '<li>' + escapeHTML(item) + '</li>').join("") + '</ul>';
}

function renderCoachNextMatch(allData, coach) {
  if (!coach?.teamId) return "";
  const match = getNextTeamMatch(allData, coach.teamId);
  if (!match) return "";
  const data = match.data || allData.find((season) => season.year === match.season) || {};
  const isHome = match.homeTeamId === coach.teamId;
  const opponentId = isHome ? match.awayTeamId : match.homeTeamId;
  const opponent = (data.teams || []).find((team) => team.id === opponentId);
  return `
    <div class="profile-next-match-card next-match-card">
      <span class="eyebrow">Next Match</span>
      <h3>${escapeHTML(isHome ? "vs" : "@")} ${escapeHTML(opponent?.name || "Opponent TBA")}</h3>
      <p>${escapeHTML(coach.teamName || "Current team")} | ${escapeHTML(formatDate(match.date))} | ${escapeHTML(match.time || "Time TBA")}</p>
    </div>
  `;
}


async function init() {
  root.innerHTML = statusMessage("loading", "Loading coach profile...");
  const id = getQueryParam("id");
  const allData = await loadAllSeasons();
  const current = getCurrentCoach(allData, id);
  const summary = computeCoachSummary(allData, { combineDivisions: true }).find((row) => row.id === id);
  const career = buildCoachCareer(allData, id);
  const form = calculateCoachForm(allData, id, { stage: "regular" });

  if (!id || !summary) {
    setDocumentTitle("Coach Profile");
    root.innerHTML = emptyPage("Coach not found", "We could not find that coach. The link may be old.", { href: "./coaches.html", label: "See all coaches" });
    return;
  }

  const avatar = summary.photo
    ? `<img class="person-photo" src="${escapeHTML(summary.photo)}" alt="">`
    : `<span class="person-avatar">${escapeHTML(initials(summary.name))}</span>`;
  setDocumentTitle(summary.name);
  root.innerHTML = `
    <section class="section-panel coach-profile-page">
      <div class="section-head">
        ${avatar}
        <div>
          <span class="eyebrow">Coach Profile</span>
          <h1>${escapeHTML(summary.name)}</h1>
          <p>${escapeHTML(summary.division)} | ${escapeHTML(summary.winPct)} regular-season win rate</p>
        </div>
        <a class="button secondary" href="./coaches.html">Back to coaches</a>
      </div>
      <div class="profile-layout">
        <aside class="card profile-summary coach-profile-summary">
          <span class="pill green">Career totals</span>
          <h3>${escapeHTML(summary.name)}</h3>
          <p>Regular season: ${summary.wins} ${summary.wins === 1 ? "win" : "wins"}, ${summary.ties} ${summary.ties === 1 ? "draw" : "draws"}, ${summary.losses} ${summary.losses === 1 ? "loss" : "losses"}</p>
          <div class="stat-grid">
            <div class="stat-box"><span>Games</span><strong>${summary.gamesPlayed || 0}</strong></div>
            <div class="stat-box"><span>Wins</span><strong>${summary.wins || 0}</strong></div>
            <div class="stat-box"><span>Championships</span><strong>${summary.championships || 0}</strong></div>
            <div class="stat-box"><span>Finals</span><strong>${summary.finals || 0}</strong></div>
          </div>
          ${renderFormStrip(form)}
          ${renderCoachNextMatch(allData, current)}
          <div class="profile-note">
            <span>Past teams</span>
            <p>${escapeHTML((summary.pastTeams || []).join(", ") || "None listed")}</p>
          </div>
        </aside>
        <div class="coach-profile-main">
          <div class="card coach-rating-details">
            <div class="section-head compact-head">
              <div>
                <span class="eyebrow">Coach Career</span>
                <h2>Career Table</h2>
              </div>
            </div>
            ${renderCoachCareerTable(career)}
          </div>
          <div class="coach-detail-grid">
            <div class="card coach-detail-panel">
              <span class="eyebrow">Achievements</span>
              ${renderAchievements(summary)}
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

init();


