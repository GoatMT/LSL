import { SITE } from "../core/config.js?v=202701011652";
import { loadAllSeasons } from "../core/dataLoader.js?v=202701011652";
import { calculateTeamRecord, computeCoachSummary, computeCombinedPlayerStats, computePlayerStats } from "../core/leagueEngine.js?v=202701011652";
import { setupLayout } from "../core/layout.js?v=202701011652";
import { escapeHTML, setDocumentTitle, statusMessage, teamProfileHref } from "../core/utils.js?v=202701011652";
import { buildTeamCodeMap, formatTeamLabel, teamCodeFor } from "../core/teamNames.js?v=202701011652";
import { joinWords, pickField, plainText, plural, readView, saveView, searchField, sharePlaces, tabRow, teamCrest } from "../features/statBook.js?v=202701011652";

setupLayout("records.html");
setDocumentTitle("Records");

const root = document.getElementById("page-root");
const TOP = 10;
const MATCHES_SHOWN = 5;
const MIN_GAMES_FOR_RATE = 5;

const TABS = [
  { value: "player", label: "Players" },
  { value: "team", label: "Teams" },
  { value: "coach", label: "Coaches" },
  { value: "cup", label: "LSL Cup" },
];
const DIVISIONS = [
  { value: "Seniors", label: "Seniors" },
  { value: "Juniors", label: "Juniors" },
  { value: "All", label: "Both divisions" },
];
const STAGES = [
  { value: "all", label: "Show both" },
  { value: "regular", label: "Regular season" },
  { value: "playoffs", label: "Playoffs" },
];
const STAGE_NAMES = { regular: "Regular season", playoffs: "Playoffs", whole: "" };

const NORMAL = { category: "player", division: "Seniors", stage: "all", season: "All", type: "All", search: "" };
let state = { ...NORMAL };
let seasonsData = [];
let teamCodeMap = new Map();
let teamById = new Map();
// The full ranking behind every record on screen, so a list is only drawn when someone opens it.
let rankings = new Map();
let openRecords = new Set();

function recordList(value) {
  return Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
}

// ---------- Working out the records ----------

function matchesStageValue(match, stage) {
  return stage === "all" || match.stage === stage;
}

function matchesDivision(item) {
  return state.division === "All" || item.division === state.division;
}

// Combines a player's stats only across the seasons where they actually played in the
// currently selected division, so e.g. a player's Juniors-era goals never get folded into
// their Seniors career total just because they moved up divisions in a later season.
function combinedPlayerStatsForDivision(allData, options = {}) {
  const scopedSeasons = allData.map((season) => ({
    ...season,
    players: (season.players || []).filter((player) => state.division === "All" || player.division === state.division),
  }));
  return computeCombinedPlayerStats(scopedSeasons, options);
}

function playerSeasonRows(allData, stage) {
  return allData.flatMap((season) =>
    computePlayerStats(season, { stage })
      .filter(matchesDivision)
      .map((player) => ({
        ...player,
        season: season.year,
      }))
  );
}

function resolveScorerTeamId(season, match, scorer) {
  if (scorer.teamId) return scorer.teamId;
  const player = (season.players || []).find((item) => item.id === scorer.playerId);
  return player?.teamId || match.homeTeamId;
}

function teamNameFor(season, teamId) {
  return (season.teams || []).find((team) => team.id === teamId)?.name || "Team TBA";
}

function scorerGoalsForMatch(season, match) {
  const goalsByPlayer = new Map();
  recordList(match.scorers).forEach((scorer) => {
    if (!scorer.playerId) return;
    const player = goalsByPlayer.get(scorer.playerId) || {
      id: scorer.playerId,
      name: scorer.name || "Unknown Player",
      teamId: resolveScorerTeamId(season, match, scorer),
      goals: 0,
    };
    player.goals += Number(scorer.goals) || 0;
    goalsByPlayer.set(scorer.playerId, player);
  });
  return [...goalsByPlayer.values()].map((player) => ({
    ...player,
    season: season.year,
    teamName: teamNameFor(season, player.teamId),
    opponent: teamNameFor(season, player.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId),
    label: match.label || `Week ${match.week}`,
  }));
}

function biggestSingleGameGoals(allData, stage) {
  return allData
    .flatMap((season) =>
      (season.matches || [])
        .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
        .filter((match) => matchesStageValue(match, stage))
        .filter(matchesDivision)
        .flatMap((match) => scorerGoalsForMatch(season, match).filter((player) => player.goals > 0))
    )
    .sort((a, b) => b.goals - a.goals || a.season.localeCompare(b.season) || a.name.localeCompare(b.name));
}

function multiGoalGameCounts(allData, stage) {
  const rows = new Map();
  allData.forEach((season) => {
    (season.matches || []).filter((match) => matchesStageValue(match, stage)).filter(matchesDivision).forEach((match) => {
      scorerGoalsForMatch(season, match).forEach((player) => {
        if (player.goals < 2) return;
        const key = `${season.year}:${player.id}`;
        const existing = rows.get(key) || {
          id: player.id,
          name: player.name,
          season: season.year,
          teamId: player.teamId,
          teamName: player.teamName,
          count: 0,
        };
        existing.count += 1;
        rows.set(key, existing);
      });
    });
  });
  return [...rows.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function mostCareerGamesPlayed(allData, stage) {
  return combinedPlayerStatsForDivision(allData, { stage })
    .filter((player) => player.gamesPlayed > 0)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name));
}

function bestGoalsPerGameRate(allData, stage) {
  return combinedPlayerStatsForDivision(allData, { stage })
    .filter((player) => player.gamesPlayed >= MIN_GAMES_FOR_RATE)
    .map((player) => ({ ...player, rate: player.goals / player.gamesPlayed }))
    .sort((a, b) => b.rate - a.rate || b.goals - a.goals || a.name.localeCompare(b.name));
}

