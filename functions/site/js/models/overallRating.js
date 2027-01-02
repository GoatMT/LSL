// Copied by scripts/copy-to-functions.mjs. Edit js/models/overallRating.js instead.
// Overall ratings. The full explanation is in docs/technical/OVERALLS.md.
//
// A rating answers one question: how well has this player done per game against one shared
// league-wide pool? Position and division never alter a player's weights or comparison pool.
// 75 is the baseline. It uses three things the league
// records for everybody:
//   scoring    goals the player scored in each game
//   defending  goals the player's team let in, in games the player was there for
//   results    wins, ties and losses in games the player was there for
// Awards, names, teams, number of seasons and division never add or remove points.

export const AVERAGE_RATING = 75;
const LOWEST = 0;
const HIGHEST = 99;
// Good play moves a rating up faster than a hard season moves it down. Everybody gets the same deal.
const SPREAD_UP = 18;
const SPREAD_DOWN = 9;
// Averaging a goal a game is rare, so it is worth at least 90 in any position. The mark climbs
// smoothly from average at half a goal a game and keeps climbing after one, so there is no cliff.
export const GOAL_A_GAME_RATING = 90;
export const MIN_GAMES_FOR_90_OVR = 10;
export const MIN_GOALS_PER_GAME_FOR_90_OVR = 0.75;
const GOAL_MARK_GAMES = MIN_GAMES_FOR_90_OVR;
// A player needs about this many games before half of the rating is their own numbers.
const STEADY_GAMES = 8;
// One part can never count for more than this, so one freak season cannot decide a rating.
const BIGGEST_GAP = 2.5;
// A small group, such as goalkeepers, borrows part of its spread from everyone else.
const STEADY_PLAYERS = 10;
const PARTS = ["scoring", "defending", "results", "championships"];
const COMMON_WEIGHTS = { scoring: 45, defending: 20, results: 30, championships: 5 };

// One formula and one comparison pool for every player, including goalkeepers.
export const ROLES = {
  attacker: { label: "Attackers", weights: COMMON_WEIGHTS },
  midfielder: { label: "Midfielders", weights: COMMON_WEIGHTS },
  defender: { label: "Defenders", weights: COMMON_WEIGHTS },
  goalkeeper: { label: "Goalkeepers", weights: COMMON_WEIGHTS },
  field: { label: "Players with no set position", weights: COMMON_WEIGHTS },
  all: { label: "All players", weights: COMMON_WEIGHTS },
};

export function roleOf(position = "") {
  const text = String(position);
  if (/goal|keeper|\bgk\b/i.test(text)) return "goalkeeper";
  if (/strik|forward|wing(?!\s*back)|attack/i.test(text)) return "attacker";
  if (/mid/i.test(text)) return "midfielder";
  if (/defend|back/i.test(text)) return "defender";
  return "field";
}

// ---------- Counting, one season at a time ----------

export const emptyTally = () => ({ scoring: 0, scoringGames: 0, defending: 0, defendingGames: 0, results: 0, resultsGames: 0, championships: 0, championshipsGames: 0, goals: 0 });

export function addTally(target, source) {
  Object.keys(target).forEach((key) => {
    target[key] += Number(source?.[key]) || 0;
  });
  return target;
}

// Goals are measured against an average team that season, so a high-scoring year and a quiet
// year are worth the same. 1 means one average team's goals, all by one player.
export function seasonTallies({ players, matches, teamFor }) {
  const scored = matches.filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore));
  const averages = new Map();
  scored.forEach((match) => {
    const total = averages.get(match.division) || { goals: 0, sides: 0 };
    total.goals += match.homeScore + match.awayScore;
    total.sides += 2;
    averages.set(match.division, total);
  });

  const tallies = new Map();
  scored.forEach((match) => {
    const { goals, sides } = averages.get(match.division);
    const average = goals / sides || 1;
    const away = new Set(match.absences || []);
    const scorers = (Array.isArray(match.scorers) ? match.scorers : match.scorers ? [match.scorers] : []).filter((scorer) => Number(scorer.goals) > 0);
    const sideOf = (scorer) => scorer.teamId || (players.has(scorer.playerId) ? teamFor(players.get(scorer.playerId), match) : "");
    [[match.homeTeamId, match.homeScore, match.awayScore], [match.awayTeamId, match.awayScore, match.homeScore]].forEach(([teamId, own, other]) => {
      // Some goals have no scorer written down. If half of a team's goals in a game are named,
      // that game counts as half a game for scoring, so the gap does not hurt or help anyone.
      const named = scorers.filter((scorer) => sideOf(scorer) === teamId).reduce((sum, scorer) => sum + Number(scorer.goals), 0);
      const known = own ? Math.min(1, named / own) : 1;
      players.forEach((player) => {
        if (away.has(player.id) || teamFor(player, match) !== teamId) return;
        const tally = tallies.get(player.id) || emptyTally();
        tally.defending += other / average;
        tally.defendingGames += 1;
        const mine = scorers.filter((scorer) => scorer.playerId === player.id).reduce((sum, scorer) => sum + Number(scorer.goals), 0);
        tally.goals += mine;
        tally.scoring += mine / average;
        tally.scoringGames += known;
        tallies.set(player.id, tally);
      });
    });
  });
  return tallies;
}

