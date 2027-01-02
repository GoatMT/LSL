// Copied by scripts/copy-to-functions.mjs. Edit js/core/leagueEngine.js instead.
import { playoffRulesFor } from "./config.js";
import { byId, formatPercent, slugify, unique } from "./utils.js";
import { addResults, addTally, emptyTally, seasonTallies, tallyKey } from "../models/overallRating.js";

// Ratings have their own file. Pages can keep asking the league engine for them.
export { playerOVR, playersWithOVR, ratingDetails, teamOVR } from "../models/overallRating.js";

function entries(value) {
  return Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
}

function coachEntries(data) {
  return entries(data?.coaches);
}

export function teamMap(data) {
  return byId(data.teams || []);
}

export function playerMap(data) {
  return byId(data.players || []);
}

export function coachMap(data) {
  return byId(coachEntries(data));
}

export function getMatchTeams(data, match) {
  const teams = teamMap(data);
  return {
    home: teams.get(match.homeTeamId),
    away: teams.get(match.awayTeamId),
  };
}

export function scoreText(match) {
  if (Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) {
    return `${match.homeScore} - ${match.awayScore}`;
  }
  if (match.winnerId) return "Result posted";
  return "vs";
}

export function winnerTeamId(match) {
  if (match.winnerId) return match.winnerId;
  if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return "";
  if (match.homeScore > match.awayScore) return match.homeTeamId;
  if (match.awayScore > match.homeScore) return match.awayTeamId;
  return "";
}

export function isCompletedMatch(match) {
  return (Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) || Boolean(match.winnerId);
}

export function matchStartMinutes(time = "") {
  const start = String(time).split(/\s+(?:-|to|–)\s+/i)[0].trim();
  const parts = start.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!parts) return 0;
  let hours = Number(parts[1]) || 0;
  const minutes = Number(parts[2]) || 0;
  const period = (parts[3] || "").toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function matchSortValue(match) {
  const dateValue = match.date ? Date.parse(`${match.date}T00:00:00`) : 0;
  return (Number.isFinite(dateValue) ? dateValue : 0) + matchStartMinutes(match.time) * 60 * 1000;
}

export function filterMatches(matches = [], { division = "Seniors", stage = "regular", week = "all" } = {}) {
  return matches
    .filter((match) => (division === "All" ? true : match.division === division))
    .filter((match) => (stage === "all" ? true : match.stage === stage))
    .filter((match) => (week === "all" ? true : String(match.week) === String(week)))
    .sort((a, b) => matchSortValue(a) - matchSortValue(b) || String(a.label || "").localeCompare(String(b.label || "")));
}

function scheduledKickoffMinutes(match = {}) {
  const start = String(match.time || "").split(/\s+(?:-|to|\u2013)\s+/i)[0].trim();
  const parts = start.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!parts) return Number.POSITIVE_INFINITY;
  let hours = Number(parts[1]) % 12;
  if (/PM/i.test(parts[3])) hours += 12;
  return hours * 60 + Number(parts[2]);
}

export function matchGameNumberForWeek(matches = [], target = {}) {
  if (target.stage !== "regular" || target.week == null || String(target.week).trim() === "" || !Number.isFinite(Number(target.week))) return null;
  const sameWeek = matches
    .map((match, index) => ({ match, index }))
    .filter(({ match }) =>
      match.stage === "regular" &&
      !match.activityTitle &&
      match.division === target.division &&
      String(match.week) === String(target.week)
    )
    .sort((a, b) =>
      String(a.match.date || "").localeCompare(String(b.match.date || "")) ||
      scheduledKickoffMinutes(a.match) - scheduledKickoffMinutes(b.match) ||
      a.index - b.index
    );
  const index = sameWeek.findIndex(({ match }) => match === target || (target.id && match.id === target.id));
  return index < 0 ? null : index + 1;
}

export function regularSeasonGameLabel(matches = [], match = {}) {
  if (match.stage === "regular" && match.week != null && String(match.week).trim() !== "" && Number.isFinite(Number(match.week))) {
    const gameNumber = matchGameNumberForWeek(matches, match);
    if (gameNumber) return `Week ${match.week} - Game ${gameNumber}`;
  }
  return match.label || (match.week ? `Week ${match.week}` : "Match");
}

