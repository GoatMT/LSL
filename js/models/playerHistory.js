import { isCompletedMatch, playerTeamForMatch, winnerTeamId } from "../core/leagueEngine.js?v=202701020241";
import { slugify } from "../core/utils.js?v=202701020241";
import { scheduleMatches } from "./tournamentData.js?v=202701020241";

// A player's own games and Inter-Madrasah rows, read from the match records.
// LSL and Inter-Madrasah numbers are never added together.

const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

function eventPlayerId(event, aliases = {}) {
  if (event?.playerId === undefined && typeof event === "object" && event?.id) return aliases[event.id] || event.id;
  const name = typeof event === "string" ? event : event?.name || "";
  const id = typeof event === "object" ? event.playerId || "" : "";
  return aliases[id] || id || aliases[slugify(name)] || slugify(name);
}

function eventStatCount(event, key) {
  if (typeof event === "string") return 1;
  const value = Number(event?.[key]);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function eventTotal(events, playerId, aliases, key) {
  return toList(events)
    .filter((event) => eventPlayerId(event, aliases) === playerId)
    .reduce((sum, event) => sum + eventStatCount(event, key), 0);
}

// Which side the player was on, the same way the league totals decide it: from
// their team record on the day of the game.
function playerSide(data, match, playerId) {
  const record = toList(data.players).find((player) => player.id === playerId);
  const teamId = record ? playerTeamForMatch(record, match) : "";
  return teamId && [match.homeTeamId, match.awayTeamId].includes(teamId) ? teamId : "";
}

// Newest first.
export function buildPlayerGames(allData, playerId, aliases = {}) {
  return allData
    .flatMap((data) =>
      toList(data.matches).flatMap((match) => {
        if (!isCompletedMatch(match) || !["regular", "playoffs"].includes(match.stage)) return [];
        if (toList(match.absences).includes(playerId)) return [];
        const teamId = playerSide(data, match, playerId);
        if (!teamId) return [];

        const isHome = teamId === match.homeTeamId;
        const opponentId = isHome ? match.awayTeamId : match.homeTeamId;
        const teamName = (id) => toList(data.teams).find((team) => team.id === id)?.name || "Team not recorded";
        const winner = winnerTeamId(match);
        const playoff = match.stage === "playoffs";
        return [{
          season: String(data.year),
          matchId: match.id || "",
          stage: playoff ? "playoffs" : "regular",
          round: playoff ? match.label || match.roundName || "Playoffs" : match.week ? `Week ${match.week}` : "Regular season",
          date: match.date || "",
          teamName: teamName(teamId),
          opponentId,
          opponentName: teamName(opponentId),
          goalsFor: isHome ? match.homeScore : match.awayScore,
          goalsAgainst: isHome ? match.awayScore : match.homeScore,
          result: !winner ? "D" : winner === teamId ? "W" : "L",
          goals: eventTotal(match.scorers || match.goalscorers, playerId, aliases, "goals"),
          assists: eventTotal(match.assists, playerId, aliases, "assists"),
        }];
      })
    )
    .map((game, order) => ({ ...game, order }))
    .sort((a, b) => b.season.localeCompare(a.season) || (b.stage === "playoffs") - (a.stage === "playoffs") || b.date.localeCompare(a.date) || b.order - a.order)
    .map(({ order, ...game }) => game);
}

// The player's record against each club, most-played first.
export function groupByOpponent(games) {
  const rows = new Map();
  games.forEach((game) => {
    const row = rows.get(game.opponentName) || { id: game.opponentId, name: game.opponentName, games: 0, W: 0, D: 0, L: 0, goals: 0, assists: 0 };
    row.games += 1;
    row[game.result] += 1;
    row.goals += game.goals;
    row.assists += game.assists;
    rows.set(game.opponentName, row);
  });
  return [...rows.values()].sort((a, b) => b.games - a.games || b.goals - a.goals || a.name.localeCompare(b.name));
}

// ---------- Inter-Madrasah tournament ----------

function tournamentTeamRecord(tournament, teamId) {
  return scheduleMatches(tournament).reduce(
    (record, match) => {
      if (match.homeTeamId !== teamId && match.awayTeamId !== teamId) return record;
      if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return record;

      const isHome = match.homeTeamId === teamId;
      const gf = isHome ? match.homeScore : match.awayScore;
      const ga = isHome ? match.awayScore : match.homeScore;
      const winner = winnerTeamId(match);

      record.gamesPlayed += 1;
      record.goalsFor += gf;
      record.goalsAgainst += ga;
      if (!winner) {
        record.ties += 1;
        record.points += 1;
      } else if (winner === teamId) {
        record.wins += 1;
        record.points += 3;
      } else {
        record.losses += 1;
      }
      return record;
    },
    { gamesPlayed: 0, wins: 0, ties: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0 }
  );
}

function tournamentPlayerPoints(tournament, playerId, aliases) {
  return scheduleMatches(tournament).reduce(
    (stats, match) => {
      toList(match.scorers || match.goalscorers).forEach((event) => {
        if (eventPlayerId(event, aliases) === playerId) stats.goals += eventStatCount(event, "goals");
      });
      toList(match.assists).forEach((event) => {
        if (eventPlayerId(event, aliases) === playerId) stats.assists += eventStatCount(event, "assists");
      });
      return stats;
    },
    { goals: 0, assists: 0 }
  );
}

export function buildInterMadrasahRows(allData, playerId, aliases = {}) {
  return allData
    .flatMap((data) =>
      toList(data.tournament?.divisions).flatMap((division) =>
        toList(division.teams)
          .filter((team) => toList(team.roster).some((entry) => eventPlayerId(entry, aliases) === playerId))
          .map((team) => ({
            year: String(data.year),
            division: division.name || "Inter-Madrasah",
            teamName: team.id === "lantern-of-knowledge-academy" ? "Lantern Team" : team.name || "Team not recorded",
            ...tournamentPlayerPoints(data.tournament, playerId, aliases),
            record: tournamentTeamRecord(data.tournament, team.id),
          }))
      )
    )
    .sort((a, b) => b.year.localeCompare(a.year) || a.teamName.localeCompare(b.teamName));
}
