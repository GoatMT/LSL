import { teamMap, winnerTeamId } from "../core/leagueEngine.js?v=202701011535";
import { escapeHTML, formatDate } from "../core/utils.js?v=202701011535";

function calendarWeek(referenceDate) {
  const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start, end };
}

/** Finds the most notable recorded match played during this calendar week in the LSL archive. */
export function findOnThisWeekHighlight(allData, referenceDate = new Date()) {
  const { start, end } = calendarWeek(referenceDate);
  const referenceYear = referenceDate.getFullYear();
  const candidates = allData
    .flatMap((data) => (data.matches || []).map((match) => ({ ...match, season: data.year, data })))
    .filter((match) => match.date && !match.activityTitle)
    .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
    .filter((match) => {
      const date = new Date(`${match.date}T00:00:00`);
      if (Number.isNaN(date.getTime())) return false;
      const sameWeekDate = new Date(referenceYear, date.getMonth(), date.getDate());
      return sameWeekDate.getMonth() === date.getMonth() && sameWeekDate >= start && sameWeekDate <= end && date < referenceDate;
    });

  if (!candidates.length) return null;
  const notability = (match) => {
    const margin = Math.abs(match.homeScore - match.awayScore);
    const stageBonus = match.stage === "playoffs" ? 5 : 0;
    const finalBonus = /final/i.test(match.label || "") ? 4 : 0;
    return stageBonus + finalBonus + margin;
  };
  return [...candidates].sort((a, b) => notability(b) - notability(a) || Number(b.season) - Number(a.season))[0];
}

export function renderOnThisWeekCallout(highlight) {
  if (!highlight) return "";
  const teams = teamMap(highlight.data || {});
  const home = teams.get(highlight.homeTeamId);
  const away = teams.get(highlight.awayTeamId);
  const homeName = home?.name || highlight.homeTeamName || "Home team";
  const awayName = away?.name || highlight.awayTeamName || "Away team";
  const winner = winnerTeamId(highlight);
  const winnerName = winner === highlight.homeTeamId ? homeName : winner === highlight.awayTeamId ? awayName : null;
  const topScorer = [...(highlight.scorers || [])].sort((a, b) => (Number(b.goals) || 0) - (Number(a.goals) || 0))[0];
  const gameHref = `./game.html?id=${encodeURIComponent(highlight.id || "")}&season=${encodeURIComponent(highlight.season || "")}`;
  const note = [
    winnerName ? `${winnerName} won.` : "",
    topScorer ? `${topScorer.name || "A player"} scored ${Number(topScorer.goals) > 1 ? `${topScorer.goals} goals` : "a goal"}.` : "",
  ].filter(Boolean).join(" ");

  return `
    <a class="on-this-week-card" href="${escapeHTML(gameHref)}">
      <span class="eyebrow">Archive match - ${escapeHTML(formatDate(highlight.date))}, ${escapeHTML(highlight.season)}</span>
      <h2>${escapeHTML(homeName)} ${escapeHTML(highlight.homeScore)}-${escapeHTML(highlight.awayScore)} ${escapeHTML(awayName)}</h2>
      <p>${escapeHTML([highlight.division || "LSL", highlight.label].filter(Boolean).join(" | "))}${note ? ` - ${note}` : ""}</p>
    </a>
  `;
}