export function getWeeks(matches = [], division = "Seniors", stage = "regular") {
  const weeks = matches
    .filter((match) => match.division === division && match.stage === stage)
    .map((match) => match.week);
  return unique(weeks).sort((a, b) => Number(a) - Number(b));
}

export function calculateStandings(data, { division = "Seniors", upToWeek = "all" } = {}) {
  const teams = (data.teams || []).filter((team) => team.division === division);
  const teamOrder = new Map(teams.map((team, index) => [team.id, index]));
  const standings = new Map(
    teams.map((team) => [
      team.id,
      {
        teamId: team.id,
        team,
        gp: 0,
        w: 0,
        d: 0,
        l: 0,
        pts: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        pendingScores: 0,
      },
    ])
  );

  (data.matches || [])
    .filter((match) => match.division === division && match.stage === "regular")
    .filter((match) => upToWeek === "all" || Number(match.week) <= Number(upToWeek))
    .filter((match) => isCompletedMatch(match))
    .forEach((match) => {
      const home = standings.get(match.homeTeamId);
      const away = standings.get(match.awayTeamId);
      if (!home || !away) return;
      const hasScore = Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore);
      const winner = winnerTeamId(match);

      home.gp += 1;
      away.gp += 1;
      if (!hasScore) {
        home.pendingScores += 1;
        away.pendingScores += 1;
      }
      if (hasScore) {
        home.gf += match.homeScore;
        home.ga += match.awayScore;
        away.gf += match.awayScore;
        away.ga += match.homeScore;
      }

      if (winner) {
        if (winner === match.homeTeamId) {
          home.w += 1;
          home.pts += 3;
          away.l += 1;
        } else if (winner === match.awayTeamId) {
          away.w += 1;
          away.pts += 3;
          home.l += 1;
        }
      } else if (hasScore && match.homeScore > match.awayScore) {
        home.w += 1;
        home.pts += 3;
        away.l += 1;
      } else if (hasScore && match.awayScore > match.homeScore) {
        away.w += 1;
        away.pts += 3;
        home.l += 1;
      } else if (hasScore) {
        home.d += 1;
        away.d += 1;
        home.pts += 1;
        away.pts += 1;
      }
    });

  const sortedRows = [...standings.values()]
    .map((row) => ({ ...row, gd: row.gf - row.ga }))
    .sort((a, b) => {
      return (
        b.pts - a.pts ||
        b.w - a.w ||
        b.gd - a.gd ||
        (teamOrder.get(a.teamId) ?? 0) - (teamOrder.get(b.teamId) ?? 0) ||
        a.team.name.localeCompare(b.team.name)
      );
    });

  return sortedRows
    .map((row, index) => {
      const rank = index + 1;
      const tieIndexes = sortedRows
        .map((candidate, candidateIndex) => (sameStandingsRank(row, candidate) ? candidateIndex + 1 : null))
        .filter(Boolean);
      const rankLabel = tieIndexes.length > 1 ? `${tieIndexes[0]}/${tieIndexes.at(-1)}` : String(rank);
      const rule = playoffRulesFor(data.year, division);
      return {
        ...row,
        rank,
        rankLabel,
        notStarted: row.gp === 0,
        scorePending: row.pendingScores > 0,
        playoff: row.gp > 0 && row.pendingScores === 0 && rank <= (rule.cutoff || 0),
        bye: row.gp > 0 && row.pendingScores === 0 && rank <= (rule.byes || 0),
      };
    });
}

function sameStandingsRank(a, b) {
  return (
    a.gp > 0 &&
    b.gp > 0 &&
    a.pendingScores === 0 &&
    b.pendingScores === 0 &&
    a.pts === b.pts &&
    a.w === b.w &&
    a.gd === b.gd
  );
}

function completedRegularWeeks(data, division, upToWeek = "all") {
  return unique(
    (data.matches || [])
      .filter((match) => match.division === division && match.stage === "regular")
      .filter((match) => isCompletedMatch(match))
      .filter((match) => upToWeek === "all" || Number(match.week) <= Number(upToWeek))
      .map((match) => Number(match.week))
      .filter(Number.isFinite)
  ).sort((a, b) => a - b);
}

