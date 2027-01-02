// Copied by scripts/copy-to-functions.mjs. Edit js/models/funFacts.js instead.
import { calculateStandings, computeCombinedPlayerStats, computePlayerStats, isCompletedMatch, winnerTeamId } from "../core/leagueEngine.js";
import { formatDate } from "../core/utils.js";
import { EXPECTED_LEAGUE_DATES } from "../core/seasonDates.js";
import { playoffRounds } from "./tournamentData.js";

// Fun facts for LSL Pulse. Every fact is worked out from the recorded data each
// time, so a corrected score or a new season changes the facts by itself. A fact
// with missing data, or with more than three people tied, is left out.
//
// Scorers were not written down for every older game, so player totals say
// "recorded". LSL and Inter-Madrasah numbers are never added together.

const zone = "America/Toronto";
const torontoDate = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const torontoHour = new Intl.DateTimeFormat("en-CA", { timeZone: zone, hour: "2-digit", hourCycle: "h23" });
const DAY_MS = 86_400_000;

const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;
const joinNames = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const href = (page, params) => `./${page}?${new URLSearchParams(params)}`;
const day = (date) => Date.parse(`${date}T00:00:00Z`);

// Everyone tied for the best value, or nothing when it is zero or a crowd.
function leaders(rows, value, limit = 3) {
  const best = Math.max(0, ...rows.map(value));
  const tied = best > 0 ? rows.filter((row) => value(row) === best) : [];
  return tied.length <= limit ? { best, tied } : { best, tied: [] };
}

// The longest run of games that pass the test.
function longestRun(games, test) {
  let run = 0;
  return games.reduce((best, game) => {
    run = test(game) ? run + 1 : 0;
    return Math.max(best, run);
  }, 0);
}

// ---------- Reading the records ----------

