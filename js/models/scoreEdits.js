// Changes to a season's match file and playoff bracket, used by score-entry.html.
// These work on the files exactly as they are stored, and touch only the one
// game being edited.

const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 2027 still uses one folder for the whole season.
export function matchFilePath(season, division, name = "matches") {
  return Number(season) >= 2027 ? `data/${season}/${name}.json` : `data/${season}/${division.toLowerCase()}/${name}.json`;
}

export function fileText(data) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

// Only the filled-in parts of a file's list change; an untouched list keeps its
// original shape (some files store a single entry without a list).
function setList(match, key, next) {
  if (same(toList(match[key]), next)) return;
  if (next.length) match[key] = next;
  else delete match[key];
}

export function winnerFor(match, result) {
  if (result.homeScore > result.awayScore) return match.homeTeamId;
  if (result.awayScore > result.homeScore) return match.awayTeamId;
  if (!result.penalties) return "";
  return result.penalties.homeScore > result.penalties.awayScore ? match.homeTeamId : match.awayTeamId;
}

// result: { homeScore, awayScore, penalties, scorers, assists, notes }
export function applyResult(file, matchId, result) {
  const matches = toList(file.matches).map((match) => {
    if (match.id !== matchId) return match;
    const next = { ...match };
    const winner = winnerFor(match, result);
    const penaltiesChanged = !same(next.penalties || null, result.penalties || null);
    // Some older games have no winner written down. Leave them as they are unless
    // the result itself is being changed.
    if (next.homeScore !== result.homeScore || next.awayScore !== result.awayScore || penaltiesChanged) {
      next.homeScore = result.homeScore;
      next.awayScore = result.awayScore;
      next.status = "Complete";
      if (winner) next.winnerId = winner;
      else delete next.winnerId;
    }
    if (penaltiesChanged) {
      if (result.penalties) next.penalties = result.penalties;
      else delete next.penalties;
    }
    setList(next, "scorers", result.scorers);
    setList(next, "assists", result.assists);
    setList(next, "notes", result.notes);
    return next;
  });
  if (!matches.some((match) => match.id === matchId)) throw new Error("That game is not in the file any more. Reload the page and try again.");
  return { ...file, matches };
}

export function addGame(file, { season, division, week, date, time, homeTeamId, awayTeamId }) {
  const matches = toList(file.matches);
  const inWeek = matches.filter((match) => match.stage === "regular" && Number(match.week) === week && (match.division || division) === division);
  const prefix = `${season}-${division.toLowerCase()}-week-${week}-game-`;
  let number = inWeek.length + 1;
  while (matches.some((match) => match.id === `${prefix}${number}`)) number += 1;
  const game = { id: `${prefix}${number}`, week, stage: "regular", division, label: `Week ${week} Game ${number}`, date, ...(time ? { time } : {}), homeTeamId, awayTeamId, homeScore: null, awayScore: null, status: "Scheduled" };
  return { file: { ...file, matches: [...matches, game] }, game };
}

// Copies a playoff result into the bracket. Returns null when the bracket has no
// game between these two teams, so nothing is guessed.
export function applyBracketResult(playoffs, match, result) {
  let found = false;
  const updateRounds = (rounds) =>
    toList(rounds).map((round) => {
      const list = toList(round.matches).map((game) => {
        const straight = game.homeTeamId === match.homeTeamId && game.awayTeamId === match.awayTeamId;
        const swapped = game.homeTeamId === match.awayTeamId && game.awayTeamId === match.homeTeamId;
        if (found || !match.homeTeamId || (!straight && !swapped)) return game;
        found = true;
        const winner = winnerFor(match, result);
        const next = { ...game, homeScore: straight ? result.homeScore : result.awayScore, awayScore: straight ? result.awayScore : result.homeScore };
        if (winner) next.winnerId = winner;
        else delete next.winnerId;
        return next;
      });
      return { ...round, matches: Array.isArray(round.matches) ? list : list[0] ?? round.matches };
    });
  const next = { ...playoffs };
  if (playoffs.divisions) {
    const list = toList(playoffs.divisions).map((item) => ({ ...item, rounds: updateRounds(item.rounds) }));
    next.divisions = Array.isArray(playoffs.divisions) ? list : list[0];
  }
  if (playoffs.rounds) next.rounds = updateRounds(playoffs.rounds);
  return found ? next : null;
}