export function standingsWithMovement(data, { division = "Seniors", upToWeek = "all" } = {}) {
  const rows = calculateStandings(data, { division, upToWeek });
  const weeks = completedRegularWeeks(data, division, upToWeek);
  const currentWeek = upToWeek === "all" ? weeks.at(-1) : Number(upToWeek);
  const previousWeek = weeks.filter((week) => week < currentWeek).at(-1);
  if (!Number.isFinite(currentWeek) || !Number.isFinite(previousWeek)) {
    return rows.map((row) => ({ ...row, rankChange: null }));
  }

  const previousRanks = new Map(calculateStandings(data, { division, upToWeek: previousWeek }).map((row) => [row.teamId, row.rank]));
  return rows.map((row) => {
    const previousRank = previousRanks.get(row.teamId);
    return {
      ...row,
      previousRank: previousRank || null,
      rankChange: row.gp > 0 && previousRank ? previousRank - row.rank : null,
    };
  });
}

export function getTeamStats(data, teamId) {
  const team = (data.teams || []).find((item) => item.id === teamId);
  if (!team) return null;
  return calculateStandings(data, { division: team.division }).find((row) => row.teamId === teamId) || null;
}

export function calculateTeamRecord(data, teamId, { stage = "regular" } = {}) {
  const team = (data.teams || []).find((item) => item.id === teamId);
  if (!team) return null;
  const allowedStages = stage === "all" ? ["regular", "playoffs"] : [stage];
  const row = {
    teamId,
    team,
    gp: 0,
    w: 0,
    d: 0,
    l: 0,
    pts: 0,
    gf: 0,
    ga: 0,
    gd: 0,
  };

  (data.matches || [])
    .filter((match) => allowedStages.includes(match.stage))
    .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
    .filter((match) => isCompletedMatch(match))
    .forEach((match) => {
      const isHome = match.homeTeamId === teamId;
      const ownScore = isHome ? match.homeScore : match.awayScore;
      const opponentScore = isHome ? match.awayScore : match.homeScore;
      const winner = winnerTeamId(match);

      row.gp += 1;
      if (Number.isFinite(ownScore)) row.gf += ownScore;
      if (Number.isFinite(opponentScore)) row.ga += opponentScore;

      if (winner) {
        if (winner === teamId) {
          row.w += 1;
          row.pts += 3;
        } else {
          row.l += 1;
        }
        return;
      }

      if (!Number.isFinite(ownScore) || !Number.isFinite(opponentScore)) return;
      if (ownScore > opponentScore) {
        row.w += 1;
        row.pts += 3;
      } else if (opponentScore > ownScore) {
        row.l += 1;
      } else {
        row.d += 1;
        row.pts += 1;
      }
    });

  row.gd = row.gf - row.ga;
  return row;
}

function teamResultForMatch(match, teamId) {
  if (!isCompletedMatch(match) || (match.homeTeamId !== teamId && match.awayTeamId !== teamId)) return null;
  const winner = winnerTeamId(match);
  if (winner) return winner === teamId ? "W" : "L";
  if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return null;
  if (match.homeScore === match.awayScore) return "D";
  const isHome = match.homeTeamId === teamId;
  return (isHome && match.homeScore > match.awayScore) || (!isHome && match.awayScore > match.homeScore) ? "W" : "L";
}

function allowedFormStages(stage = "all") {
  if (stage === "all") return ["regular", "playoffs"];
  return [stage];
}

function seasonMatchSortValue(data, match) {
  return (Number(data.year) || 0) * 1000000000000 + matchSortValue(match) + (Number(match.week) || 0);
}

function teamFormEntries(data, teamId, { stage = "all" } = {}) {
  const stages = allowedFormStages(stage);
  return (data.matches || [])
    .filter((match) => stages.includes(match.stage))
    .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
    .map((match) => ({
      result: teamResultForMatch(match, teamId),
      match,
      season: data.year,
      sortValue: seasonMatchSortValue(data, match),
    }))
    .filter((entry) => entry.result);
}

export function calculateTeamForm(seasonsOrData, teamId, { stage = "all", limit = 5 } = {}) {
  const seasons = Array.isArray(seasonsOrData) ? seasonsOrData : [seasonsOrData];
  return seasons
    .flatMap((data) => teamFormEntries(data, teamId, { stage }))
    .sort((a, b) => b.sortValue - a.sortValue)
    .slice(0, limit)
    .map((entry) => entry.result)
    .reverse();
}