function readSeason(data) {
  const teamName = (id) => toList(data.teams).find((team) => team.id === id)?.name || "";
  const names = new Map(toList(data.players).map((player) => [player.id, player.name]));
  const games = toList(data.matches)
    .filter((match) => ["regular", "playoffs"].includes(match.stage) && isCompletedMatch(match) && teamName(match.homeTeamId) && teamName(match.awayTeamId))
    .map((match) => {
      const scored = Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore);
      const shootout = /penalt/i.test(match.status || "");
      const winner = winnerTeamId(match);
      return {
        ...match,
        year: String(data.year),
        home: teamName(match.homeTeamId),
        away: teamName(match.awayTeamId),
        winner,
        shootout,
        // A default has no real goals. Two 2024 shootouts only have the penalty score on file.
        played: scored && !/default/i.test(match.status || "") && !(shootout && match.homeScore !== match.awayScore),
        total: match.homeScore + match.awayScore,
        margin: Math.abs(match.homeScore - match.awayScore),
        link: { href: href("game.html", { season: data.year, id: match.id }), label: "See the game" },
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  return { data, year: String(data.year), games, teamName, playerName: (id) => names.get(id) || "", awards: toList(data.awards?.awards) };
}

// "Leeward Lions beat Gangat Warriors 6-0"
function resultText(game) {
  const homeWon = game.homeScore > game.awayScore;
  const [winner, loser] = homeWon ? [game.home, game.away] : [game.away, game.home];
  const score = `${Math.max(game.homeScore, game.awayScore)}-${Math.min(game.homeScore, game.awayScore)}`;
  return game.margin ? `${winner} beat ${loser} ${score}` : `${game.home} and ${game.away} drew ${score}`;
}

const sidesOf = (game) => [
  { game, teamId: game.homeTeamId, name: game.home, rival: game.away, goals: game.homeScore, against: game.awayScore },
  { game, teamId: game.awayTeamId, name: game.away, rival: game.home, goals: game.awayScore, against: game.homeScore },
];

// ---------- The facts ----------

export function buildFunFacts({ seasons = [], transactions = [], now = new Date() } = {}) {
  const facts = [];
  const add = (type, id, text, link) => facts.push({ type, id, text: text.replace(/\.\.$/, "."), link });
  const all = seasons.map(readSeason).filter((season) => season.games.length);
  if (!all.length) return facts;

  const games = all.flatMap((season) => season.games);
  const played = games.filter((game) => game.played);
  const sides = played.flatMap(sidesOf);
  const career = computeCombinedPlayerStats(all.map((season) => season.data));
  const nameOf = new Map(career.map((player) => [player.id, player.name]));
  const playerLink = (id) => ({ href: href("player.html", { id }), label: "See the player" });
  const teamLink = (id, year) => ({ href: href("team.html", { season: year, id }), label: "See the team" });
  const records = { href: "./records.html", label: "See all records" };
  const awardsLink = { href: "./awards.html", label: "See all awards" };
  const firstYear = all[0].year;

  addLeague();
  addRecords();
  addPlayers();
  all.forEach(addSeason);
  addAwards();
  addDroughts();
  addUpdates();
  seasons.forEach(addTournament);
  return facts;

  function addLeague() {
    const goals = played.reduce((sum, game) => sum + game.total, 0);
    add("Stats", "league-goals", `LSL teams have scored ${goals} recorded goals in ${played.length} games since ${firstYear}. That is ${(goals / played.length).toFixed(1)} a game.`, records);
    const close = played.filter((game) => game.margin === 1).length;
    add("Stats", "league-close", `${close} of ${played.length} LSL games with a recorded score were decided by one goal.`, records);
    const draws = games.filter((game) => game.stage === "regular" && game.played && !game.margin).length;
    add("Stats", "league-draws", `LSL regular seasons have had ${count(draws, "draw")} so far.`, records);
    const firstDay = games[0].date;
    const opening = games.filter((game) => game.date === firstDay);
    add("History", "league-first-day", `The first LSL games on record were played on ${formatDate(firstDay)}. There were ${opening.length} that day.`, { href: "./lsl-timeline.html", label: "See the timeline" });
    games.filter((game) => game.shootout).forEach((game) => {
      const winner = game.winner === game.homeTeamId ? game.home : game.away;
      const loser = game.winner === game.homeTeamId ? game.away : game.home;
      add("History", `shootout-${game.id}`, `${winner} knocked out ${loser} on penalties in the ${game.year} ${game.division} playoffs.`, game.link);
    });
  }

  function addRecords() {
    const biggest = leaders(played, (game) => game.margin);
    biggest.tied.forEach((game) => add("Record", `margin-${game.id}`, `The biggest LSL win is by ${biggest.best} goals${biggest.tied.length > 1 ? `, and it has happened ${biggest.tied.length} times` : ""}. ${resultText(game)} in ${game.year}.`, game.link));
    const wildest = leaders(played, (game) => game.total);
    wildest.tied.forEach((game) => add("Record", `total-${game.id}`, `The highest-scoring LSL game had ${wildest.best} goals. ${resultText(game)} on ${formatDate(game.date)}.`, game.link));
    const most = leaders(sides, (side) => side.goals);
    most.tied.forEach((side) => add("Record", `team-goals-${side.game.id}`, `${side.name} scored ${most.best} against ${side.rival} in ${side.game.year}, the most by one team in an LSL game.`, side.game.link));

    const table = all.flatMap((season) => tableRows(season));
    for (const division of ["Seniors", "Juniors"]) {
      const rows = table.filter((row) => row.division === division);
      const best = [
        ["points", "pts", (value) => `picked up ${value} points`],
        ["goals", "gf", (value) => `scored ${value} goals`],
        ["difference", "gd", (value) => `had a goal difference of +${value}`],
      ];
      best.forEach(([id, key, words]) => {
        const top = leaders(rows, (row) => row[key]);
        top.tied.forEach((row) => add("Record", `season-${id}-${division}-${row.teamId}`, `${row.name} ${words(top.best)} in the ${row.year} regular season. No ${division} team has done better.`, teamLink(row.teamId, row.year)));
      });
    }
  }

  function tableRows(season) {
    return ["Seniors", "Juniors"].flatMap((division) =>
      calculateStandings(season.data, { division })
        .filter((row) => row.gp > 0 && !row.pendingScores)
        .map((row) => ({ ...row, name: season.teamName(row.teamId), year: season.year, division }))
    );
  }

  function addPlayers() {
    const top = (id, value, words) => {
      const { best, tied } = leaders(career, value);
      if (tied.length) add("Record", `career-${id}`, words(joinNames(tied.map((player) => player.name)), best, tied.length > 1), tied.length === 1 ? playerLink(tied[0].id) : records);
    };
    top("goals", (player) => player.goals, (who, best, tie) => `${who} ${tie ? "share" : "holds"} the LSL career scoring record with ${best} recorded goals.`);
    top("playoff-goals", (player) => player.playoffGoals, (who, best, tie) => `${who} ${tie ? "have" : "has"} the most recorded playoff goals in LSL history with ${best}.`);
    top("games", (player) => player.gamesPlayed, (who, best, tie) => `${who} ${tie ? "have" : "has"} played ${best} LSL games${tie ? " each" : ""}, more than anyone else.`);
    top("wins", (player) => player.wins, (who, best, tie) => `${who} ${tie ? "have" : "has"} won ${best} LSL games${tie ? " each" : ""}, more than any other player.`);

    career.filter((player) => player.goals >= 7).forEach((player) =>
      add("Player", `goals-${player.id}`, `${player.name} has ${player.goals} recorded LSL goals in ${count(player.gamesPlayed, "game")}.`, playerLink(player.id)));

    const rate = leaders(career.filter((player) => player.gamesPlayed >= 10), (player) => player.goals / player.gamesPlayed);
    rate.tied.forEach((player) => add("Record", `rate-${player.id}`, `${player.name} averages ${rate.best.toFixed(2)} recorded goals a game, the best rate of anyone with 10 or more LSL games.`, playerLink(player.id)));

    const everyYear = career.filter((player) => all.every((season) => computePlayerStats(season.data).some((row) => row.id === player.id && row.goals > 0)));
    if (all.length > 1 && everyYear.length && everyYear.length <= 8) add("Player", "every-year", `Only ${count(everyYear.length, "player has", "players have")} a recorded goal in all ${all.length} LSL seasons: ${joinNames(everyYear.map((player) => player.name))}.`, records);

    // Big games by one player.
    const nights = all.flatMap((season) => season.games.flatMap((game) => toList(game.scorers)
      .filter((scorer) => nameOf.has(scorer.playerId) && Number(scorer.goals) >= 3)
      .map((scorer) => ({ game, id: scorer.playerId, goals: Number(scorer.goals), teamId: scorer.teamId }))));
    const hatTricks = new Map();
    nights.forEach((night) => hatTricks.set(night.id, (hatTricks.get(night.id) || 0) + 1));
    const tricks = leaders([...hatTricks], ([, total]) => total);
    if (tricks.tied.length) add("Record", "hat-tricks", `${joinNames(tricks.tied.map(([id]) => nameOf.get(id)))} ${tricks.tied.length > 1 ? "have" : "has"} the most recorded LSL games with three or more goals: ${tricks.best}${tricks.tied.length > 1 ? " each" : ""}.`, records);
    const record = Math.max(0, ...nights.map((night) => night.goals));
    nights.forEach((night) => {
      const name = nameOf.get(night.id);
      const where = `in ${night.game.home} vs ${night.game.away} on ${formatDate(night.game.date)}`;
      if (night.goals === record) add("Record", `night-${night.game.id}-${night.id}`, `${name} scored ${night.goals} goals ${where}. No one has scored more in one LSL game on record.`, night.game.link);
      else add("Player", `night-${night.game.id}-${night.id}`, `${name} scored ${night.goals} goals ${where}.`, night.game.link);
    });
  }

  function addSeason(season) {
    const { year } = season;
    for (const division of ["Seniors", "Juniors"]) {
      const list = season.games.filter((game) => game.division === division && game.played);
      if (!list.length) continue;
      const goals = list.reduce((sum, game) => sum + game.total, 0);
      add("Stats", `goals-${year}-${division}`, `The ${year} ${division} season had ${goals} recorded goals in ${list.length} games.`, { href: `./season-recap.html`, label: "See season recaps" });

      const days = [...groupByDate(list)].map(([date, dayGames]) => ({ date, games: dayGames.length, goals: dayGames.reduce((sum, game) => sum + game.total, 0) }));
      const busiest = leaders(days, (item) => item.goals, 1);
      busiest.tied.forEach((item) => add("Stats", `busiest-${year}-${division}`, `${formatDate(item.date)} was the highest-scoring ${division} day of ${year}: ${item.goals} goals in ${count(item.games, "game")}.`, records));

      const scorers = leaders(computePlayerStats(season.data).filter((player) => player.division === division), (player) => player.goals);
      if (scorers.tied.length) add("Stats", `scorer-${year}-${division}`, `${joinNames(scorers.tied.map((player) => nameOf.get(player.id) || player.name))} led ${division} with ${scorers.best} recorded goals in ${year}, playoffs included.`, scorers.tied.length === 1 ? playerLink(scorers.tied[0].id) : records);
    }

    tableRows(season).forEach((row) => {
      add("Team", `table-${year}-${row.teamId}`, `${row.name} finished the ${year} ${row.division} regular season with ${count(row.w, "win")}, ${count(row.d, "draw")} and ${count(row.l, "loss", "losses")}, scoring ${count(row.gf, "goal")}.`, teamLink(row.teamId, year));
    });
  }

  function groupByDate(list) {
    const map = new Map();
    list.forEach((game) => map.set(game.date, [...(map.get(game.date) || []), game]));
    return map;
  }

  function addAwards() {
    const personal = ["MVP", "Golden Boot", "Best Goalkeeper", "Coach of the Year"];
    const wins = new Map(); // "category|player" -> years
    const champions = [];

    all.forEach((season) => season.awards.forEach((award) => {
      const { year } = season;
      const division = award.division || "Seniors";
      const winner = nameOf.get(award.playerId) || award.winner;
      const team = season.teamName(award.teamId);
      const key = `${year}-${division}-${award.category}-${award.playerId || award.teamId}`;
      if (!winner) return;

      if (award.category === "Champion Team" && team) {
        const second = season.teamName(season.awards.find((item) => item.category === "2nd Place Team" && item.division === award.division)?.teamId);
        add("Champions", key, `${team} won the ${year} ${division} title${second ? `, with ${second} finishing second` : ""}.`, teamLink(award.teamId, year));
        const final = season.games.filter((game) => game.stage === "playoffs" && game.division === division && /final$/i.test(game.label || "") && !/semi|quarter/i.test(game.label || "") && game.winner === award.teamId).at(-1);
        if (final?.played && final.margin) add("Champions", `${key}-final`, `The ${year} ${division} final: ${resultText(final)}${/extra time/i.test(final.status) ? " after extra time" : ""}.`, final.link);
        champions.push({ year, division, team, teamId: award.teamId, roster: toList(season.data.teams.find((item) => item.id === award.teamId)?.roster) });
      } else if (award.category === "Best Regular Season Team" && team) {
        add("Award", key, `${team} had the best ${division} regular season in ${year}.`, teamLink(award.teamId, year));
      } else if (award.category === "Team MVP" && team) {
        add("Award", key, `${winner} was the ${year} Team MVP for ${team}.`, award.playerId ? playerLink(award.playerId) : awardsLink);
      } else if (personal.includes(award.category)) {
        add("Award", key, `${winner} won the ${year} ${division} ${award.category} award${team ? ` with ${team}` : ""}.`, award.playerId ? playerLink(award.playerId) : awardsLink);
        if (award.playerId) wins.set(`${award.category}|${award.playerId}`, [...(wins.get(`${award.category}|${award.playerId}`) || []), year]);
      }
    }));

    wins.forEach((years, key) => {
      const [category, id] = key.split("|");
      if (years.length > 1) add("Award", `repeat-${key}`, `${nameOf.get(id)} has won ${category} ${years.length === 2 ? "twice" : `${years.length} times`}: ${joinNames(years)}.`, playerLink(id));
    });

    const titles = new Map();
    champions.forEach((title) => title.roster.forEach((player) => titles.set(player.id, [...(titles.get(player.id) || []), `${title.year} with ${title.team}`])));
    titles.forEach((won, id) => {
      if (won.length > 1 && nameOf.has(id)) add("Champions", `titles-${id}`, `${nameOf.get(id)} has been on ${won.length} title-winning LSL rosters: ${joinNames(won)}.`, playerLink(id));
    });
  }

  function addDroughts() {
    const seniors = all.map((season) => {
      const award = (category) => season.awards.find((item) => item.category === category && item.division === "Seniors");
      return { year: season.year, champion: award("Champion Team")?.teamId, name: season.teamName(award("Champion Team")?.teamId), best: award("Best Regular Season Team")?.teamId, mvp: award("MVP") };
    }).filter((row) => row.champion);

    if (seniors.length > 1 && new Set(seniors.map((row) => row.name)).size === seniors.length) {
      add("Drought", "no-repeat", `No team has won the Seniors title twice. ${seniors.length} seasons have had ${seniors.length} different champions.`, awardsLink);
    }
    const jinx = seniors.filter((row) => row.best);
    if (jinx.length > 1 && jinx.every((row) => row.best !== row.champion)) {
      add("Drought", "first-place-jinx", `In ${jinx.length} seasons, the best Seniors regular-season team has never gone on to win the title that year.`, awardsLink);
    }
    const mvps = seniors.filter((row) => row.mvp?.teamId);
    const winners = mvps.filter((row) => row.mvp.teamId === row.champion);
    if (mvps.length > 1 && winners.length === 1) {
      add("Drought", "mvp-title", `Only one Seniors MVP has won the title in the same season: ${nameOf.get(winners[0].mvp.playerId) || winners[0].mvp.winner} in ${winners[0].year}.`, awardsLink);
    }

    const goalless = played.filter((game) => game.total === 0);
    if (!goalless.length) add("Drought", "no-goalless", `No LSL game with a recorded score has finished 0-0. That covers ${played.length} games.`, records);

    all.forEach((season) => tableRows(season).forEach((row) => {
      const list = season.games.filter((game) => game.stage === "regular" && [game.homeTeamId, game.awayTeamId].includes(row.teamId));
      const where = `in the ${row.year} ${row.division} regular season`;
      const link = teamLink(row.teamId, row.year);
      const wins = longestRun(list, (game) => game.winner === row.teamId);
      const winless = longestRun(list, (game) => game.winner !== row.teamId);
      const blanks = longestRun(list, (game) => game.played && (game.homeTeamId === row.teamId ? game.homeScore : game.awayScore) === 0);
      if (row.w === 0) add("Drought", `no-win-${row.year}-${row.teamId}`, `${row.name} did not win a game ${where}.`, link);
      else if (winless >= 3) add("Drought", `winless-${row.year}-${row.teamId}`, `${row.name} went ${winless} games without a win ${where}.`, link);
      if (blanks >= 2) add("Drought", `blanks-${row.year}-${row.teamId}`, `${row.name} went ${blanks} games in a row without scoring ${where}.`, link);
      if (row.l === 0) add("Streak", `unbeaten-${row.year}-${row.teamId}`, `${row.name} did not lose a game ${where}.`, link);
      if (wins >= 3) add("Streak", `wins-${row.year}-${row.teamId}`, `${row.name} won ${wins} games in a row ${where}.`, link);
    }));

    const last = games.at(-1);
    const gap = Math.round((day(localDate(now)) - day(last.date)) / DAY_MS);
    if (gap > 7) add("Drought", "last-game", `It has been ${gap} days since the last LSL game on record, played on ${formatDate(last.date)}.`, { href: "./matches.html", label: "See matches" });
  }

  function addUpdates() {
    const today = localDate(now);
    const words = { "Combine Day Expected": "Combine Day is expected", "Get Your Jerseys": "Jersey pickup is expected", Teams: "Teams are expected", "First Week": "The first week of the new season is expected" };
    EXPECTED_LEAGUE_DATES.filter((item) => item.isoDate > today && words[item.label]).forEach((item) => {
      const left = Math.round((day(item.isoDate) - day(today)) / DAY_MS);
      add("Update", `date-${item.label}`, `${words[item.label]} on ${formatDate(item.isoDate)}. That is ${count(left, "day")} away.`, { href: "./signup.html", label: "See sign-up" });
    });
    // Only moves with an exact date; some older ones are not certain.
    transactions.filter((move) => move.status === "Official" && move.summary && /^[A-Z][a-z]+ \d+, \d{4}$/.test(move.date || "")).forEach((move) => {
      add("Trade", `move-${move.id}`, `${move.date}: ${move.summary}`, { href: "./transactions.html", label: "See all trades" });
    });
  }

  function addTournament(data) {
    const cup = data.tournament;
    const champion = cup?.playoffs?.champion;
    if (!champion) return;
    const link = { href: "./tournament.html", label: "See the tournament" };
    add("Tournament", `imst-${data.year}`, `${champion} won the ${data.year} Inter-Madrasah Soccer Tournament.`, link);
    const final = playoffRounds(cup).filter((round) => /^(championship )?finals?$/i.test(round.name || "")).flatMap((round) => round.matches).find((match) => !/3rd|third/i.test(match.label || ""));
    if (final && Number.isFinite(final.homeScore) && final.homeScore !== final.awayScore) {
      add("Tournament", `imst-final-${data.year}`, `The ${data.year} Inter-Madrasah final: ${resultText({ home: final.homeTeamName, away: final.awayTeamName, homeScore: final.homeScore, awayScore: final.awayScore, margin: Math.abs(final.homeScore - final.awayScore) })}.`, link);
    }
  }
}

// The date in Toronto, so phones and the alert sender count the same days.
function localDate(date) {
  const parts = Object.fromEntries(torontoDate.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// ---------- Whose turn it is ----------

// A steady number from 0 to 1 for a fact, so every phone gets the same order.
function steadyRandom(text) {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

// Mixes the facts and spreads each type evenly, so records, awards and droughts take turns.
export function arrangeFacts(facts) {
  const types = new Map();
  [...facts].sort((a, b) => steadyRandom(a.id) - steadyRandom(b.id)).forEach((fact) => types.set(fact.type, [...(types.get(fact.type) || []), fact]));
  return [...types].flatMap(([type, list]) => list.map((fact, index) => ({ fact, place: (index + steadyRandom(type)) / list.length })))
    .sort((a, b) => a.place - b.place)
    .map(({ fact }) => fact);
}

// Number the local calendar dates, not elapsed 24-hour intervals across DST.
export const factSlot = (time = Date.now()) => day(localDate(time)) / DAY_MS;

export function slotStart(slot) {
  // At 05:00 UTC Toronto is either at midnight or one hour past it.
  const fiveUTC = slot * DAY_MS + 5 * 3_600_000;
  return fiveUTC - Number(torontoHour.format(fiveUTC)) * 3_600_000;
}

export function factAlertDue(time, previous, manual = false) {
  // Older senders stored a Unix quarter-hour instead of a Toronto day.
  const sentDay = previous?.day ?? (previous?.slot ? factSlot(previous.slot * 900_000) : -1);
  return factSlot(time) > sentDay && (manual || Number(torontoHour.format(time)) >= 9);
}

// The clock picks the fact, so everyone sees the same one and nothing repeats
// until the whole list has been shown.
export function factForSlot(arranged, slot) {
  return arranged.length ? arranged[slot % arranged.length] : null;
}