function mostHatTricksInSeason(allData, stage) {
  const rows = new Map();
  allData.forEach((season) => {
    (season.matches || [])
      .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
      .filter((match) => matchesStageValue(match, stage) && matchesDivision(match))
      .forEach((match) => {
        scorerGoalsForMatch(season, match).forEach((player) => {
          if (player.goals < 3) return;
          const key = `${season.year}:${player.id}`;
          const current = rows.get(key) || {
            ...player,
            teamName: teamNameFor(season, player.teamId),
            season: season.year,
            division: match.division,
            count: 0,
          };
          current.count += 1;
          rows.set(key, current);
        });
      });
  });
  return [...rows.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function biggestWins(allData, stage) {
  return allData
    .flatMap((season) =>
      (season.matches || [])
        .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
        .filter((match) => matchesStageValue(match, stage))
        .filter((match) => state.division === "All" || match.division === state.division)
        .map((match) => {
          const home = (season.teams || []).find((team) => team.id === match.homeTeamId);
          const away = (season.teams || []).find((team) => team.id === match.awayTeamId);
          const homeWon = match.homeScore >= match.awayScore;
          return {
            season: season.year,
            division: match.division,
            margin: Math.abs(match.homeScore - match.awayScore),
            score: `${match.homeScore}-${match.awayScore}`,
            winner: homeWon ? home : away,
            loser: homeWon ? away : home,
          };
        })
    )
    .filter((row) => row.margin > 0)
    .sort((a, b) => b.margin - a.margin || a.season.localeCompare(b.season));
}

function bestTeams(allData, stage) {
  return teamSeasonRows(allData, stage)
    .sort((a, b) => b.pts - a.pts || b.w - a.w || b.gd - a.gd || a.teamName.localeCompare(b.teamName));
}

function bestPlayoffRuns(allData) {
  return teamSeasonRows(allData, "playoffs")
    .sort((a, b) => b.w - a.w || b.gd - a.gd || b.gf - a.gf || a.teamName.localeCompare(b.teamName));
}

function teamSeasonRows(allData, stage) {
  const divisions = state.division === "All" ? SITE.divisions : [state.division];
  return allData.flatMap((season) =>
    divisions.flatMap((division) =>
      (season.teams || [])
        .filter((team) => team.division === division)
        .map((team) => {
          const record = calculateTeamRecord(season, team.id, { stage }) || {};
          return {
            ...record,
            season: season.year,
            division,
            teamId: team.id,
            teamName: team.name,
          };
        })
        .filter((row) => row.gp > 0)
    )
  );
}

function bestGoalsFor(allData, stage) {
  return teamSeasonRows(allData, stage)
    .sort((a, b) => b.gf - a.gf || a.teamName.localeCompare(b.teamName));
}

function leastGoalsAgainst(allData, stage) {
  return teamSeasonRows(allData, stage)
    .sort((a, b) => a.ga - b.ga || a.teamName.localeCompare(b.teamName));
}

function bestGoalDifferential(allData, stage) {
  return teamSeasonRows(allData, stage)
    .sort((a, b) => b.gd - a.gd || a.teamName.localeCompare(b.teamName));
}

function bestTeamPointsPerGame(allData, stage) {
  return teamSeasonRows(allData, stage)
    .filter((row) => row.gp >= MIN_GAMES_FOR_RATE)
    .map((row) => ({ ...row, ppg: row.pts / row.gp }))
    .sort((a, b) => b.ppg - a.ppg || b.pts - a.pts || a.teamName.localeCompare(b.teamName));
}

function mostTeamWins(allData, stage) {
  return teamSeasonRows(allData, stage)
    .filter((row) => row.w > 0)
    .sort((a, b) => b.w - a.w || b.gd - a.gd || a.teamName.localeCompare(b.teamName));
}

function mostTeamDraws(allData, stage) {
  return teamSeasonRows(allData, stage)
    .filter((row) => row.d > 0)
    .sort((a, b) => b.d - a.d || b.gp - a.gp || a.teamName.localeCompare(b.teamName));
}

function mostTeamGoalsInOneMatch(allData, stage) {
  const rows = [];
  allData.forEach((season) => {
    const teams = new Map((season.teams || []).map((team) => [team.id, team]));
    (season.matches || [])
      .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
      .filter((match) => matchesStageValue(match, stage) && matchesDivision(match))
      .forEach((match) => {
        const home = teams.get(match.homeTeamId);
        const away = teams.get(match.awayTeamId);
        if (home) rows.push({ teamId: home.id, teamName: home.name, opponent: away?.name || "Team TBA", season: season.year, division: match.division, goals: match.homeScore, score: `${match.homeScore}-${match.awayScore}` });
        if (away) rows.push({ teamId: away.id, teamName: away.name, opponent: home?.name || "Team TBA", season: season.year, division: match.division, goals: match.awayScore, score: `${match.awayScore}-${match.homeScore}` });
      });
  });
  return rows.sort((a, b) => b.goals - a.goals || a.season.localeCompare(b.season) || a.teamName.localeCompare(b.teamName));
}

function mostCleanSheetsInSeason(allData, stage) {
  const rows = new Map();
  allData.forEach((season) => {
    const teamsById = new Map((season.teams || []).map((team) => [team.id, team]));
    (season.matches || [])
      .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
      .filter((match) => matchesStageValue(match, stage))
      .filter(matchesDivision)
      .forEach((match) => {
        const addCleanSheet = (teamId) => {
          const team = teamsById.get(teamId);
          if (!team) return;
          const key = `${season.year}:${teamId}`;
          const existing = rows.get(key) || { teamId, teamName: team.name, season: season.year, count: 0 };
          existing.count += 1;
          rows.set(key, existing);
        };
        if (match.awayScore === 0) addCleanSheet(match.homeTeamId);
        if (match.homeScore === 0) addCleanSheet(match.awayTeamId);
      });
  });
  return [...rows.values()].sort((a, b) => b.count - a.count || a.teamName.localeCompare(b.teamName));
}

function worstSingleGameDefense(allData, stage) {
  const rows = [];
  allData.forEach((season) => {
    const teamsById = new Map((season.teams || []).map((team) => [team.id, team]));
    (season.matches || [])
      .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
      .filter((match) => matchesStageValue(match, stage))
      .filter(matchesDivision)
      .forEach((match) => {
        const home = teamsById.get(match.homeTeamId);
        const away = teamsById.get(match.awayTeamId);
        if (home) {
          rows.push({ teamId: match.homeTeamId, teamName: home.name, opponent: away?.name || "Team TBA", season: season.year, conceded: match.awayScore, label: match.label || `Week ${match.week}` });
        }
        if (away) {
          rows.push({ teamId: match.awayTeamId, teamName: away.name, opponent: home?.name || "Team TBA", season: season.year, conceded: match.homeScore, label: match.label || `Week ${match.week}` });
        }
      });
  });
  return rows
    .filter((row) => row.conceded > 0)
    .sort((a, b) => b.conceded - a.conceded || a.teamName.localeCompare(b.teamName));
}

function bestCoachWinPct(allData, stage) {
  return computeCoachSummary(allData, { stage })
    .filter(matchesDivision)
    .filter((coach) => coach.gamesPlayed >= MIN_GAMES_FOR_RATE)
    .map((coach) => ({ ...coach, pct: coach.gamesPlayed ? coach.wins / coach.gamesPlayed : 0 }))
    .sort((a, b) => b.pct - a.pct || b.wins - a.wins || a.name.localeCompare(b.name));
}

function mostCoachGames(allData, stage) {
  return computeCoachSummary(allData, { stage })
    .filter(matchesDivision)
    .filter((coach) => coach.gamesPlayed > 0)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed || b.wins - a.wins || a.name.localeCompare(b.name));
}

function mostCoachingSeasons(allData, stage) {
  return computeCoachSummary(allData, { stage })
    .filter(matchesDivision)
    .filter((coach) => coach.seasons > 0)
    .sort((a, b) => b.seasons - a.seasons || b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name));
}