export function calculateCoachForm(seasons, coachId, { stage = "all", division = "All", limit = 5 } = {}) {
  return seasons
    .flatMap((data) =>
      coachEntries(data)
        .filter((coach) => coach.id === coachId)
        .filter((coach) => division === "All" || coach.division === division)
        .flatMap((coach) => teamFormEntries(data, coach.teamId, { stage }))
    )
    .sort((a, b) => b.sortValue - a.sortValue)
    .slice(0, limit)
    .map((entry) => entry.result)
    .reverse();
}

export function getNextTeamMatch(seasonsOrData, teamId) {
  const seasons = Array.isArray(seasonsOrData) ? seasonsOrData : [seasonsOrData];
  const today = new Date();
  return seasons
    .flatMap((data) =>
      (data.matches || [])
        .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
        .filter((match) => !isCompletedMatch(match))
        .filter((match) => !match.date || new Date(`${match.date}T23:59:59`) >= today)
        .map((match) => ({ ...match, season: data.year, data }))
    )
    .sort((a, b) => matchSortValue(a) - matchSortValue(b))
    .at(0) || null;
}

function playoffBracketMatches(data) {
  const playoffDivisions = entries(data.playoffs?.divisions);
  const rounds = playoffDivisions.length ? playoffDivisions.flatMap((division) => entries(division.rounds)) : entries(data.playoffs?.rounds);
  // The bracket file has no absences or scorers. Those are recorded on the same
  // game in the match file, so a player who was away is not given a game.
  const recorded = entries(data.matches).filter((match) => match.stage === "playoffs");
  return rounds.flatMap((round) => entries(round.matches)).map((match) => {
    const record = recorded.find((item) => item.homeTeamId && item.homeTeamId === match.homeTeamId && item.awayTeamId === match.awayTeamId);
    return record ? { ...match, absences: record.absences } : match;
  });
}

function teamAwardAchievements(data, teamId) {
  if (String(data.year) === "2026" && teamId === "leeward-lions") {
    const awards = data.awards?.awards || [];
    const teamAwards = awards.filter((award) => award.teamId === teamId);
    return [
      ...(teamAwards.some((award) => award.category === "2nd Place Team") ? [`${data.year} Playoff Final Finalist`] : []),
      ...(teamAwards.some((award) => award.category === "Best Regular Season Team") ? [`${data.year} Regular Season Champion`] : []),
    ];
  }

  const teamAwardCategories = new Set(["Champion Team", "2nd Place Team", "3rd Place Team"]);
  return (data.awards?.awards || [])
    .filter((award) => award.teamId === teamId && teamAwardCategories.has(award.category))
    .map((award) => `${data.year} ${award.category}: ${award.winner}`);
}

function playerAwardAchievements(data, playerId) {
  return (data.awards?.awards || [])
    .filter((award) => award.playerId === playerId && ["MVP", "Golden Boot"].includes(award.category))
    .map((award) => `${data.year} ${award.category}: ${award.winner}`);
}

export function playerTeamForMatch(player, match = {}) {
  if (player.previousTeamId && player.tradeEffectiveDate && match.date && String(match.date) < String(player.tradeEffectiveDate)) {
    return player.previousTeamId;
  }
  if (!player.previousTeamId && player.tradeEffectiveDate && match.date && String(match.date) < String(player.tradeEffectiveDate)) {
    return "";
  }
  return player.teamId;
}

function countRosterMatch(stats, players, teamId, winner, match) {
  const absentees = new Set(match.absences || []);
  players.forEach((player) => {
    if (absentees.has(player.id)) return;
    if (playerTeamForMatch(player, match) !== teamId) return;
    const row = stats.get(player.id);
    if (!row) return;
    row.gamesPlayed += 1;
    if (!winner) return;
    if (winner === teamId) row.wins += 1;
    else row.losses += 1;
  });
}

