import { renderBracketTree } from "./bracketTree.js?v=202701020314";
import { escapeHTML, teamProfileHref } from "../js/core/utils.js?v=202701020314";

function list(value) {
  return Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
}

function renderTeamLine(match, side, season) {
  const teamId = side === "home" ? match.homeTeamId : match.awayTeamId;
  const name = side === "home" ? match.homeTeamName : match.awayTeamName;
  const score = side === "home" ? match.homeScore : match.awayScore;
  const isWinner = match.winnerId && match.winnerId === teamId;
  const isOut = match.winnerId && !isWinner;
  return `
    <div class="bracket-team${isWinner ? " winner" : isOut ? " is-out" : ""}">
      <strong>${teamId ? `<a href="${escapeHTML(teamProfileHref(teamId, season))}">${escapeHTML(name || "TBA")}</a>` : escapeHTML(name || "TBA")}</strong>
      <span${Number.isFinite(score) ? "" : ' aria-label="Score not recorded"'}>${Number.isFinite(score) ? score : "N/R"}</span>
    </div>
  `;
}

function renderGame(match, round, season) {
  return `
    <article class="bracket-match">
      <span class="pill">${escapeHTML(match.label || round.name)}</span>
      ${renderTeamLine(match, "home", season)}
      ${renderTeamLine(match, "away", season)}
      ${match.note ? `<details class="bracket-details"><summary>Scorers &amp; match details</summary><p>${escapeHTML(match.note)}</p></details>` : ""}
    </article>`;
}

export function renderPlayoffBracket(playoffs = { rounds: [] }) {
  const rounds = list(playoffs.rounds);
  const season = playoffs.season || "";
  if (!rounds.length) {
    return `<div class="empty-state">Playoff bracket has not been published for this selection yet.</div>`;
  }
  return `
    ${renderBracketTree(rounds, (match, round) => renderGame(match, round, season))}
    ${playoffs.champion ? `<p class="source-note">Champion: <strong>${escapeHTML(playoffs.champion)}</strong></p>` : ""}
  `;
}

