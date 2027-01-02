import { calculateStandings, getMatchTeams } from "../core/leagueEngine.js?v=202701020337";
import { inspectMatchRecord } from "./matchRecordModel.js?v=202701020337";

function isScoredLeagueMatch(match) {
  return ["regular", "playoffs"].includes(match.stage) &&
    Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore);
}

function matchesForDivision(data, division) {
  return (data.matches || []).filter((match) => isScoredLeagueMatch(match) && (division === "All" || match.division === division));
}

function creditedScorerLeaders(data, division) {
  const totals = new Map();
  matchesForDivision(data, division).forEach((match) => {
    // Keep recorded credits from partial sheets, but never inflate a final score.
    const audit = inspectMatchRecord(match);
    if (audit.scorerTotal > audit.scoreboardTotal) return;
    const scorers = Array.isArray(match.scorers) ? match.scorers : match.scorers ? [match.scorers] : [];
    scorers.forEach((event) => {
      const key = event.playerId || String(event.name || "").trim().toLowerCase();
      const goals = Number(event.goals);
      if (!key || !Number.isFinite(goals) || goals <= 0) return;
      const row = totals.get(key) || { id: event.playerId || "", name: event.name || "Player name not recorded", goals: 0 };
      row.goals += goals;
      totals.set(key, row);
    });
  });
  return [...totals.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, 3);
}

function recordHighlights(data, division) {
  let highestTotal = null;
  let largestMargin = null;
  matchesForDivision(data, division).forEach((match) => {
    const { home, away } = getMatchTeams(data, match);
    const total = match.homeScore + match.awayScore;
    const margin = Math.abs(match.homeScore - match.awayScore);
    const descriptor = { match, homeName: home?.name || match.homeTeamName || "Team name not recorded", awayName: away?.name || match.awayTeamName || "Team name not recorded" };
    if (!highestTotal || total > highestTotal.total) highestTotal = { ...descriptor, total };
    if (!largestMargin || margin > largestMargin.margin) largestMargin = { ...descriptor, margin };
  });
  return { highestTotal, largestMargin };
}

export function buildSeasonComparison(data, { division = "All" } = {}) {
  const matches = matchesForDivision(data, division);
  const divisions = division === "All" ? ["Seniors", "Juniors"] : [division];
  const scoreOnlyData = { ...data, matches: (data.matches || []).filter(isScoredLeagueMatch) };
  const standings = divisions.map((name) => ({ division: name, rows: calculateStandings(scoreOnlyData, { division: name }) }));
  return {
    year: String(data.year),
    division,
    scoredMatches: matches.length,
    regularGoals: matches.filter((match) => match.stage === 'regular').reduce((sum, match) => sum + match.homeScore + match.awayScore, 0),
    goals: matches.reduce((sum, match) => sum + match.homeScore + match.awayScore, 0),
    standings,
    topScorers: creditedScorerLeaders(data, division),
    records: recordHighlights(data, division),
  };
}