function countRosterTie(stats, players, teamId, match) {
  const absentees = new Set(match.absences || []);
  players.forEach((player) => {
    if (absentees.has(player.id)) return;
    if (playerTeamForMatch(player, match) !== teamId) return;
    const row = stats.get(player.id);
    if (!row) return;
    row.gamesPlayed += 1;
    row.ties += 1;
  });
}

function isGoalkeeperPosition(position = "") {
  return /goal|keeper|goalie|gk/i.test(String(position));
}

function goalkeeperMatchStats(data, players, allowedStages) {
  const matches = [];
  if (allowedStages.includes("regular")) {
    matches.push(
      ...(data.matches || [])
        .filter((match) => match.stage === "regular")
        .filter((match) => isCompletedMatch(match))
    );
  }
  if (allowedStages.includes("playoffs")) {
    const playoffMatches = playoffBracketMatches(data);
    const playoffGameSource = playoffMatches.length
      ? playoffMatches
      : (data.matches || []).filter((match) => match.stage === "playoffs" && isCompletedMatch(match));
    matches.push(...playoffGameSource.filter((match) => isCompletedMatch(match)));
  }

  const totals = new Map();
  players.forEach((player) => {
    if (isGoalkeeperPosition(player.position)) {
      totals.set(player.id, { games: 0, goalsAgainst: 0, cleanSheets: 0 });
    }
  });

  matches.forEach((match) => {
    const homeScore = Number(match.homeScore);
    const awayScore = Number(match.awayScore);
    if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) return;
    const absentees = new Set(match.absences || []);

    players.forEach((player) => {
      if (!totals.has(player.id) || absentees.has(player.id)) return;
      const teamId = playerTeamForMatch(player, match);
      let opponentScore = null;
      if (teamId === match.homeTeamId) opponentScore = awayScore;
      if (teamId === match.awayTeamId) opponentScore = homeScore;
      if (!Number.isFinite(opponentScore)) return;
      const row = totals.get(player.id);
      row.games += 1;
      row.goalsAgainst += opponentScore;
      if (opponentScore === 0) row.cleanSheets += 1;
    });
  });

  return totals;
}

// The same games that count toward a player's record. Scorers are only in the match file, which
// sometimes lists a playoff game with home and away the other way round from the bracket.
function gamesForRatings(data, allowedStages) {
  const recorded = entries(data.matches);
  const teams = teamMap(data);
  const sameTeams = (a, b) => a.homeTeamId && [a.homeTeamId, a.awayTeamId].sort().join() === [b.homeTeamId, b.awayTeamId].sort().join();
  const regular = recorded.filter((match) => match.stage === "regular");
  const inMatchFile = recorded.filter((match) => match.stage === "playoffs");
  const bracket = playoffBracketMatches(data).map((match) => ({ ...match, scorers: inMatchFile.find((item) => sameTeams(item, match))?.scorers }));
  return [...(allowedStages.includes("regular") ? regular : []), ...(allowedStages.includes("playoffs") ? (bracket.length ? bracket : inMatchFile) : [])]
    .filter((match) => isCompletedMatch(match))
    .map((match) => ({ ...match, division: match.division || teams.get(match.homeTeamId)?.division || "" }));
}

function championshipTeamIds(data) {
  const teamName = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const teams = teamMap(data);
  const divisions = entries(data.playoffs?.divisions);
  const playoffGroups = divisions.length ? divisions : [data.playoffs].filter(Boolean);
  const isFinal = (label) => /^(?:grand |(?:lsl )?championship )?finals?$/i.test(String(label || "").trim());
  return new Set(playoffGroups.flatMap((group) => {
    // A Finals round can also include a third-place match, in either order.
    const final = entries(group?.rounds)
      .filter((round) => isFinal(round.name))
      .flatMap((round) => entries(round.matches))
      .find((match) => isFinal(match.label));
    const winner = final && winnerTeamId(final);
    if (winner && teams.has(winner) && [final.homeTeamId, final.awayTeamId].includes(winner)) return [winner];
    const champion = teamName(group?.champion);
    if (!champion) return [];
    const team = [...teams.values()].find((item) => (!group.division || item.division === group.division) &&
      (teamName(item.name) === champion || teamName(item.shortName) === champion));
    return team ? [team.id] : [];
  }));
}