// A win is 1, a tie is half, a loss is 0.
export function addResults(tally, { wins = 0, ties = 0, losses = 0 }) {
  tally.results += wins;
  tally.resultsGames += wins + ties + losses;
  return tally;
}

// ---------- Comparing ----------

function ratesOf(tally) {
  const rate = (part) => (tally[`${part}Games`] ? tally[part] / tally[`${part}Games`] : null);
  const letIn = rate("defending");
  return {
    scoring: rate("scoring"),
    defending: letIn === null ? null : -letIn,
    results: rate("results"),
    championships: rate("championships"),
  };
}

// All seasons and positions merge into the same career tally.
export const tallyKey = () => "All:all";

// The 2024 and 2025 lists often say only "Field". When the same player has a real position in
// another season, use that, so a striker is not compared with defenders for part of a career.
function withKnownPosition(tallies) {
  const games = {};
  Object.entries(tallies).forEach(([key, tally]) => {
    const role = key.split(":")[1];
    if (role !== "field") games[role] = (games[role] || 0) + tally.resultsGames;
  });
  const [known] = Object.entries(games).sort((a, b) => b[1] - a[1])[0] || [];
  if (!known) return tallies;
  const merged = {};
  Object.entries(tallies).forEach(([key, tally]) => {
    const place = key.replace(/:field$/, `:${known}`);
    merged[place] = addTally(merged[place] || emptyTally(), tally);
  });
  return merged;
}

function talliesOf(player) {
  const tallies = player.ratingTallies ? withKnownPosition(player.ratingTallies) : player.ratingTally ? { [tallyKey(player.division, player.position)]: player.ratingTally } : {};
  return Object.entries(tallies)
    .filter(([, tally]) => tally.resultsGames)
    .map(([key, tally], index, list) => ({
      key,
      division: key.split(":")[0],
      role: key.split(":")[1],
      tally,
      rates: ratesOf(tally),
      // How sure we can be, from every game this player has played in any position.
      trust: Object.fromEntries(PARTS.map((part) => {
        const games = list.reduce((sum, [, item]) => sum + item[`${part}Games`], 0);
        return [part, games / (games + STEADY_GAMES)];
      })),
    }));
}