function mostFinalsAppearances(allData, stage) {
  return computeCoachSummary(allData, { stage })
    .filter(matchesDivision)
    .filter((coach) => coach.finals > 0)
    .sort((a, b) => b.finals - a.finals || b.championships - a.championships || a.name.localeCompare(b.name));
}

function mostPostseasonGoals(allData) {
  const rows = [];
  allData.forEach((season) => {
    (season.teams || [])
      .filter(matchesDivision)
      .forEach((team) => {
        const record = calculateTeamRecord(season, team.id, { stage: "playoffs" });
        if (record && record.gp > 0 && record.gf > 0) {
          rows.push({ teamId: team.id, teamName: team.name, season: season.year, goals: record.gf, gp: record.gp });
        }
      });
  });
  return rows.sort((a, b) => b.goals - a.goals || a.teamName.localeCompare(b.teamName));
}

function coachChampionships(allData, stage) {
  return computeCoachSummary(allData, { stage })
    .filter(matchesDivision)
    .filter((coach) => coach.championships > 0)
    .sort((a, b) => b.championships - a.championships || b.wins - a.wins || a.name.localeCompare(b.name));
}

function cupChampions(allData) {
  const rows = [];
  allData.forEach((season) => {
    const playoffs = season.playoffs;
    if (!playoffs) return;
    const divisionEntries = Array.isArray(playoffs.divisions) ? playoffs.divisions : [playoffs];
    divisionEntries.forEach((entry) => {
      if (!entry.champion) return;
      if (state.division !== "All" && entry.division !== state.division) return;
      const finalRound = recordList(entry.rounds).find((round) => /^finals?$/i.test((round.name || "").trim())) || {};
      const finalMatch = recordList(finalRound.matches).find((match) => !/3rd/i.test(match.label || "")) || {};
      const runnerUpId = finalMatch.winnerId === finalMatch.homeTeamId ? finalMatch.awayTeamId : finalMatch.homeTeamId;
      const runnerUpName = finalMatch.winnerId === finalMatch.homeTeamId ? finalMatch.awayTeamName : finalMatch.homeTeamName;
      // Match the champion team by id from the bracket first (reliable), and
      // only fall back to a name-string match if the bracket didn't record a
      // winnerId. Some seasons' playoffs.json spells the champion's name
      // slightly differently from teams.json (e.g. "Umer Memon F.C." vs
      // "Umer Memon FC"), which would otherwise silently return an empty
      // roster and drop that whole championship out of the repeat-winner count.
      const championTeam =
        (season.teams || []).find((team) => team.id === finalMatch.winnerId) ||
        (season.teams || []).find((team) => team.name === entry.champion);
      rows.push({
        season: season.year,
        division: entry.division || season.division || "Seniors",
        champion: entry.champion,
        championId: championTeam?.id || finalMatch.winnerId || "",
        runnerUpId: runnerUpId || "",
        runnerUp: runnerUpName || "",
        roster: championTeam?.roster || [],
      });
    });
  });
  return rows.sort((a, b) => a.season.localeCompare(b.season) || a.division.localeCompare(b.division));
}