export function computePlayerStats(data, { stage = "all" } = {}) {
  const players = playerMap(data);
  const stats = new Map();
  const allowedStages = stage === "all" ? ["regular", "playoffs"] : [stage];
  const tallies = seasonTallies({
    players,
    matches: gamesForRatings(data, allowedStages),
    teamFor: playerTeamForMatch,
  });
  const champions = stage === "regular" ? new Set() : championshipTeamIds(data);

  players.forEach((player) => {
    stats.set(player.id, {
      ...player,
      goals: 0,
      assists: 0,
      shots: 0,
      points: 0,
      playerOfMatch: 0,
      mvpScore: 0,
      gamesPlayed: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        achievements: unique([
          ...(player.achievements || []),
          ...teamAwardAchievements(data, player.teamId),
          ...playerAwardAchievements(data, player.id),
        ]),
      });
  });

  if (allowedStages.includes("regular")) {
    (data.matches || [])
      .filter((match) => match.stage === "regular")
      .filter((match) => isCompletedMatch(match))
      .forEach((match) => {
        const winner = winnerTeamId(match);
        [match.homeTeamId, match.awayTeamId].forEach((teamId) => {
          if (!winner) {
            countRosterTie(stats, players, teamId, match);
            return;
          }
          countRosterMatch(stats, players, teamId, winner, match);
        });
      });
  }

  if (allowedStages.includes("playoffs")) {
    const playoffMatches = playoffBracketMatches(data);
    const playoffGameSource = playoffMatches.length
      ? playoffMatches
      : (data.matches || []).filter((match) => match.stage === "playoffs" && isCompletedMatch(match));
    playoffGameSource.forEach((match) => {
      const winner = winnerTeamId(match);
      [match.homeTeamId, match.awayTeamId].forEach((teamId) => {
        if (!winner && Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) {
          countRosterTie(stats, players, teamId, match);
          return;
        }
        countRosterMatch(stats, players, teamId, winner, match);
      });
    });
  }

  (data.matches || [])
    .filter((match) => allowedStages.includes(match.stage))
    .filter((match) => isCompletedMatch(match))
    .forEach((match) => {
      entries(match.scorers).forEach((scorer) => {
        if (!scorer.playerId) return;
        const row = stats.get(scorer.playerId);
        if (!row) return;
        row.goals += Number(scorer.goals) || 0;
      });

      entries(match.assists).forEach((assist) => {
        if (!assist.playerId) return;
        const row = stats.get(assist.playerId);
        if (!row) return;
        row.assists += Number(assist.assists) || 0;
      });

      entries(match.shots).forEach((shot) => {
        if (!shot.playerId) return;
        const row = stats.get(shot.playerId);
        if (!row) return;
        row.shots += Number(shot.shots) || 0;
      });

      if (match.playerOfMatchId && stats.has(match.playerOfMatchId)) {
        stats.get(match.playerOfMatchId).playerOfMatch += 1;
      }
    });

  const goalkeeperStats = goalkeeperMatchStats(data, players, allowedStages);
  return [...stats.values()]
    .map((row) => {
      const goalie = goalkeeperStats.get(row.id);
      const goalkeeperGames = goalie?.games || 0;
      return {
        ...row,
        ratingTally: (() => {
          const tally = addResults(tallies.get(row.id) || emptyTally(), row);
          if (row.gamesPlayed > 0) {
            tally.championshipsGames = 1;
            tally.championships = champions.has(row.teamId) ? 1 : 0;
          }
          return tally;
        })(),
        points: row.goals + row.assists,
        mvpScore: row.goals,
        goalsAgainst: goalie ? goalie.goalsAgainst : null,
        goalkeeperGames: goalie ? goalkeeperGames : null,
        cleanSheets: goalie ? goalie.cleanSheets : null,
        goalsAgainstPerGame: goalie && goalkeeperGames ? goalie.goalsAgainst / goalkeeperGames : null,
      };
    })
    .sort((a, b) => b.points - a.points || b.goals - a.goals || b.shots - a.shots || a.name.localeCompare(b.name));
}