function spreadOf(values) {
  if (!values.length) return { mean: 0, variance: 0, size: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return { mean, variance: values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length, size: values.length };
}

// Mix a small group's own spread with the spread of everyone in the division.
const steadySpread = (group, everyone) => Math.sqrt((group.variance * group.size + everyone * STEADY_PLAYERS) / (group.size + STEADY_PLAYERS));

function buildComparison(pool) {
  const groups = new Map();
  pool.flatMap(talliesOf).forEach((entry) => {
    if (!groups.has(entry.key)) groups.set(entry.key, { division: entry.division, role: entry.role, entries: [], parts: {} });
    groups.get(entry.key).entries.push(entry);
  });
  const all = [...groups.values()];
  all.forEach((group) => {
    PARTS.forEach((part) => {
      group.parts[part] = spreadOf(group.entries.map((entry) => entry.rates[part]).filter((rate) => rate !== null));
    });
  });
  const sharedSpread = (division, part) => {
    const spreads = all.filter((group) => group.division === division).map((group) => group.parts[part]);
    return spreads.reduce((sum, item) => sum + item.variance * item.size, 0) / (spreads.reduce((sum, item) => sum + item.size, 0) || 1);
  };
  const finished = all.map((group) => PARTS.map((part) => steadySpread(group.parts[part], sharedSpread(group.division, part))));
  all.forEach((group, index) => PARTS.forEach((part, place) => {
    group.parts[part].spread = finished[index][place];
  }));

  // Every position gets the same spread, so the best defender can rate as high as the best striker.
  // This is measured before short runs are pulled in, or the pull would be undone again.
  const scores = all.flatMap((group) => group.entries.map((entry) => {
    const gaps = gapsOf(entry, group);
    return { role: group.role, score: PARTS.reduce((sum, part) => sum + gaps[part] * ROLES[group.role].weights[part], 0) / 100 };
  }));
  const meanSquare = (list) => list.reduce((sum, item) => sum + item.score ** 2, 0) / (list.length || 1);
  const scale = Object.fromEntries(Object.keys(ROLES).map((role) => {
    const mine = scores.filter((item) => item.role === role);
    return [role, steadySpread({ variance: meanSquare(mine), size: mine.length }, meanSquare(scores)) || 1];
  }));
  return { groups, scale };
}

// How far each part is above or below the group.
function gapsOf(entry, group) {
  return Object.fromEntries(PARTS.map((part) => {
    const { mean, spread } = group.parts[part];
    if (entry.rates[part] === null || !spread) return [part, 0];
    return [part, Math.max(-BIGGEST_GAP, Math.min(BIGGEST_GAP, (entry.rates[part] - mean) / spread))];
  }));
}

// Rating one player means comparing them with the whole pool. Keep that comparison while one
// pass runs, then drop it so later data changes are always picked up.
let comparisons = null;

function comparisonFor(pool) {
  if (!comparisons) {
    comparisons = new WeakMap();
    queueMicrotask(() => {
      comparisons = null;
    });
  }
  let entry = comparisons.get(pool);
  if (!entry || entry.size !== pool.length) {
    entry = { size: pool.length, ...buildComparison(pool) };
    comparisons.set(pool, entry);
  }
  return entry;
}

const toRating = (score) => Math.round(Math.min(HIGHEST, Math.max(LOWEST, AVERAGE_RATING + score * (score > 0 ? SPREAD_UP : SPREAD_DOWN))));

// The least a scorer can be rated. It counts in full from 6 games, so one big day is not enough.
function goalMark(goals, games) {
  const rate = goals / games;
  const mark = rate < 1 ? AVERAGE_RATING + Math.max(0, rate - 0.5) * 2 * (GOAL_A_GAME_RATING - AVERAGE_RATING) : GOAL_A_GAME_RATING + (rate - 1) * 10;
  return Math.min(HIGHEST, Math.round(AVERAGE_RATING + (mark - AVERAGE_RATING) * Math.min(1, games / GOAL_MARK_GAMES)));
}

// The rating and the parts behind it, all on the same 0 to 99 scale. Somebody who has not
// played gets no rating, because there is nothing to rate.
export function ratingDetails(player = {}, comparisonPlayers = []) {
  const { groups, scale } = comparisonFor(comparisonPlayers.length ? comparisonPlayers : [player]);
  const entries = talliesOf(player).filter((entry) => groups.has(entry.key));
  const games = entries.reduce((sum, entry) => sum + entry.tally.resultsGames, 0);
  if (!games) return null;
  const totals = Object.fromEntries(PARTS.map((part) => [part, { gap: 0, weight: 0 }]));
  let score = 0;
  entries.forEach((entry) => {
    const share = entry.tally.resultsGames / games;
    const gaps = gapsOf(entry, groups.get(entry.key));
    PARTS.forEach((part) => {
      const weight = ROLES[entry.role].weights[part] * share;
      // A short run of games is pulled toward average.
      const gap = gaps[part] * entry.trust[part];
      totals[part].gap += gap * weight;
      totals[part].weight += weight;
      score += (gap * weight) / 100 / scale[entry.role];
    });
  });
  const goals = entries.reduce((sum, entry) => sum + entry.tally.goals, 0);
  const mark = goals / games > 0.5 ? goalMark(goals, games) : 0;
  const compared = toRating(score);
  const overall = Math.max(compared, mark);
  return {
    overall: games < MIN_GAMES_FOR_90_OVR || goals / games <= MIN_GOALS_PER_GAME_FOR_90_OVR ? Math.min(89, overall) : overall,
    liftedByGoals: mark > compared,
    goalsPerGame: goals / games,
    games,
    roles: [...new Set(entries.map((entry) => entry.role))],
    parts: PARTS.filter((part) => totals[part].weight).map((part) => ({ part, weight: Math.round(totals[part].weight), rating: toRating(totals[part].gap / totals[part].weight) })),
  };
}

export const playerOVR = (player = {}, comparisonPlayers = []) => ratingDetails(player, comparisonPlayers)?.overall ?? null;

export function playersWithOVR(players = [], comparisonPlayers = players) {
  const pool = comparisonPlayers.length ? comparisonPlayers : players;
  return players.map((player) => ({ ...player, ovr: playerOVR(player, pool) }));
}

// The average of everyone on the roster who has a rating.
export function teamOVR(team = {}, playerRatings = new Map()) {
  const ratings = (team.roster || []).map((player) => playerRatings.get(player.id)).filter(Number.isFinite);
  return ratings.length ? Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) : null;
}