function cupRepeatWinners(champions) {
  const byPlayer = new Map();
  champions.forEach((row) => {
    (row.roster || []).forEach((player) => {
      if (!byPlayer.has(player.id)) byPlayer.set(player.id, []);
      byPlayer.get(player.id).push({ name: player.name, season: row.season, division: row.division, team: row.champion });
    });
  });
  const multi = [];
  const backToBack = [];
  byPlayer.forEach((wins, playerId) => {
    if (wins.length < 2) return;
    multi.push({ id: playerId, name: wins[0].name, count: wins.length, seasons: wins.map((w) => w.season).join(", ") });
    const sortedYears = wins.map((w) => Number(w.season)).sort((a, b) => a - b);
    for (let i = 1; i < sortedYears.length; i++) {
      if (sortedYears[i] === sortedYears[i - 1] + 1) {
        backToBack.push({ id: playerId, name: wins[0].name, seasons: `${sortedYears[i - 1]}-${sortedYears[i]}` });
        break;
      }
    }
  });
  return {
    multi: multi.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    backToBack: backToBack.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

function cupTeamTitleLeaders(champions) {
  const rows = new Map();
  champions.forEach((row) => {
    const key = `${row.championId || row.champion}::${row.division}`;
    const current = rows.get(key) || {
      teamId: row.championId,
      teamName: row.champion,
      division: row.division,
      titles: 0,
      seasons: [],
      latestSeason: row.season,
    };
    current.titles += 1;
    current.seasons.push(row.season);
    current.latestSeason = row.season;
    rows.set(key, current);
  });
  return [...rows.values()]
    .map((row) => ({ ...row, seasons: row.seasons.join(", ") }))
    .sort((a, b) => b.titles - a.titles || a.teamName.localeCompare(b.teamName));
}

function cupTeamFinalists(champions) {
  const rows = new Map();
  champions.forEach((row) => {
    [
      { id: row.championId, name: row.champion },
      { id: row.runnerUpId, name: row.runnerUp },
    ].filter((team) => team.name).forEach((team) => {
      const key = `${team.id || team.name}::${row.division}`;
      const current = rows.get(key) || {
        teamId: team.id,
        teamName: team.name,
        division: row.division,
        finals: 0,
        seasons: [],
        latestSeason: row.season,
      };
      current.finals += 1;
      current.seasons.push(row.season);
      current.latestSeason = row.season;
      rows.set(key, current);
    });
  });
  return [...rows.values()]
    .map((row) => ({ ...row, seasons: row.seasons.join(", ") }))
    .sort((a, b) => b.finals - a.finals || a.teamName.localeCompare(b.teamName));
}

function matchDateValue(match) {
  const value = Date.parse(`${match.date || ""} 12:00:00`);
  return Number.isFinite(value) ? value : 0;
}

function seasonTeamResults(season, stage) {
  const teamsById = new Map((season.teams || []).map((team) => [team.id, team]));
  const matches = (season.matches || [])
    .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
    .filter((match) => matchesStageValue(match, stage))
    .filter((match) => state.division === "All" || match.division === state.division)
    .slice()
    .sort((a, b) => matchDateValue(a) - matchDateValue(b));

  const results = new Map();
  matches.forEach((match) => {
    const home = match.homeTeamId;
    const away = match.awayTeamId;
    const homeGoals = match.homeScore;
    const awayGoals = match.awayScore;
    const homeResult = homeGoals === awayGoals ? "D" : homeGoals > awayGoals ? "W" : "L";
    const awayResult = homeGoals === awayGoals ? "D" : awayGoals > homeGoals ? "W" : "L";
    if (!results.has(home)) results.set(home, []);
    if (!results.has(away)) results.set(away, []);
    results.get(home).push({ result: homeResult, goalsFor: homeGoals, date: match.date });
    results.get(away).push({ result: awayResult, goalsFor: awayGoals, date: match.date });
  });

  return { teamsById, results };
}

function longestResultStreaks(allData, stage) {
  const winStreaks = [];
  const lossStreaks = [];
  allData.forEach((season) => {
    const { teamsById, results } = seasonTeamResults(season, stage);
    results.forEach((games, teamId) => {
      const team = teamsById.get(teamId);
      if (!team) return;
      let winRun = 0;
      let bestWin = 0;
      let lossRun = 0;
      let bestLoss = 0;
      games.forEach((game) => {
        winRun = game.result === "W" ? winRun + 1 : 0;
        bestWin = Math.max(bestWin, winRun);
        lossRun = game.result === "L" ? lossRun + 1 : 0;
        bestLoss = Math.max(bestLoss, lossRun);
      });
      if (bestWin > 0) winStreaks.push({ teamId, teamName: team.name, season: season.year, length: bestWin });
      if (bestLoss > 0) lossStreaks.push({ teamId, teamName: team.name, season: season.year, length: bestLoss });
    });
  });
  return {
    win: winStreaks.sort((a, b) => b.length - a.length || a.teamName.localeCompare(b.teamName)),
    loss: lossStreaks.sort((a, b) => b.length - a.length || a.teamName.localeCompare(b.teamName)),
  };
}

function biggestScoringStreaks(allData, stage) {
  const hot = [];
  const cold = [];
  allData.forEach((season) => {
    const { teamsById, results } = seasonTeamResults(season, stage);
    results.forEach((games, teamId) => {
      const team = teamsById.get(teamId);
      if (!team) return;
      let hotRun = 0;
      let bestHot = 0;
      let coldRun = 0;
      let bestCold = 0;
      games.forEach((game) => {
        hotRun = game.goalsFor >= 2 ? hotRun + 1 : 0;
        bestHot = Math.max(bestHot, hotRun);
        coldRun = game.goalsFor <= 1 ? coldRun + 1 : 0;
        bestCold = Math.max(bestCold, coldRun);
      });
      if (bestHot > 0) hot.push({ teamId, teamName: team.name, season: season.year, length: bestHot });
      if (bestCold > 0) cold.push({ teamId, teamName: team.name, season: season.year, length: bestCold });
    });
  });
  return {
    hot: hot.sort((a, b) => b.length - a.length || a.teamName.localeCompare(b.teamName)),
    cold: cold.sort((a, b) => b.length - a.length || a.teamName.localeCompare(b.teamName)),
  };
}

function bestPlayoffWinRate(allData) {
  return teamSeasonRows(allData, "playoffs")
    .filter((row) => row.gp > 0)
    .map((row) => ({ ...row, winRate: row.w / row.gp }))
    .sort((a, b) => b.winRate - a.winRate || b.w - a.w || b.gd - a.gd || a.teamName.localeCompare(b.teamName));
}

// ---------- Names and facts ----------

const personLink = (row, kind) => `<a href="./${kind}.html?id=${escapeHTML(encodeURIComponent(row.id))}">${escapeHTML(row.name)}</a>`;

function teamDisplay(row = {}) {
  return formatTeamLabel(teamCodeMap, row.teamId, row.teamName || "Team TBA");
}

function teamLink(row, season) {
  const label = escapeHTML(formatTeamLabel(teamCodeMap, row.teamId, row.teamName || "Team TBA"));
  return row.teamId ? `<a href="${escapeHTML(teamProfileHref(row.teamId, season))}">${label}</a>` : label;
}

// One name per team code, so "Umer Memon F.C." and "Umer Memon FC" do not both show.
function teamsDisplay(names) {
  const byCode = new Map(names.filter(Boolean).map((name) => [teamCodeFor(teamCodeMap, null, name), name]));
  return [...byCode.values()].map((name) => formatTeamLabel(teamCodeMap, null, name)).join(", ") || "Team not recorded";
}

function playerTeams(playerId) {
  return teamsDisplay(seasonsInView().flatMap((season) => recordList(season.players).filter((player) => player.id === playerId && matchesDivision(player)).flatMap((player) => [player.previousTeamName, teamNameOf(season, player)])));
}
const teamNameOf = (season, player) => player.teamName || recordList(season.teams).find((team) => team.id === player.teamId)?.name;

const count = (number, one, many) => `${number} ${plural(number, one, many)}`;
const percent = (share) => `${(share * 100).toFixed(1).replace(".0", "")}%`;
const winsTiesLosses = (wins, ties, losses) => `${count(wins, "win")}, ${count(ties, "tie")}, ${count(losses, "loss", "losses")}`;
const winnerFirst = (score) => score.split("-").map(Number).sort((a, b) => b - a);

// A career can cover both divisions, so it does not name one.
const career = { division: "" };

// What a list row needs: the number to rank by, how to show it, who holds it, and the facts beside it.
const player = (row, value, facts, extra = {}) => ({ value, who: personLink(row, "player"), teamId: row.teamId, facts, ...extra });
const coach = (row, value, facts, extra = {}) => ({ value, who: personLink(row, "coach"), teamId: row.teamId, facts: [teamsDisplay(row.pastTeams || [row.teamName]), ...facts], division: row.division, ...extra });
const team = (row, value, facts = [], extra = {}) => ({ value, who: teamLink(row, row.season || row.latestSeason), teamId: row.teamId, facts: [escapeHTML(row.season || row.seasons), ...facts], division: row.division, ...extra });

const versus = (row) => `against ${escapeHTML(formatTeamLabel(teamCodeMap, null, row.opponent))}`;
const inARow = (word, words) => [`${word} in a row`, `${words} in a row`];

// ---------- The record book ----------

// group: the heading it sits under. career: only makes sense across several seasons.
// whole: one answer for the season, not one for each part of it.
// rows(data, stage) gives the full ranking, best first.
const RECORDS = {
  player: [
    { id: "season-goals", group: "Scoring", title: "Most goals in one season", note: "One player in one regular season or one playoff run.", unit: ["goal", "goals"],
      rows: (data, stage) => playerSeasonRows(data, stage).filter((row) => row.goals > 0).sort((a, b) => b.goals - a.goals || b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name)).map((row) => player(row, row.goals, [row.season, teamLink(row, row.season)])) },
    { id: "career-goals", group: "Scoring", career: true, title: "Most goals in a career", note: "Every season added together.", unit: ["goal", "goals"],
      rows: (data, stage) => combinedPlayerStatsForDivision(data, { stage }).filter((row) => row.goals > 0).sort((a, b) => b.goals - a.goals || b.gamesPlayed - a.gamesPlayed || a.name.localeCompare(b.name)).map((row) => player(row, row.goals, [playerTeams(row.id), count(row.gamesPlayed, "game")], career)) },
    { id: "game-goals", group: "Scoring", title: "Most goals in one game", note: "One player in a single game.", unit: ["goal", "goals"],
      rows: (data, stage) => biggestSingleGameGoals(data, stage).map((row) => player(row, row.goals, [row.season, teamDisplay(row), versus(row)])) },
    { id: "hat-tricks", group: "Scoring", title: "Most hat-tricks in one season", note: "A hat-trick is three or more goals in one game.", unit: ["hat-trick", "hat-tricks"],
      rows: (data, stage) => mostHatTricksInSeason(data, stage).map((row) => player(row, row.count, [row.season, teamLink(row, row.season)])) },
    { id: "multi-goals", group: "Scoring", title: "Most games with two or more goals", note: "Counted in one season.", unit: ["game", "games"],
      rows: (data, stage) => multiGoalGameCounts(data, stage).map((row) => player(row, row.count, [row.season, teamDisplay(row)])) },
    { id: "goals-per-game", group: "Scoring", title: "Best goals per game", note: `Goals divided by games. Needs at least ${MIN_GAMES_FOR_RATE} games.`, unit: ["goals a game", "goals a game"],
      rows: (data, stage) => bestGoalsPerGameRate(data, stage).map((row) => player(row, row.rate, [playerTeams(row.id), `${count(row.goals, "goal")} in ${count(row.gamesPlayed, "game")}`], { show: row.rate.toFixed(2), ...career })) },
    { id: "games", group: "Games played", title: "Most games played", note: "Every season added together.", unit: ["game", "games"],
      rows: (data, stage) => mostCareerGamesPlayed(data, stage).map((row) => player(row, row.gamesPlayed, [playerTeams(row.id)], career)) },
  ],
  team: [
    { id: "best-season", group: "Winning", title: "Best season", tiebreak: true,
      note: { regular: "Most regular season points. Ties go to wins, then goal difference.", playoffs: "Most playoff wins. Ties go to goal difference, then goals scored.", both: "Most points in the regular season, or most wins in the playoffs. Goal difference helps split ties." },
      unit: { regular: ["point", "points"], playoffs: ["win", "wins"] },
      rows: (data, stage) => (stage === "playoffs" ? bestPlayoffRuns(data) : bestTeams(data, stage)).map((row) => team(row, stage === "playoffs" ? row.w : row.pts, [winsTiesLosses(row.w, row.d, row.l)])) },
    { id: "average", group: "Winning", title: "Best results per game",
      note: { regular: `Points divided by games. Needs at least ${MIN_GAMES_FOR_RATE} games.`, playoffs: "Share of playoff games won.", both: `Points per game in the regular season (at least ${MIN_GAMES_FOR_RATE} games), or share of playoff games won.` },
      unit: { regular: ["points a game", "points a game"], playoffs: ["of games won", "of games won"] },
      rows: (data, stage) => (stage === "playoffs"
        ? bestPlayoffWinRate(data).map((row) => team(row, row.winRate, [`${count(row.w, "win")} in ${count(row.gp, "game")}`], { show: percent(row.winRate) }))
        : bestTeamPointsPerGame(data, stage).map((row) => team(row, row.ppg, [`${count(row.pts, "point")} in ${count(row.gp, "game")}`], { show: row.ppg.toFixed(2) }))) },
    { id: "wins", group: "Winning", only: "regular", title: "Most wins", note: "In one regular season.", unit: ["win", "wins"],
      rows: (data, stage) => mostTeamWins(data, stage).map((row) => team(row, row.w, [winsTiesLosses(row.w, row.d, row.l)])) },
    { id: "win-streak", group: "Winning", title: "Longest winning run", note: "Wins in a row in one season.", unit: inARow("win", "wins"),
      rows: (data, stage) => longestResultStreaks(data, stage).win.map((row) => team(row, row.length)) },
    { id: "biggest-win", group: "Winning", title: "Biggest win", note: "The largest gap between the two scores.", unit: null,
      rows: (data, stage) => biggestWins(data, stage).map((row) => gameResult(row, row.winner, row.loser, true)) },
    { id: "draws", group: "Winning", only: "regular", title: "Most ties", note: "Games that ended level in one regular season.", unit: ["tie", "ties"],
      rows: (data, stage) => mostTeamDraws(data, stage).map((row) => team(row, row.d, [winsTiesLosses(row.w, row.d, row.l)])) },
    { id: "goals-for", group: "Scoring", title: "Most goals in one season", note: "One team in one regular season or one playoff run.", unit: ["goal", "goals"],
      rows: (data, stage) => bestGoalsFor(data, stage).map((row) => team(row, row.gf, [count(row.gp, "game")])) },
    { id: "team-game-goals", group: "Scoring", title: "Most goals in one game", note: "One team in a single game.", unit: ["goal", "goals"],
      rows: (data, stage) => mostTeamGoalsInOneMatch(data, stage).map((row) => team(row, row.goals, [`${escapeHTML(row.score)} ${versus(row)}`])) },
    { id: "goal-difference", group: "Scoring", title: "Best goal difference", note: "Goals scored minus goals let in.", unit: ["goal difference", "goal difference"],
      rows: (data, stage) => bestGoalDifferential(data, stage).map((row) => team(row, row.gd, [`${row.gf} scored, ${row.ga} let in`], { show: row.gd > 0 ? `+${row.gd}` : String(row.gd) })) },
    { id: "scoring-streak", group: "Scoring", title: "Longest scoring run", note: "Games in a row with two or more goals.", unit: inARow("game", "games"),
      rows: (data, stage) => biggestScoringStreaks(data, stage).hot.map((row) => team(row, row.length)) },
    { id: "goals-against", group: "Defending", title: "Fewest goals let in", note: "One team in one regular season or one playoff run. Teams knocked out early play fewer games.", unit: ["goal let in", "goals let in"],
      rows: (data, stage) => leastGoalsAgainst(data, stage).map((row) => team(row, row.ga, [count(row.gp, "game")])) },
    { id: "clean-sheets", group: "Defending", title: "Most clean sheets", note: "Games where the other team scored nothing.", unit: ["clean sheet", "clean sheets"],
      rows: (data, stage) => mostCleanSheetsInSeason(data, stage).map((row) => team(row, row.count)) },
    { id: "biggest-loss", group: "Tough days", title: "Heaviest loss", note: "The same games as the biggest wins, from the other side.", unit: null,
      rows: (data, stage) => biggestWins(data, stage).map((row) => gameResult(row, row.loser, row.winner, false)) },
    { id: "conceded", group: "Tough days", title: "Most goals let in during one game", note: "One team in a single game.", unit: ["goal let in", "goals let in"],
      rows: (data, stage) => worstSingleGameDefense(data, stage).map((row) => team(row, row.conceded, [versus(row)])) },
    { id: "loss-streak", group: "Tough days", title: "Longest losing run", note: "Losses in a row in one season.", unit: inARow("loss", "losses"),
      rows: (data, stage) => longestResultStreaks(data, stage).loss.map((row) => team(row, row.length)) },
    { id: "cold-streak", group: "Tough days", title: "Longest quiet run", note: "Games in a row with one goal or none.", unit: inARow("game", "games"),
      rows: (data, stage) => biggestScoringStreaks(data, stage).cold.map((row) => team(row, row.length)) },
  ],
  coach: [
    { id: "coach-wins", group: "Winning", title: "Most wins", note: "Every season added together.", unit: ["win", "wins"],
      rows: (data, stage) => mostCoachWins(data, stage).map((row) => coach(row, row.wins, [count(row.championships, "title")])) },
    { id: "coach-rate", group: "Winning", title: "Best win rate", note: `Wins divided by games. Needs at least ${MIN_GAMES_FOR_RATE} games.`, unit: ["of games won", "of games won"],
      rows: (data, stage) => bestCoachWinPct(data, stage).map((row) => coach(row, row.pct, [winsTiesLosses(row.wins, row.ties, row.losses)], { show: percent(row.pct) })) },
    { id: "coach-games", group: "Games coached", title: "Most games coached", note: "Every season added together.", unit: ["game", "games"],
      rows: (data, stage) => mostCoachGames(data, stage).map((row) => coach(row, row.gamesPlayed, [winsTiesLosses(row.wins, row.ties, row.losses)])) },
    { id: "coach-seasons", group: "Games coached", whole: ["regular", "playoffs"], career: true, title: "Most seasons coached", note: "Seasons with this coach on record.", unit: ["season", "seasons"],
      rows: (data, stage) => mostCoachingSeasons(data, stage).map((row) => coach(row, row.seasons, [])) },
    { id: "coach-titles", group: "LSL Cup", whole: ["playoffs"], title: "Most LSL Cup titles", note: "Cups won as the coach.", unit: ["title", "titles"],
      rows: (data, stage) => coachChampionships(data, stage).map((row) => coach(row, row.championships, [count(row.wins, "playoff win")])) },
    { id: "coach-finals", group: "LSL Cup", whole: ["playoffs"], title: "Most LSL Cup Finals", note: "Finals reached, won or lost.", unit: ["final", "finals"],
      rows: (data, stage) => mostFinalsAppearances(data, stage).map((row) => coach(row, row.finals, [count(row.championships, "title")])) },
  ],
  cup: [
    { id: "cup-goals", group: "Teams", whole: ["playoffs"], title: "Most goals in one playoff run", note: "One team in one season's playoffs.", unit: ["goal", "goals"],
      rows: (data) => mostPostseasonGoals(data).map((row) => team(row, row.goals, [count(row.gp, "game")])) },
    { id: "cup-finals", group: "Teams", whole: ["playoffs"], career: true, title: "Most finals", note: "LSL Cup Finals played, won or lost.", unit: ["final", "finals"],
      rows: (data) => cupTeamFinalists(cupChampions(data)).map((row) => team(row, row.finals)) },
    { id: "cup-titles", group: "Teams", whole: ["playoffs"], career: true, title: "Most titles by a team", note: "LSL Cups won.", unit: ["title", "titles"],
      rows: (data) => cupTeamTitleLeaders(cupChampions(data)).map((row) => team(row, row.titles)) },
    { id: "cup-players", group: "Players", whole: ["playoffs"], career: true, title: "Most titles by a player", note: "Players on two or more winning rosters.", unit: ["title", "titles"],
      rows: (data) => cupRepeatWinners(cupChampions(data)).multi.map((row) => player(row, row.count, [row.seasons])) },
    { id: "cup-back-to-back", group: "Players", whole: ["playoffs"], career: true, title: "Back-to-back champions", note: "Players on the winning roster two seasons in a row.", unit: ["titles in a row", "titles in a row"],
      rows: (data) => cupRepeatWinners(cupChampions(data)).backToBack.map((row) => player(row, 2, [row.seasons])) },
  ],
};

function gameResult(row, side, other, won) {
  const [high, low] = winnerFirst(row.score);
  const entry = { teamId: side?.id, teamName: side?.name, season: row.season, division: row.division };
  return team(entry, row.margin, [`against ${escapeHTML(formatTeamLabel(teamCodeMap, other?.id, other?.name || "Team TBA"))}`], { show: won ? `${high}-${low}` : `${low}-${high}`, unit: `${row.margin}-goal ${won ? "win" : "loss"}` });
}

function mostCoachWins(data, stage) {
  return computeCoachSummary(data, { stage })
    .filter(matchesDivision)
    .filter((row) => row.wins > 0)
    .sort((a, b) => b.wins - a.wins || b.championships - a.championships || a.name.localeCompare(b.name));
}

const seasonsInView = () => (state.season === "All" ? seasonsData : seasonsData.filter((season) => season.year === state.season));
const stagesInView = () => (state.stage === "all" ? ["regular", "playoffs"] : [state.stage]);

// The parts of a record to show: one for each stage, or a single one when the stage makes no difference.
function partsOf(record) {
  const stages = stagesInView();
  if (record.career && state.season !== "All") return [];
  if (!record.whole) return stages.includes(record.only || stages[0]) ? stages : [];
  if (state.category === "cup") return ["whole"];
  return record.whole.some((stage) => stages.includes(stage)) ? ["whole"] : [];
}

function rankingFor(record, part) {
  if (record.only && part !== record.only) return null;
  const stage = part === "whole" ? (record.whole.includes(state.stage) ? state.stage : record.whole.at(-1)) : part;
  const unit = Array.isArray(record.unit) || !record.unit ? record.unit : record.unit[stage];
  const division = (row) => {
    const name = row.division ?? teamById.get(row.teamId)?.division;
    return state.division === "All" && name ? [escapeHTML(name)] : [];
  };
  const rows = record.rows(seasonsInView(), stage).map((row) => ({
    unit: unit?.[row.value === 1 ? 0 : 1] || "",
    show: String(row.value),
    ...row,
    facts: [...row.facts.filter(Boolean), ...division(row)],
  }));
  // A tiebreaker means the order is the ranking. Otherwise equal numbers share a place.
  return record.tiebreak ? rows.map((row, index) => ({ ...row, place: index + 1 })) : sharePlaces(rows, (row) => row.value);
}

// ---------- Drawing ----------

const withoutTags = (html) => html.replace(/<[^>]*>/g, " ");
const factLine = (facts) => `<span class="record-facts">${facts.join(", ")}</span>`;
const crest = (row) => teamCrest(teamById.get(row.teamId), teamById.get(row.teamId)?.name || withoutTags(row.who));

function renderRow(row) {
  return `<li><span class="record-place">${row.place}</span><p><strong>${row.who}</strong>${factLine(row.facts)}</p><b>${escapeHTML(row.show)}</b></li>`;
}

function renderLeader(rows, record) {
  const [first] = rows;
  const level = rows.filter((row) => row.value === first.value);
  const leaders = record.tiebreak ? [first] : level;
  const noun = state.category === "player" || record.group === "Players" ? "players" : state.category === "coach" ? "coaches" : "teams";
  const behind = record.tiebreak && level.length > 1 ? `<p class="record-tie">${joinWords(level.slice(1, 4).map((row) => row.who))}${level.length > 4 ? ` and ${level.length - 4} more` : ""} also had ${escapeHTML(first.show)}, but ${level.length > 2 ? "lose" : "loses"} the tiebreaker.</p>` : "";
  const shared = leaders.length > 1 ? `<p class="record-tie">${leaders.length === 2 ? "Shared by two" : `Shared by ${leaders.length} ${noun}`}</p>` : "";
  return `
    <p class="record-mark"><strong>${escapeHTML(first.show)}</strong><span>${escapeHTML(first.unit)}</span></p>
    <div class="record-holders">
      ${shared}
      ${leaders.slice(0, 3).map((row) => `<div class="record-holder">${crest(row)}<p><strong>${row.who}</strong>${factLine(row.facts)}</p></div>`).join("")}
      ${leaders.length > 3 ? `<p class="record-tie">and ${leaders.length - 3} more</p>` : ""}
      ${behind}
    </div>`;
}

function renderList(key, all = false) {
  const rows = rankings.get(key) || [];
  return `
    <ol class="record-list">${(all ? rows : rows.slice(0, TOP)).map(renderRow).join("")}</ol>
    ${!all && rows.length > TOP ? `<button type="button" class="button record-all" data-all="${escapeHTML(key)}">Show all ${rows.length}</button>` : ""}`;
}

function renderPart(record, part, rows, query) {
  const key = `${record.id}:${part}`;
  const label = part === "whole" ? "" : `<h4>${STAGE_NAMES[part]}</h4>`;
  let body;
  if (!rows) body = `<p class="record-none">Counted in the regular season only.</p>`;
  else if (!rows.length) body = `<p class="record-none">None on record yet.</p>`;
  else if (query) {
    const found = rows.filter((row) => matchesSearch(row, query));
    body = found.length
      ? `<ol class="record-list">${found.slice(0, MATCHES_SHOWN).map(renderRow).join("")}</ol>${found.length > MATCHES_SHOWN ? `<p class="record-tie">and ${found.length - MATCHES_SHOWN} more</p>` : ""}`
      : `<p class="record-none">Not on this list.</p>`;
  } else body = `${renderLeader(rows, record)}${openRecords.has(record.id) ? renderList(key) : ""}`;
  return `<div class="record-part${part === "whole" ? " is-whole" : ""}">${label}${body}</div>`;
}

const matchesSearch = (row, query) => plainText(withoutTags(`${row.who} ${row.facts.join(" ")}`)).includes(query);

function renderRecord(record) {
  const parts = partsOf(record).map((part) => [part, rankingFor(record, part)]);
  if (!parts.length || parts.every(([, rows]) => !rows)) return "";
  parts.forEach(([part, rows]) => rankings.set(`${record.id}:${part}`, rows || []));

  // Searching for a name shows where that name sits on each list. Searching for a record shows the record.
  const query = plainText(state.search);
  const byTitle = !query || plainText(`${record.title} ${record.group}`).includes(query);
  if (!byTitle && !parts.some(([, rows]) => rows?.some((row) => matchesSearch(row, query)))) return "";

  const note = typeof record.note === "string" ? record.note : record.note[state.stage === "all" ? "both" : state.stage];
  const open = openRecords.has(record.id);
  const longest = Math.max(...parts.map(([, rows]) => rows?.length || 0));
  return `
    <article class="record-row" data-record="${record.id}" style="--parts:${parts.length}">
      <div class="record-name">
        <h3>${escapeHTML(record.title)}</h3>
        <p>${escapeHTML(note)}</p>
      </div>
      ${parts.map(([part, rows]) => renderPart(record, part, rows, byTitle ? "" : query)).join("")}
      ${byTitle && longest > 1 ? `<button type="button" class="button record-open" data-open="${record.id}" aria-expanded="${open}">${open ? "Hide the list" : longest > TOP ? `See the top ${TOP}` : `See all ${longest}`}</button>` : ""}
    </article>`;
}

// Every LSL Cup winner, newest first.
function renderChampions() {
  const query = plainText(state.search);
  const columns = [
    { label: "Season", render: (row) => `<b>${escapeHTML(row.season)}</b>` },
    { label: "Champion", render: (row) => `${teamCrest(teamById.get(row.championId), row.champion)}<p><strong>${row.championId ? teamLink({ teamId: row.championId, teamName: row.champion }, row.season) : escapeHTML(formatTeamLabel(teamCodeMap, null, row.champion))}</strong><span>${escapeHTML(row.division)}. Beat ${escapeHTML(formatTeamLabel(teamCodeMap, null, row.runnerUp || "TBA"))} in the final.</span></p>` },
  ];
  const rows = cupChampions(seasonsInView()).reverse().filter((row) => !query || plainText(`${row.season} ${row.champion} ${row.runnerUp} champions`).includes(query));
  if (!rows.length) return "";
  return `
    <section class="record-group" aria-labelledby="group-champions">
      <h2 id="group-champions">Champions</h2>
      <ol class="cup-roll">${rows.map((row) => `<li>${columns.map((column) => column.render(row)).join("")}</li>`).join("")}</ol>
    </section>`;
}

const groupsIn = (category) => [...new Set(RECORDS[category].map((record) => record.group))];

function renderFilters() {
  const years = seasonsData.filter(hasResults).map((season) => season.year);
  const groups = groupsIn(state.category);
  return `
    ${pickField({ name: "division", label: "Division", value: state.division, normal: NORMAL.division, options: DIVISIONS })}
    ${state.category === "cup" ? "" : pickField({ name: "stage", label: "Games", value: state.stage, normal: NORMAL.stage, options: STAGES })}
    ${pickField({ name: "season", label: "Season", value: state.season, normal: "All", options: [{ value: "All", label: "All seasons" }, ...years.map((year) => ({ value: year, label: `${year} only` }))] })}
    ${pickField({ name: "type", label: "Kind of record", value: state.type, normal: "All", options: [{ value: "All", label: "Every kind" }, ...groups.map((group) => ({ value: group, label: group }))] })}`;
}

const hasResults = (season) => (season.matches || []).some((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore));
const isFiltered = () => Object.keys(NORMAL).some((key) => key !== "category" && state[key] !== NORMAL[key]);

function update() {
  if (state.type !== "All" && !groupsIn(state.category).includes(state.type)) state.type = "All";
  rankings = new Map();
  const query = state.search.trim();
  const groups = groupsIn(state.category)
    .filter((group) => state.type === "All" || state.type === group)
    .map((group) => ({ group, records: RECORDS[state.category].filter((record) => record.group === group).map(renderRecord).filter(Boolean) }))
    .filter((item) => item.records.length);
  const total = groups.reduce((sum, item) => sum + item.records.length, 0);
  const champions = state.category === "cup" && state.type === "All" ? renderChampions() : "";
  const sheet = groups.map(({ group, records }, index) => `
    <section class="record-group" aria-labelledby="group-${index}">
      <h2 id="group-${index}">${escapeHTML(group)}</h2>
      ${records.join("")}
    </section>`).join("");

  root.querySelectorAll("[data-tab]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.tab === state.category)));
  root.querySelector("[data-fields]").innerHTML = renderFilters();
  root.querySelector("[data-clear]").hidden = !isFiltered();
  root.querySelector("[data-status]").textContent = query ? `${count(total, "record")} for "${query}"` : "";
  root.querySelector("[data-results]").innerHTML = total || champions
    ? `${champions}${sheet}`
    : `<div class="book-empty"><h2>No records here</h2><p>${query ? `Nothing in this tab matches "${escapeHTML(query)}". Try another tab or a shorter name.` : "Nothing is on record for those choices yet."}</p><button type="button" class="button primary" data-clear>Clear filters</button></div>`;
  saveView(state, NORMAL);
}

function updateAndFocus(selector) {
  update();
  root.querySelector(selector)?.focus({ preventScroll: true });
}

function renderShell() {
  root.innerHTML = `
    <header class="book-title">
      <h1>Records</h1>
      <div>
        <p>The best anyone has done in the LSL. The big number is the record. Open a list to see who is chasing it.</p>
        <p class="book-links"><a href="./record-watch.html">Records close to falling</a><a href="./all-time.html">All-Time Stats</a><a href="./lsl-timeline.html">LSL Timeline</a></p>
      </div>
    </header>
    <section class="book-controls" aria-label="Choose what to show">
      ${tabRow("Show records for", TABS, state.category)}
      <div class="book-choices">
        ${searchField("Find", "Player, team, coach or record", state.search)}
        <div class="book-fields" data-fields></div>
        <button type="button" class="button book-clear" data-clear hidden>Clear filters</button>
      </div>
      <p class="book-status" role="status" data-status></p>
    </section>
    <div class="book-results" data-results></div>`;

  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { tab, open, all } = button.dataset;
    if (tab) {
      state = { ...state, category: tab, type: "All" };
      openRecords = new Set();
      update();
    } else if (open) {
      if (!openRecords.delete(open)) openRecords.add(open);
      const record = RECORDS[state.category].find((item) => item.id === open);
      button.closest(".record-row").outerHTML = renderRecord(record);
      root.querySelector(`[data-open="${open}"]`)?.focus({ preventScroll: true });
    } else if (all) {
      const part = button.closest(".record-part");
      button.remove();
      part.querySelector(".record-list").outerHTML = renderList(all, true);
      part.querySelector(`.record-list li:nth-child(${TOP + 1}) a`)?.focus({ preventScroll: true });
    } else if ("clear" in button.dataset) {
      state = { ...NORMAL, category: state.category };
      root.querySelector("[data-book-search]").value = "";
      updateAndFocus("[data-book-search]");
    }
  });
  root.addEventListener("change", (event) => {
    const name = event.target.dataset.filter;
    if (!name) return;
    state[name] = event.target.value;
    updateAndFocus(`[data-filter="${name}"]`);
  });
  root.querySelector("[data-book-search]").addEventListener("input", (event) => {
    state.search = event.target.value;
    update();
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading records...");
  try {
    seasonsData = await loadAllSeasons(SITE.seasons);
    teamCodeMap = buildTeamCodeMap(seasonsData);
    teamById = new Map(seasonsData.flatMap((season) => recordList(season.teams).map((item) => [item.id, item])));
    state = readView(NORMAL, {
      category: TABS.map((tab) => tab.value),
      division: DIVISIONS.map((option) => option.value),
      stage: STAGES.map((option) => option.value),
      season: ["All", ...seasonsData.filter(hasResults).map((season) => season.year)],
    });
    renderShell();
    update();
  } catch (error) {
    console.error("Could not load records", error);
    root.innerHTML = statusMessage("error", "Records are temporarily unavailable. Please try again soon.");
  }
}

init();