export function computeCombinedPlayerStats(seasons, options = {}) {
  const map = new Map();
  const combinedStage = options.stage || "all";
  seasons.forEach((data) => {
    const seasonRows = computePlayerStats(data, options);
    const regularRows = combinedStage === "all"
      ? new Map(computePlayerStats(data, { stage: "regular" }).map((row) => [row.id, row]))
      : null;
    const playoffRows = combinedStage === "all"
      ? new Map(computePlayerStats(data, { stage: "playoffs" }).map((row) => [row.id, row]))
      : null;
    seasonRows.forEach((row) => {
      const regularRow = regularRows?.get(row.id);
      const playoffRow = playoffRows?.get(row.id);
      const existing = map.get(row.id) || {
        id: row.id,
        name: row.name,
        teamId: row.teamId,
        teamName: row.teamName,
        division: row.division,
        position: row.position,
        jersey: row.jersey,
        birthYear: row.birthYear,
        birthMonth: row.birthMonth,
        photo: row.photo,
        achievements: [],
        goals: 0,
        assists: 0,
        shots: 0,
        points: 0,
        gamesPlayed: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        playerOfMatch: 0,
        mvpScore: 0,
        regularGoals: 0,
        playoffGoals: 0,
        regularGamesPlayed: 0,
        playoffGamesPlayed: 0,
        goalsAgainst: 0,
        goalkeeperGames: 0,
        cleanSheets: 0,
        ratingTallies: {},
      };
      const ratingKey = tallyKey(row.division, row.position);
      existing.ratingTallies[ratingKey] = addTally(existing.ratingTallies[ratingKey] || emptyTally(), row.ratingTally);
      existing.goals += row.goals;
      existing.assists += row.assists;
      existing.shots += row.shots;
      existing.points += row.points;
      existing.gamesPlayed += row.gamesPlayed;
      existing.wins += row.wins;
      existing.ties += row.ties;
      existing.losses += row.losses;
      existing.playerOfMatch += row.playerOfMatch;
      existing.mvpScore += row.mvpScore;
      existing.regularGoals += Number(regularRow?.goals) || 0;
      existing.playoffGoals += Number(playoffRow?.goals) || 0;
      existing.regularGamesPlayed += Number(regularRow?.gamesPlayed) || 0;
      existing.playoffGamesPlayed += Number(playoffRow?.gamesPlayed) || 0;
      if (Number.isFinite(row.goalsAgainst)) existing.goalsAgainst += row.goalsAgainst;
      if (Number.isFinite(row.goalkeeperGames)) existing.goalkeeperGames += row.goalkeeperGames;
      if (Number.isFinite(row.cleanSheets)) existing.cleanSheets += row.cleanSheets;
      existing.achievements = unique([...(existing.achievements || []), ...(row.achievements || [])]);
      existing.name = row.name || existing.name;
      existing.teamId = row.teamId || existing.teamId;
      existing.teamName = row.teamName || existing.teamName;
      existing.division = row.division || existing.division;
      existing.position = row.position || existing.position;
      existing.jersey = row.jersey || existing.jersey;
      existing.birthYear = row.birthYear || existing.birthYear;
      existing.birthMonth = row.birthMonth || existing.birthMonth;
      existing.photo = row.photo || existing.photo;
      map.set(row.id, existing);
    });
  });
  return [...map.values()]
    .map((row) => {
      return {
        ...row,
        goalsAgainst: row.goalkeeperGames ? row.goalsAgainst : null,
        cleanSheets: row.goalkeeperGames ? row.cleanSheets : null,
        goalsAgainstPerGame: row.goalkeeperGames ? row.goalsAgainst / row.goalkeeperGames : null,
      };
    })
    .sort((a, b) => b.points - a.points || b.goals - a.goals || b.shots - a.shots || a.name.localeCompare(b.name));
}

