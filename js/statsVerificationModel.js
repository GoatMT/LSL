function entries(value) {
  return Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
}

function sourceWasRecorded(match, field) {
  if (typeof match?.dataAvailability?.[field] === "boolean") return match.dataAvailability[field];
  const key = field === "scorers" ? (Object.prototype.hasOwnProperty.call(match || {}, "scorers") ? "scorers" : "goalscorers") : field;
  return Object.prototype.hasOwnProperty.call(match || {}, key) && match[key] != null;
}

export function inspectMatchRecord(match = {}) {
  const scoreRecorded = match.homeScore != null && match.awayScore != null && match.homeScore !== "" && match.awayScore !== "" &&
    Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore));
  const sourceScoreRecorded = typeof match.dataAvailability?.score === "boolean" ? match.dataAvailability.score : scoreRecorded;
  const scorersRecorded = sourceWasRecorded(match, "scorers");
  const assistsRecorded = sourceWasRecorded(match, "assists");
  const shotsRecorded = sourceWasRecorded(match, "shots");
  const scorerRows = entries(match.scorers ?? match.goalscorers);
  const scorerValues = scorerRows.map((row) => Number(row.goals));
  const scorerTotal = scorersRecorded && scorerValues.every(Number.isFinite)
    ? scorerValues.reduce((sum, value) => sum + value, 0)
    : null;
  const scoreboardTotal = sourceScoreRecorded ? Number(match.homeScore) + Number(match.awayScore) : null;
  const scorerTotalsMatch = scorerTotal !== null && scoreboardTotal !== null && scorerTotal === scoreboardTotal;
  const matchSheetLinked = Boolean(match.dataAvailability?.matchSheet || match.matchSheet || match.matchSheetUrl || match.sheetImage || match.sheetUrl);

  let scoringStatus = "No final score recorded";
  if (sourceScoreRecorded && !scorersRecorded) scoringStatus = "Score recorded; scorers not recorded";
  else if (sourceScoreRecorded && scorersRecorded && scorerTotal === null) scoringStatus = "Scorer details need review";
  else if (sourceScoreRecorded && scorersRecorded && !scorerTotalsMatch) scoringStatus = "Scorer total does not match score";
  else if (sourceScoreRecorded && scorerTotalsMatch) scoringStatus = "Score and scorer total match";

  return {
    scoreRecorded: sourceScoreRecorded,
    scorersRecorded,
    assistsRecorded,
    shotsRecorded,
    matchSheetLinked,
    scorerTotal,
    scoreboardTotal,
    scorerTotalsMatch,
    scoringStatus,
  };
}