export function buildPlayerCareer(seasons, playerId, options = {}) {
  return seasons
    .map((data) => {
      const stats = computePlayerStats(data, options).find((player) => player.id === playerId);
      if (!stats) return null;
      return {
        year: data.year,
        team: unique([stats.previousTeamName, stats.teamName]).join(" / ") || "Unassigned",
        jersey: stats.jersey || "Not listed",
        birthYear: stats.birthYear || "",
        birthMonth: stats.birthMonth || "",
        points: stats.points,
        gamesPlayed: stats.gamesPlayed,
        goals: stats.goals,
        shots: stats.shots,
        wins: stats.wins,
        ties: stats.ties,
        losses: stats.losses,
        assists: stats.assists,
        teamId: stats.teamId,
        goalkeeperGames: stats.goalkeeperGames || 0,
        goalsAgainst: stats.goalsAgainst,
        cleanSheets: stats.cleanSheets,
        division: stats.division,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Number(b.year) - Number(a.year));
}

export function getCurrentPlayer(seasons, playerId) {
  return [...seasons]
    .reverse()
    .flatMap((data) => computePlayerStats(data))
    .find((player) => player.id === playerId);
}

export function buildCoachCareer(seasons, coachId) {
  return seasons
    .flatMap((data) => {
      return coachEntries(data)
        .filter((coach) => coach.id === coachId)
        .map((coach) => {
          const teamStats = getTeamStats(data, coach.teamId) || {};
          return {
            year: data.year,
            coach,
            team: coach.teamName,
            points: teamStats.pts || 0,
            gamesPlayed: teamStats.gp || 0,
            wins: teamStats.w || 0,
            ties: teamStats.d || 0,
            losses: teamStats.l || 0,
            championships: coach.championships || 0,
            finals: coach.finals || 0,
          };
        });
    })
    .sort((a, b) => Number(b.year) - Number(a.year));
}

// Filter before grouping so a division-specific record never includes the other division.
export function computeCoachSummary(seasons, { stage = "regular", division = "All", combineDivisions = false } = {}) {
  const map = new Map();
  seasons.forEach((data) => {
    coachEntries(data).forEach((coach) => {
      if (division !== "All" && coach.division !== division) return;
      const teamStats = calculateTeamRecord(data, coach.teamId, { stage }) || {};
      const id = coach.id || slugify(coach.name);
      const key = combineDivisions ? id : `${id}::${coach.division || ""}`;
      const existing = map.get(key) || {
        ...coach,
        id,
        years: [],
        points: 0,
        pastTeams: [],
        divisions: [coach.division].filter(Boolean),
        seasons: 0,
        gamesPlayed: 0,
        wins: 0,
        ties: 0,
        losses: 0,
        championships: 0,
        finals: 0,
      };
      existing.name = coach.name;
      existing.teamId = coach.teamId;
      existing.teamName = coach.teamName;
      existing.photo = coach.photo || existing.photo;
      existing.divisions = unique([...existing.divisions, coach.division].filter(Boolean));
      existing.division = existing.divisions.join(" / ");
      existing.notes = coach.notes || existing.notes || "";
      existing.years = unique([...existing.years, data.year]).sort();
      existing.seasons = existing.years.length;
      existing.points += teamStats.pts || 0;
      existing.gamesPlayed += teamStats.gp || 0;
      existing.wins += teamStats.w || 0;
      existing.ties += teamStats.d || 0;
      existing.losses += teamStats.l || 0;
      existing.championships += coach.championships || 0;
      existing.finals += coach.finals || 0;
      existing.pastTeams = unique([...existing.pastTeams, coach.teamName]);
      map.set(key, existing);
    });
  });

  return [...map.values()].map((coach) => ({
    ...coach,
    winPct: formatPercent(coach.gamesPlayed ? (coach.wins / coach.gamesPlayed) * 100 : 0),
  }));
}

export function getCurrentCoach(seasons, coachId) {
  return [...seasons]
    .reverse()
    .flatMap((data) => coachEntries(data))
    .find((coach) => coach.id === coachId);
}

export function getAwards(seasons, { season = "All", division = "All" } = {}) {
  return seasons
    .filter((data) => season === "All" || data.year === String(season))
    .flatMap((data) => {
      const teams = teamMap(data);
      const players = playerMap(data);
      return (data.awards?.awards || []).map((award) => {
        let teamId = award.teamId || "";
        let teamName = award.teamName || "";
        if (!teamName && award.playerId) {
          const player = players.get(award.playerId);
          if (player) {
            teamId = teamId || player.teamId || "";
            teamName = teams.get(player.teamId)?.name || player.teamName || "";
          }
        }
        if (!teamName && teamId) {
          teamName = teams.get(teamId)?.name || "";
        }
        return { ...award, season: data.year, teamId, teamName };
      });
    })
    .filter((award) => division === "All" || award.division === division);
}


