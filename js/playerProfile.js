import { renderPlayerCareerTable } from "../components/careerTable.js";
import { renderFormStrip } from "../components/formStrip.js";
import { scheduleMatches } from "./tournamentData.js";
import { loadAllSeasons, loadJSON } from "./dataLoader.js?v=20261231-modern1";
import { buildPlayerCareer, calculatePlayerForm, computeCombinedPlayerStats, computePlayerStats, computePlayerVsTeamStatsBySeason, getAwards, getCurrentPlayer, getNextTeamMatch, playerOVR, playerTeamForMatch, winnerTeamId } from "./leagueEngine.js?v=20261231-modern1";
import { setupLayout } from "./main.js?v=20261231-modern1";
import { controlSelect, escapeHTML, formatDate, getQueryParam, initials, setDocumentTitle, slugify, statusMessage, unique } from "./utils.js";
import { bindUserCollectionControls, recordRecentlyViewed, renderFollowButton } from "./userCollections.js?v=20261206-features1";

setupLayout("players.html");

const root = document.getElementById("page-root");
const stageOptions = [
  { value: "all", label: "All Games" },
  { value: "regular", label: "Regular Season" },
  { value: "playoffs", label: "Playoffs" },
];
let state = { stage: "all", vsStage: "all", vsYear: "", profileSection: "overview" };
let scoredMatchIndex = 0;

function currentPlayerAge(birthYear, birthMonth) {
  const year = Number(birthYear);
  // Number("") is 0, so a missing birth year must be rejected explicitly.
  if (!Number.isFinite(year) || year < 1900) return "Not listed";
  const today = new Date();
  let age = today.getFullYear() - year;
  const month = Number(birthMonth);
  if (Number.isFinite(month) && month >= 1 && month <= 12 && today.getMonth() + 1 < month) age -= 1;
  return Math.max(0, age);
}

const vsStageOptions = [
  { value: "all", label: "All Games" },
  { value: "regular", label: "Regular Season" },
  { value: "playoffs", label: "Playoffs" },
];

function canonicalTournamentPlayerId(name, aliases = {}) {
  const slug = slugify(name);
  return aliases[slug] || slug;
}

function tournamentTeamName(team) {
  if (team.id === "lantern-of-knowledge-academy") return "Lantern Team";
  return team.name || "Tournament Team";
}

function tournamentMatches(tournament = {}) {
  return scheduleMatches(tournament);
}

function tournamentTeamRecord(tournament, teamId) {
  return tournamentMatches(tournament).reduce(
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

function eventPlayerId(event, aliases = {}) {
  const name = typeof event === "string" ? event : event?.name || "";
  const id = typeof event === "object" ? event.playerId || "" : "";
  return aliases[id] || aliases[slugify(name)] || id || slugify(name);
}

function eventStatCount(event, key) {
  if (typeof event === "string") return 1;
  const value = Number(event?.[key]);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function tournamentPlayerPoints(tournament, playerId, aliases) {
  return tournamentMatches(tournament).reduce(
    (stats, match) => {
      (match.scorers || match.goalscorers || []).forEach((event) => {
        if (eventPlayerId(event, aliases) === playerId) stats.goals += eventStatCount(event, "goals");
      });
      (match.assists || []).forEach((event) => {
        if (eventPlayerId(event, aliases) === playerId) stats.assists += eventStatCount(event, "assists");
      });
      return stats;
    },
    { goals: 0, assists: 0 }
  );
}

function buildInterMadrasahRows(allData, playerId, aliases) {
  return allData
    .flatMap((data) => {
      const tournament = data.tournament;
      if (!tournament?.divisions?.length) return [];

      return tournament.divisions.flatMap((division) =>
        (division.teams || [])
          .filter((team) => (team.roster || []).some((name) => canonicalTournamentPlayerId(name, aliases) === playerId))
          .map((team) => {
            const record = tournamentTeamRecord(tournament, team.id);
            const playerStats = tournamentPlayerPoints(tournament, playerId, aliases);
            return {
              year: data.year,
              eventName: tournament.event?.name || "Inter-Madrasah Soccer Tournament",
              divisionName: division.name || "Inter-Madrasah",
              teamName: tournamentTeamName(team),
              officialTeamName: team.name || tournamentTeamName(team),
              playerGoals: playerStats.goals,
              playerAssists: playerStats.assists,
              playerPoints: playerStats.goals + playerStats.assists,
              ...record,
              goalDifference: record.goalsFor - record.goalsAgainst,
            };
          })
      );
    })
    .sort((a, b) => Number(b.year) - Number(a.year) || a.teamName.localeCompare(b.teamName));
}

function renderInterMadrasahSection(allData, playerId, aliases) {
  const rows = buildInterMadrasahRows(allData, playerId, aliases);
  if (!rows.length) return "";

  return `
    <section class="card inter-profile-card">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Inter-Madrasah</span>
          <h2>Tournament Stats</h2>
          <p>Tournament roster appearances are shown separately from LSL league totals.</p>
        </div>
      </div>
      <div class="inter-profile-list">
        ${rows
          .map(
            (row) => `
              <article class="inter-profile-row">
                <div class="inter-profile-copy">
                  <span class="pill">${escapeHTML(row.year)}</span>
                  <h3>Played for ${escapeHTML(row.teamName)} (Inter-Madrasah) in ${escapeHTML(row.year)}.</h3>
                  <p>${escapeHTML(row.eventName)} | ${escapeHTML(row.divisionName)}${row.officialTeamName !== row.teamName ? ` | ${escapeHTML(row.officialTeamName)}` : ""}</p>
                </div>
                <div class="inter-profile-stats" aria-label="Tournament team record">
                  <span><strong>${row.gamesPlayed}</strong><small>GP</small></span>
                  <span><strong>${row.wins}-${row.ties}-${row.losses}</strong><small>W-D-L</small></span>
                  <span><strong>${row.playerPoints}</strong><small>Player PTS</small></span>
                  <span><strong>${row.goalsFor}</strong><small>GF</small></span>
                  <span><strong>${row.goalsAgainst}</strong><small>GA</small></span>
                  <span><strong>${row.goalDifference >= 0 ? "+" : ""}${row.goalDifference}</strong><small>GD</small></span>
                </div>
              </article>
            `
          )
          .join("")}
      </div>
    </section>
  `;
}

function careerTotals(rows = []) {
  return rows.reduce(
    (totals, row) => ({
      gamesPlayed: totals.gamesPlayed + (Number(row.gamesPlayed) || 0),
      goals: totals.goals + (Number(row.goals) || 0),
      assists: totals.assists + (Number(row.assists) || 0),
      shots: totals.shots + (Number(row.shots) || 0),
      wins: totals.wins + (Number(row.wins) || 0),
      ties: totals.ties + (Number(row.ties) || 0),
      losses: totals.losses + (Number(row.losses) || 0),
      points: totals.points + (Number(row.points) || 0),
    }),
    { gamesPlayed: 0, goals: 0, assists: 0, shots: 0, wins: 0, ties: 0, losses: 0, points: 0 }
  );
}

const SCOUTING_PLAYSTYLES = {
  "mosa-fazli": {
    label: "Box Finisher",
    traits: ["Goal instinct", "Positioning", "Quick attacks"],
    description: "A shorter attacking scorer who finds dangerous areas quickly and can punish mistakes when given space around the box.",
  },
  "abdul-ghiyas-solyman": {
    label: "Creative Left Winger",
    traits: ["Elite dribbling", "Close control", "One-on-one ability"],
    description: "A creative left winger who prefers taking on defenders, using close control to create space and turning those attacks into shooting chances. His vision and passing decisions can be inconsistent, and he relies more on ball control and changes of direction than top-end speed.",
  },
  "ibrahim-syed": {
    label: "Developing Rookie",
    traits: ["Rookie", "Rotation minutes", "Learning curve"],
    description: "A rookie still building his LSL identity. His first season is centered on experience, adjustment and earning a larger role.",
  },
  "yousaf-hosseinzada": {
    label: "Playoff Power Shooter",
    traits: ["Powerful shooting", "Playoff impact", "Momentum speed"],
    description: "A dangerous power shooter who raises his level in important games and becomes much harder to catch once he builds momentum.",
  },
  "ishaaq-ali": {
    label: "Defensive Shield",
    traits: ["Positioning", "Physicality", "Defensive IQ"],
    description: "A defense-first player who uses strength, shielding and smart positioning to keep attackers away from dangerous areas.",
  },
  "azizullah": {
    label: "Developing Physical Defender",
    traits: ["Physical presence", "Strength", "Room to improve"],
    description: "A physical player whose next step is becoming more consistent with the ball, decision-making and possession security.",
  },
  "hasibullah-kharooti": {
    label: "Long-Term Prospect",
    traits: ["Potential", "Development runway", "Youthful upside"],
    description: "A developing prospect with room to grow in speed, confidence and technical ability before becoming a larger immediate impact player.",
  },
  "uthman": {
    label: "Intelligent Finisher",
    traits: ["Soccer IQ", "Shooting", "Decision-making"],
    description: "An intelligent attacker who makes good decisions, moves into useful positions and looks to punish defenders with his shooting.",
  },
  "mubashir-kharooti": {
    label: "One-on-One Dribbler",
    traits: ["Dribbling", "Agility", "Ball control"],
    description: "A quick, low-centre-of-gravity dribbler who is comfortable changing direction and carrying the ball through tight spaces.",
  },
  "tulha-ahmed": {
    label: "Depth Contributor",
    traits: ["Squad depth", "Useful flashes", "Room to improve"],
    description: "A depth player who can provide useful minutes but is still working toward greater technical consistency and overall impact.",
  },
  "mohammed-ibrahim": {
    label: "Tall Target Finisher",
    traits: ["Finishing", "Height", "Goal scoring"],
    description: "A tall attacking finisher who is especially dangerous around goal and can turn quality service into goals at a high rate.",
  },
  "syed-zaeem-arshad": {
    label: "Developing Rookie",
    traits: ["Rookie", "Role building", "More to show"],
    description: "A rookie with limited LSL experience so far. His first season will help establish his preferred role and long-term ceiling.",
  },
  "saad-khan": {
    label: "Goalkeeping Wall",
    traits: ["Shot stopping", "Reflexes", "Big saves"],
    description: "A reliable goalkeeper who can change a game with excellent shot stopping, reflexes and difficult saves under pressure.",
  },
  "muzamil-kharooti": {
    label: "Complete Game Controller",
    traits: ["Playmaking", "Scoring", "Game control"],
    description: "A complete player who can control the tempo, create for teammates, carry the ball or take over as the primary scorer.",
  },
  "mohammed-wahedi": {
    label: "Goalkeeper Option",
    traits: ["Goalkeeping availability", "Position experience", "Rotation role"],
    description: "A goalkeeper option whose value comes from availability and experience in the position, while consistency and shot stopping remain areas to improve.",
  },
  "uwais-bemat": {
    label: "Transition Sprinter",
    traits: ["Elite speed", "Counterattacking", "Passing decisions"],
    description: "An extremely fast transition player who attacks open space, makes the simple pass when needed and gives counterattacks immediate danger.",
  },
  "tayyib-mohammed": {
    label: "Balanced Depth Forward",
    traits: ["Balanced game", "Occasional scoring", "Useful depth"],
    description: "A balanced all-around contributor who can provide useful depth and occasional scoring without relying on one elite standout trait.",
  },
  "haroon-ahmadi": {
    label: "Explosive One-on-One Attacker",
    traits: ["Elite dribbling", "Speed", "Finishing"],
    description: "A game-changing attacker who combines speed, elite dribbling and finishing to turn individual moves into dangerous chances.",
  },
  "mudassir": {
    label: "Complete Attacking Hub",
    traits: ["Elite dribbling", "Playmaking", "Creativity"],
    description: "The centrepiece of the attack: a complete player who can beat defenders, create for teammates or shoot from dangerous areas.",
  },
  "subhanullah-sharza": {
    label: "Physical Support Player",
    traits: ["Physical presence", "Squad depth", "Simple role"],
    description: "A stronger-built supporting player who can contribute when he keeps his role simple and brings physical presence to the squad.",
  },
  "zayd-badin": {
    label: "Simple Defensive Marker",
    traits: ["Defensive awareness", "Positioning", "Simple defending"],
    description: "A defense-first player best suited to a simple marking role where positioning matters more than carrying the ball into attack.",
  },
  "usman-ahmad-popal": {
    label: "Reflex Goalkeeper",
    traits: ["Reflexes", "Spectacular saves", "Shot stopping"],
    description: "A talented goalkeeper with quick reactions who can produce spectacular saves and keep the team alive when chances break down.",
  },
  "abubakr-manjra": {
    label: "Physical Defensive Leader",
    traits: ["Physicality", "Clearances", "Leadership"],
    description: "A physical defender who clears danger, organizes teammates and can threaten with a powerful shot when he has room to strike.",
  },
  "ajmal-shakkari": {
    label: "Right-Wing Runner",
    traits: ["Speed", "Finishing", "Attacking movement"],
    description: "A quick right winger who attacks scoring positions and can finish difficult chances, even if his finishing can be unpredictable.",
  },
  "muhammad-teli": {
    label: "Recovery-Speed Defender",
    traits: ["Elite speed", "Recovery defending", "Tackling"],
    description: "An athletic defender whose elite speed turns recovery runs into a weapon, while tackling, positioning and a useful shot round out his game.",
  },
  "sayem-mohammed-sadi": {
    label: "Buildup Defender",
    traits: ["Passing from defence", "Buildup play", "Positioning"],
    description: "An offensive-minded defender who helps move possession forward and supports attacks, with disciplined positioning needed when he pushes up.",
  },
  "muhammad-affan": {
    label: "Athletic Transition Player",
    traits: ["Speed", "Jumping", "Heading"],
    description: "A fast, athletic player who is useful in transition and can compete in the air with surprising jumping and heading ability.",
  },
  "muhammad-zaidan": {
    label: "Utility Defender",
    traits: ["Defending", "Versatility", "Emergency goalkeeping"],
    description: "A versatile defensive option who can cover multiple roles and even provide emergency goalkeeping when the lineup needs flexibility.",
  },
  "nasibullah": {
    label: "High-Ceiling Contributor",
    traits: ["Overall quality", "Potential", "Bigger role ahead"],
    description: "A strong Mavericks player with the potential to become an important contributor as his role and responsibilities grow.",
  },
  "taha-nakhuda": {
    label: "All-Around Attacker",
    traits: ["Finishing", "Playmaking", "Dribbling"],
    description: "A versatile attacker who can finish, create for teammates or dribble past defenders instead of relying on only one part of his game.",
  },
  "umar-manjra": {
    label: "Reliable Depth Player",
    traits: ["Squad depth", "Useful role", "Room to grow"],
    description: "A useful depth player who can contribute in the right role and has room to show a more dominant trait with additional playing time.",
  },
  "ilyas-salim": {
    label: "Developing Depth Player",
    traits: ["Squad depth", "Role building", "Consistency to grow"],
    description: "A developing squad player who is still working toward more consistent technical play, decision-making and match impact.",
  },
  "muhammad-salim": {
    label: "Intelligent Utility Player",
    traits: ["Soccer IQ", "Versatility", "Backup goalkeeping"],
    description: "An intelligent utility player who can fill different roles and give Amax extra cover as a backup goalkeeper.",
  },
  "adil-mubashir": {
    label: "Tall Counterattacking Finisher",
    traits: ["Finishing", "Speed", "Attacking runs"],
    description: "A tall, fast attacker who is especially dangerous when he gets behind the defense and turns counterattacking runs into chances.",
  },
  "reda-alijalam": {
    label: "Balanced Utility Player",
    traits: ["Balanced game", "Versatility", "Dependability"],
    description: "A balanced player who can fill different situations reliably, even without one overwhelming elite attribute.",
  },
  "ali-razzaq": {
    label: "Balanced Utility Player",
    traits: ["Balanced game", "Versatility", "Dependability"],
    description: "A balanced player whose value comes from filling different roles dependably rather than taking over matches alone.",
  },
  "marwan-ahmad": {
    label: "Power Shooter",
    traits: ["Shooting power", "Attacking involvement", "Positioning"],
    description: "An involved attacking player with real shooting power who becomes more dangerous when he chooses placement over overpowering attempts.",
  },
  "rehan-ahmed-mohammed": {
    label: "Direct Dribbling Attacker",
    traits: ["Speed", "Dribbling", "Ball carrying"],
    description: "A direct attacker who combines speed and dribbling to challenge defenders, carry the ball and create chances in open space.",
  },
};

const LIMITED_SCOUTING_PLAYER_IDS = new Set([
  "zakariya-mohmed-bemat",
  "mohammad-usman",
  "ayub-jan",
  "umair-saiyad",
  "muneeb",
  "zakariya-chhibu",
  "murtaza-syed",
  "sulaim-nakhuda",
  "ahmed-adeeb-kamga",
  "ammar-kazi",
  "maaz-andurrahman",
  "azeez-ur-rehman",
  "ibrahim-kadam",
  "abdullah-hosseinzadah",
  "omar-hicham",
  "mohammad-bilal-noorzai",
  "hassan-muhammad",
  "idrees-nawabi",
  "muhammad-hashim-ali",
  "abidullah-khalil",
  "hasan-hamraz",
  "ahmad-ingar",
  "ayaan-tutla",
  "rafiullah",
  "ali-imran",
  "bayram-loukil",
  "yahya-adil-butt",
  "huzaifa-ahmad-vadia",
  "hammad-shaikh",
  "ahmed-bhaiyat",
  "shafiullah",
  "uzair-sidat",
  "sajadullah-khalil",
  "yousuf-nathani",
  "zaeem-kapil-parakot",
  "muhammad-shah",
  "samiullah-naimat",
  "mohammed-ali-siddiqui",
  "mohammed-rayyan-sayed",
  "m-yahya",
  "mohammad-erfan-noorzai",
  "younes-meraidia",
  "jamal-mujaddidi",
  "mohammed-hammad-syed",
]);

function scoutingStyleFor(profile = {}) {
  if (SCOUTING_PLAYSTYLES[profile.id]) return SCOUTING_PLAYSTYLES[profile.id];
  if (LIMITED_SCOUTING_PLAYER_IDS.has(profile.id)) {
    return {
      label: "Limited Scouting",
      traits: ["More to evaluate", "Role unclear", "2026 report"],
      description: "The 2026 scouting report has limited information for this player. More meaningful minutes will clarify the role, strengths and long-term style.",
    };
  }
  return null;
}

function inferPlayerStyle(profile = {}, careerRows = []) {
  const scoutingStyle = scoutingStyleFor(profile);
  if (scoutingStyle) return scoutingStyle;

  const totals = careerTotals(careerRows);
  const games = Math.max(1, totals.gamesPlayed || 0);
  const goalRate = totals.goals / games;
  const assistRate = totals.assists / games;
  const shotRate = totals.shots / games;
  const winRate = totals.wins / games;
  const position = String(profile.position || "Field").toLowerCase();

  if (position.includes("goal")) {
    return {
      label: "Goalkeeper",
      traits: ["Shot stopper", "Back line voice", "Penalty box presence"],
      description: `${profile.name} plays as a goalkeeper, so the biggest impact is organizing the defense, staying composed under pressure, and giving the team a steady last line.` ,
    };
  }

  if (position.includes("defen")) {
    const extra = totals.goals || totals.assists ? " also adds surprise attacking value when chances open up" : " keeps the game simple and protects space first";
    return {
      label: "Defensive Anchor",
      traits: ["Physical defending", "Team shape", winRate >= 0.55 ? "Winning impact" : "Reliable coverage"],
      description: `${profile.name} profiles as a defense-first player who${extra}. The style is built around positioning, effort, and helping the team stay organized.` ,
    };
  }

  if (goalRate >= 1.5) {
    return {
      label: "Elite Finisher",
      traits: ["High goal rate", "Big scoring threat", shotRate >= 2 ? "Creates shots" : "Efficient chances"],
      description: `${profile.name} plays like a main scoring option. The profile is direct, aggressive in front of goal, and dangerous whenever the team creates space.` ,
    };
  }

  if (goalRate >= 0.8 && totals.goals >= totals.assists) {
    return {
      label: "Goal-First Attacker",
      traits: ["Finishing", "Forward runs", winRate >= 0.55 ? "Helps winning teams" : "Scoring spark"],
      description: `${profile.name} is at the best when attacking the box and looking for goals. The style is simple to understand: find space, get shots, and finish chances.` ,
    };
  }

  if (assistRate > goalRate || totals.assists >= 3) {
    return {
      label: "Creator",
      traits: ["Passing", "Chance creation", "Unselfish play"],
      description: `${profile.name} plays more like a setup player, moving the ball into better areas and helping teammates get cleaner looks at goal.` ,
    };
  }

  if (shotRate >= 2) {
    return {
      label: "High-Activity Player",
      traits: ["Shot volume", "Energy", "Pressure"],
      description: `${profile.name} stays involved and looks to make things happen. The style is active, forward-thinking, and built around putting pressure on the opponent.` ,
    };
  }

  if (totals.gamesPlayed >= 8) {
    return {
      label: "Steady Contributor",
      traits: ["Experience", "Team role", "Consistency"],
      description: `${profile.name} brings a steady role across seasons. The profile is less about one stat and more about being available, competing, and fitting into the team structure.` ,
    };
  }

  return {
    label: "Developing Profile",
    traits: ["More to show", "Role building", "Coming soon"],
    description: `${profile.name} is still building a clearer LSL profile. More matches will show whether the style leans toward scoring, creating, defending, or all-around impact.` ,
  };
}

function isGoalkeeperProfile(profile = {}) {
  return /goal|keeper|goalie|gk/i.test(String(profile.position || ""));
}

function goalkeeperTotals(profile = {}, allData = []) {
  const seenMatches = new Set();
  const result = { games: 0, goalsAgainst: 0, cleanSheets: 0 };

  allData.forEach((data) => {
    const player = computePlayerStats(data, { stage: "all" }).find((row) => row.id === profile.id);
    const teamId = player?.teamId;
    if (!teamId) return;

    lslMatchesForSeason(data).forEach((match) => {
      if (seenMatches.has(match.id) || !match.id) return;
      if ((match.absences || []).includes(profile.id)) return;
      if (match.homeTeamId !== teamId && match.awayTeamId !== teamId) return;
      if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return;

      seenMatches.add(match.id);
      const opponentScore = match.homeTeamId === teamId ? match.awayScore : match.homeScore;
      result.games += 1;
      result.goalsAgainst += Number(opponentScore) || 0;
      if (Number(opponentScore) === 0) result.cleanSheets += 1;
    });
  });

  result.goalsAgainstPerGame = result.games ? result.goalsAgainst / result.games : null;
  result.cleanSheetRate = result.games ? result.cleanSheets / result.games : 0;
  return result;
}

function tierForRate(rate = {}) {
  const value = Number(rate.tierValue);
  if (!Number.isFinite(value)) return "F";

  if (rate.kind === "gaRate") {
    if (value <= 0.75) return "S";
    if (value <= 1.25) return "A";
    if (value <= 1.75) return "B";
    if (value <= 2.25) return "C";
    if (value <= 3) return "D";
    return "F";
  }

  if (rate.kind === "winRate") {
    if (value >= 0.75) return "S";
    if (value >= 0.6) return "A";
    if (value >= 0.45) return "B";
    if (value >= 0.33) return "C";
    if (value > 0) return "D";
    return "F";
  }

  if (rate.kind === "cleanRate") {
    if (value >= 0.65) return "S";
    if (value >= 0.5) return "A";
    if (value >= 0.35) return "B";
    if (value >= 0.2) return "C";
    if (value > 0) return "D";
    return "F";
  }

  if (value >= 1.5) return "S";
  if (value >= 1) return "A";
  if (value >= 0.65) return "B";
  if (value >= 0.4) return "C";
  if (value >= 0.2) return "D";
  return "F";
}

function renderStyleRate(rate) {
  const tier = tierForRate(rate);
  return `<span class="tier-rate tier-${tier.toLowerCase()}"><strong>${escapeHTML(rate.value)}</strong><small>${escapeHTML(rate.label)}</small><em>${tier}-Tier</em></span>`;
}

function renderPlayerStyleCard(profile, careerRows, allData) {
  const style = inferPlayerStyle(profile, careerRows);
  const totals = careerTotals(careerRows);
  const games = Math.max(1, totals.gamesPlayed || 0);
  const goalie = isGoalkeeperProfile(profile);
  const rates = goalie
    ? (() => {
        const goalieTotals = goalkeeperTotals(profile, allData);
        return [
          {
            label: "Goals Against/Game",
            value: goalieTotals.goalsAgainstPerGame === null ? "N/A" : goalieTotals.goalsAgainstPerGame.toFixed(2),
            tierValue: goalieTotals.goalsAgainstPerGame === null ? Number.POSITIVE_INFINITY : goalieTotals.goalsAgainstPerGame,
            kind: "gaRate",
          },
          {
            label: "Clean Sheets",
            value: goalieTotals.cleanSheets,
            tierValue: goalieTotals.cleanSheetRate,
            kind: "cleanRate",
          },
          {
            label: "Win Rate",
            value: `${Math.round((totals.wins / games) * 100)}%`,
            tierValue: totals.wins / games,
            kind: "winRate",
          },
        ];
      })()
    : [
        { label: "Goals/Game", value: (totals.goals / games).toFixed(2), tierValue: totals.goals / games, kind: "rate" },
        { label: "Points/Game", value: (totals.points / games).toFixed(2), tierValue: totals.points / games, kind: "rate" },
        { label: "Win Rate", value: `${Math.round((totals.wins / games) * 100)}%`, tierValue: totals.wins / games, kind: "winRate" },
      ];

  return `
    <article class="official-style-card">
      <div class="official-style-copy">
        <span class="eyebrow">Player Style</span>
        <h2>${escapeHTML(style.label)}</h2>
        <p>${escapeHTML(style.description)}</p>
        <div class="official-style-traits">
          ${style.traits.map((trait) => `<span>${escapeHTML(trait)}</span>`).join("")}
        </div>
      </div>
      <div class="official-style-rates" aria-label="${goalie ? "Goalkeeper" : "Player"} style rates">
        ${rates.map(renderStyleRate).join("")}
      </div>
    </article>
  `;
}
function playoffMatchesForSeason(data = {}) {
  const roundMatches = (round) => {
    const matches = round?.matches;
    return Array.isArray(matches) ? matches : matches && typeof matches === "object" ? [matches] : [];
  };

  if (Array.isArray(data.playoffs?.divisions)) {
    return data.playoffs.divisions.flatMap((division) =>
      (division.rounds || []).flatMap((round) =>
        roundMatches(round).map((match) => ({
          ...match,
          stage: match.stage || "playoffs",
          division: match.division || division.division,
          roundName: round.name,
        }))
      )
    );
  }

  return (data.playoffs?.rounds || []).flatMap((round) =>
    roundMatches(round).map((match) => ({
      ...match,
      stage: match.stage || "playoffs",
      division: match.division || data.playoffs?.division || data.division || "Seniors",
      roundName: round.name,
    }))
  );
}

function lslMatchesForSeason(data = {}) {
  return [
    ...(data.matches || []),
    ...playoffMatchesForSeason(data),
  ];
}

function scoredMatchTimeValue(season, match = {}) {
  const dateValue = match.date ? Date.parse(`${match.date}T00:00:00`) : 0;
  const time = String(match.time || "").match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  let minutes = 0;
  if (time) {
    let hour = Number(time[1]) || 0;
    const minute = Number(time[2]) || 0;
    const period = String(time[3] || "").toUpperCase();
    if (period === "PM" && hour !== 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;
    minutes = hour * 60 + minute;
  }
  return (Number(season) || 0) * 1000000000000 + (Number.isFinite(dateValue) ? dateValue : 0) + minutes * 60000 + (Number(match.week) || 0);
}

function teamNameForMatch(data, teamId, fallback = "Team TBA") {
  return (data.teams || []).find((team) => team.id === teamId)?.name || fallback;
}

function scoredMatchScore(match = {}) {
  if (Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) return `${match.homeScore}-${match.awayScore}`;
  return "Score TBA";
}

function scoredMatchResult(match = {}, teamId = "") {
  const winner = winnerTeamId(match);
  if (!winner && Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore)) return "Draw";
  if (!winner) return "Result TBA";
  return winner === teamId ? "Win" : "Loss";
}

function buildScoredMatches(allData, playerId, aliases) {
  return allData
    .flatMap((data) =>
      lslMatchesForSeason(data).flatMap((match) => {
        const playerScorers = (match.scorers || match.goalscorers || []).filter((event) => eventPlayerId(event, aliases) === playerId);
        if (!playerScorers.length) return [];

        const goals = playerScorers.reduce((sum, event) => sum + eventStatCount(event, "goals"), 0);
        const assists = (match.assists || [])
          .filter((event) => eventPlayerId(event, aliases) === playerId)
          .reduce((sum, event) => sum + eventStatCount(event, "assists"), 0);
        const teamId = playerScorers.find((event) => event?.teamId)?.teamId || match.homeTeamId;
        const opponentId = teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;

        return [
          {
            season: data.year,
            matchId: match.id || "",
            week: match.week || "",
            stage: match.stage || "regular",
            division: match.division || "Seniors",
            label: match.label || match.roundName || "Match",
            roundName: match.roundName || "",
            date: match.date || "",
            time: match.time || "",
            teamId,
            teamName: teamNameForMatch(data, teamId, playerScorers[0]?.teamName || "Team TBA"),
            opponentId,
            opponentName: teamNameForMatch(data, opponentId, teamId === match.homeTeamId ? match.awayTeamName : match.homeTeamName),
            homeTeamName: teamNameForMatch(data, match.homeTeamId, match.homeTeamName),
            awayTeamName: teamNameForMatch(data, match.awayTeamId, match.awayTeamName),
            score: scoredMatchScore(match),
            result: scoredMatchResult(match, teamId),
            goals,
            assists,
            notes: match.notes || (match.note ? [match.note] : []),
            sortValue: scoredMatchTimeValue(data.year, match),
          },
        ];
      })
    )
    .sort((a, b) => b.sortValue - a.sortValue || String(b.label).localeCompare(String(a.label)));
}

function renderScoredMatchSection(allData, playerId, aliases) {
  const matches = buildScoredMatches(allData, playerId, aliases);
  if (!matches.length) {
    return `
      <section class="card player-scored-games-card">
        <div class="section-head compact-head">
          <div>
            <span class="eyebrow">Goal Log</span>
            <h2>Scoring Match Log</h2>
            <p>Scoring-match details will appear here once a goal is listed.</p>
          </div>
        </div>
        ${statusMessage("empty", "No scored matches listed yet.")}
      </section>
    `;
  }

  if (scoredMatchIndex >= matches.length) scoredMatchIndex = matches.length - 1;
  if (scoredMatchIndex < 0) scoredMatchIndex = 0;
  const match = matches[scoredMatchIndex];
  const stageLabel = match.stage === "playoffs" ? (match.roundName || "Playoffs") : `Week ${match.week || "TBA"}`;
  const countText = `${scoredMatchIndex + 1} of ${matches.length}`;

  return `
    <section class="card player-scored-games-card" data-scored-count="${matches.length}">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Goal Log</span>
          <h2>Scoring Match Log</h2>
          <p>Newest scoring game first. Use the buttons to browse every listed game where this player scored.</p>
        </div>
        <span class="pill green">${escapeHTML(countText)}</span>
      </div>
      <article class="scored-game-feature" aria-live="polite">
        <div class="scored-game-main">
          <span class="pill">${escapeHTML(match.season)} | ${escapeHTML(stageLabel)}</span>
          <h3>${escapeHTML(match.homeTeamName)} <span>${escapeHTML(match.score)}</span> ${escapeHTML(match.awayTeamName)}</h3>
          <p>${escapeHTML([formatDate(match.date), match.time, match.division, match.result].filter(Boolean).join(" | "))}</p>
        </div>
        <div class="scored-game-scorebox">
          <span>Goals In Match</span>
          <strong>${escapeHTML(match.goals)}</strong>
          <small>${match.goals === 1 ? "Goal" : "Goals"}${match.assists ? ` | ${match.assists} Assist${match.assists === 1 ? "" : "s"}` : ""}</small>
        </div>
      </article>
      <div class="scored-game-detail-grid">
        <span><strong>${escapeHTML(match.teamName)}</strong><small>Player's Team</small></span>
        <span><strong>${escapeHTML(match.opponentName)}</strong><small>Opponent</small></span>
        <span><strong>${escapeHTML(match.goals)}${match.goals === 1 ? " goal" : " goals"}</strong><small>Goals In Game</small></span>
        <span><strong>${escapeHTML(match.stage === "playoffs" ? "Playoffs" : "Regular Season")}</strong><small>Competition</small></span>
      </div>
      ${
        match.notes.length
          ? `<ul class="scored-game-notes">${match.notes.slice(0, 3).map((note) => `<li>${escapeHTML(note)}</li>`).join("")}</ul>`
          : ""
      }
      <div class="scored-game-actions">
        <button class="button secondary" type="button" data-scored-move="-1"${matches.length < 2 ? " disabled" : ""}>Previous Game</button>
        ${match.matchId ? `<a class="button" href="./game.html?id=${encodeURIComponent(match.matchId)}">Open Match</a>` : `<span class="pill">${escapeHTML(match.roundName || "Match details")}</span>`}
        <button class="button secondary" type="button" data-scored-move="1"${matches.length < 2 ? " disabled" : ""}>Next Game</button>
      </div>
    </section>
  `;
}

function renderProfileHeader(profile, current, ovr, careerRows = []) {
  const avatar = profile.photo
    ? `<img class="official-profile-photo" src="${escapeHTML(profile.photo)}" alt="${escapeHTML(profile.name)}">`
    : `<div class="official-profile-photo placeholder" aria-hidden="true">${escapeHTML(initials(profile.name))}</div>`;
  const birthYear = current?.birthYear || profile.birthYear;
  const birthMonth = current?.birthMonth || profile.birthMonth;
  const jersey = current?.jersey || profile.jersey;
  const latestSeason = careerRows.find((row) => Number(row.year) <= 2026);
  return `
    <section class="official-profile-header">
      ${avatar}
      <div class="official-profile-identity">
        <span class="eyebrow">Player Profile</span>
        <h1>${escapeHTML(profile.name)}</h1>
        <p>${escapeHTML(current?.division || profile.division || "Division TBA")} | ${escapeHTML(current?.position || profile.position || "Position TBA")}</p>
        <p class="official-profile-latest-team">Latest recorded club: <strong>${escapeHTML(latestSeason?.team || "Not recorded")}</strong>${latestSeason ? " <span>| " + escapeHTML(latestSeason.year) + " season</span>" : ""}</p>
        <div class="official-profile-meta" aria-label="Player details">
          <span><small>Jersey</small><strong>${jersey ? `#${escapeHTML(jersey)}` : "Not listed"}</strong></span>
          <span><small>Born</small><strong>${birthYear ? escapeHTML(birthYear) : "Not listed"}</strong></span>
          <span><small>Age</small><strong>${escapeHTML(currentPlayerAge(birthYear, birthMonth))}</strong></span>
        </div>
      </div>
      <div class="official-profile-ovr-card" title="Career OVR: Seniors count 90% and Juniors 10% for players in both divisions. Field players use goals 30%, MVP/Golden Boot awards 10%, games played 5%, wins 25%, and goals per game 30%. Playoff goals and playoff games are excluded from the Goals and Goals Per Game OVR inputs unless the player scores at least 2 playoff goals. Junior-only ratings are 10% lower. Goalkeepers use goals 5%, win rate 40%, games played 15%, goals against 20%, and GAA 35%, then receive a 3% reduction. Emergency backup goalkeepers remain field players unless listed as a primary goalkeeper.">
        <span>OVR</span>
        <strong>${escapeHTML(ovr)}</strong>
      </div>
      <div class="official-profile-actions">
        ${renderFollowButton({ type: "player", id: profile.id, name: profile.name, href: `./player.html?id=${encodeURIComponent(profile.id)}` })}
        <a class="button secondary" href="./my-lsl.html">My LSL</a>
        <a class="button primary" href="./player-card-studio.html?id=${encodeURIComponent(profile.id)}">Create Player Card</a>
        <a class="button secondary" href="./players.html">Back To Stats</a>
      </div>
    </section>
    <nav class="team-profile-nav player-jump-nav" aria-label="Player profile sections" role="tablist">
      ${[
        ["overview", "At a glance"],
        ["career", "Season Stats"],
        ["matchups", "Matchups"],
        ["more", "History & Awards"],
      ]
        .map(
          ([value, label]) =>
            '<button type="button" role="tab" class="' + (value === state.profileSection ? "is-active" : "") + '" data-profile-section="' + value + '" aria-selected="' + (value === state.profileSection ? "true" : "false") + '" aria-controls="player-' + value + '-panel">' + label + '</button>'
        )
        .join("")}
    </nav>
  `;
}

function renderMainStatsRow(total, profile) {
  const position = String(profile.position || "");
  const isGoalkeeper = /goalkeeper|goalie|\bgk\b/i.test(position);
  const isFieldPlayer = !isGoalkeeper || /field|forward|defender|midfielder|striker|winger/i.test(position);
  const winRate = Number(total.gamesPlayed) > 0 ? `${Math.round((Number(total.wins || 0) / total.gamesPlayed) * 100)}%` : "Not recorded";
  const stats = isGoalkeeper && !isFieldPlayer
    ? [
        { label: "Goalie Games", value: total.goalkeeperGames || 0 },
        { label: "Goals Against / Game", value: Number.isFinite(total.goalsAgainstPerGame) ? total.goalsAgainstPerGame.toFixed(2) : "Not recorded" },
        { label: "Clean Sheets", value: Number.isFinite(total.cleanSheets) ? total.cleanSheets : "Not recorded" },
        { label: "Team Win Rate", value: winRate },
      ]
    : [
        { label: "Games Played", value: total.gamesPlayed || 0 },
        { label: "Goals", value: total.goals || 0 },
        ...(isGoalkeeper ? [{ label: "Goals Against / Game", value: Number.isFinite(total.goalsAgainstPerGame) ? total.goalsAgainstPerGame.toFixed(2) : "Not recorded" }] : [{ label: "Goals / Game", value: total.gamesPlayed ? (total.goals / total.gamesPlayed).toFixed(2) : "Not recorded" }]),
        { label: "Wins", value: total.wins || 0 },
      ];

  return `
    <section class="official-main-stats" id="player-overview" aria-label="Main player stats">
      ${stats
        .map(
          (stat) => `
            <article class="official-stat-card">
              <span>${escapeHTML(stat.label)}</span>
              <strong>${escapeHTML(stat.value)}</strong>
            </article>
          `
        )
        .join("")}
    </section>
  `;
}

function seasonsPlayed(careerRows = []) {
  return unique(careerRows.map((row) => row.year)).sort((a, b) => Number(b) - Number(a));
}

function achievementBadgeLabel(value = "") {
  const text = String(value);
  if (/best goalkeeper/i.test(text)) return "Best Goalkeeper";
  if (/golden boot/i.test(text)) return "Golden Boot";
  if (/team mvp/i.test(text)) return "Team MVP";
  if (/\bmvp\b/i.test(text)) return "MVP";
  if (/champion/i.test(text)) return "Champion";
  if (/finalist/i.test(text)) return "Finalist";
  if (/2nd place|runner[- ]?up/i.test(text)) return "Runner-Up";
  if (/3rd place/i.test(text)) return "Third Place";
  if (/record|single-season|single-game|back-to-back/i.test(text)) return "Record Holder";
  return "";
}

function renderAchievementBadges(achievements = [], awards = []) {
  const labels = unique([
    ...achievements.map(achievementBadgeLabel),
    ...awards.map((award) => achievementBadgeLabel(award.category)),
  ].filter(Boolean));
  if (!labels.length) return `<span class="profile-achievement-badge muted">Coming Soon</span>`;
  return labels
    .map((label) => `<span class="profile-achievement-badge ${label.toLowerCase().replace(/[^a-z]+/g, "-")}">${escapeHTML(label)}</span>`)
    .join("");
}

function renderPlayerInfoSection(profile, careerRows, allData) {
  const achievements = unique([...(profile.achievements || []), ...careerRows.flatMap((row) => row.achievements || [])]);
  const seasons = seasonsPlayed(careerRows);
  const awards = getAwards(allData, { season: "All", division: "All" }).filter((award) => award.playerId === profile.id);
  const trophyCount = achievements.filter((achievement) => /champion/i.test(String(achievement))).length;

  return `
    <section class="card official-info-card">
      <div class="official-achievement-badges">
        <div class="official-achievement-heading">
          <span class="eyebrow">Honors & Record Badges</span>
          <span class="profile-trophy-count"><strong>${trophyCount}</strong> ${trophyCount === 1 ? "Trophy" : "Trophies"}</span>
        </div>
        <div class="profile-achievement-badge-list">${renderAchievementBadges(achievements, awards)}</div>
      </div>
      <div class="official-achievements-box">
        <span class="eyebrow">Achievements</span>
        <p>${escapeHTML(achievements.join(", ") || "None listed yet")}</p>
      </div>
      <div class="official-seasons-strip">
        <span>Seasons Played</span>
        <div>
          ${
            seasons.length
              ? seasons.map((season) => `<strong>${escapeHTML(season)}</strong>`).join("")
              : `<strong>TBA</strong>`
          }
        </div>
      </div>
    </section>
  `;
}

function milestoneDateLabel(date, season) {
  return date ? formatDate(date) : `Season ${season || "TBA"}`;
}

function buildPlayerMilestones(allData, playerId, aliases = {}) {
  const playedGames = buildPlayerPlayedGames(allData, playerId, aliases).slice().sort((a, b) => a.sortValue - b.sortValue);
  const scoredGames = buildScoredMatches(allData, playerId, aliases).slice().sort((a, b) => a.sortValue - b.sortValue);
  const milestones = [];
  const addMilestone = (key, title, item, detail) => {
    if (!item) return;
    milestones.push({
      key,
      title,
      date: milestoneDateLabel(item.date, item.season),
      detail,
      sortValue: item.sortValue || Number(item.season) || 0,
    });
  };

  const firstGame = playedGames[0];
  addMilestone("first-game", "First Game", firstGame, firstGame ? `${firstGame.weekLabel} | ${firstGame.teamName} vs ${firstGame.opponentName}` : "");
  addMilestone("fifth-game", "5th Career Game", playedGames[4], playedGames[4] ? `${playedGames[4].weekLabel} | ${playedGames[4].result}` : "");
  addMilestone("tenth-game", "10th Career Game", playedGames[9], playedGames[9] ? `${playedGames[9].weekLabel} | ${playedGames[9].result}` : "");

  const firstGoal = scoredGames[0];
  addMilestone("first-goal", "First Goal", firstGoal, firstGoal ? `${firstGoal.label} | ${firstGoal.teamName}` : "");
  addMilestone("first-two-goal-game", "First 2-Goal Game", scoredGames.find((game) => game.goals >= 2), "A multi-goal performance in one match.");
  addMilestone("first-hat-trick", "First Hat Trick", scoredGames.find((game) => game.goals >= 3), "Three or more goals in one match.");

  allData.forEach((data) => {
    (data.awards?.awards || [])
      .filter((award) => award.category === "Champion Team" && award.teamId)
      .forEach((award) => {
        const team = (data.teams || []).find((candidate) => candidate.id === award.teamId);
        const onRoster = (team?.roster || []).some((player) => eventPlayerId(player, aliases) === playerId);
        if (!onRoster) return;
        const finalMatch = (data.matches || [])
          .filter((match) => match.stage === "playoffs" && [match.homeTeamId, match.awayTeamId].includes(award.teamId) && Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore))
          .sort((a, b) => scoredMatchTimeValue(data.year, b) - scoredMatchTimeValue(data.year, a))[0];
        addMilestone(
          `champion-${data.year}-${award.teamId}`,
          "Playoff Champion",
          { date: finalMatch?.date || "", season: data.year, sortValue: scoredMatchTimeValue(data.year, finalMatch || {}) },
          `${team?.name || award.winner || "Champions"} | ${finalMatch?.roundName || "Championship run"}`
        );
      });
  });

  return milestones.sort((a, b) => a.sortValue - b.sortValue || a.title.localeCompare(b.title));
}

function renderPlayerTimeline(allData, playerId, aliases) {
  const milestones = buildPlayerMilestones(allData, playerId, aliases);
  return `
    <section class="card player-timeline-card" aria-labelledby="player-timeline-title">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Career Timeline</span>
          <h2 id="player-timeline-title">Milestones</h2>
          <p>Scroll across the career to see the moments that shaped this player's LSL story.</p>
        </div>
        <span class="pill green">${milestones.length} milestone${milestones.length === 1 ? "" : "s"}</span>
      </div>
      ${milestones.length ? `
        <div class="player-timeline-scroller" tabindex="0" aria-label="Scrollable player career timeline">
          <ol class="player-timeline-track">
            ${milestones.map((milestone, index) => `
              <li class="player-timeline-item" style="--timeline-order:${index}">
                <span class="player-timeline-dot" aria-hidden="true"></span>
                <span class="eyebrow">${escapeHTML(milestone.date)}</span>
                <h3>${escapeHTML(milestone.title)}</h3>
                <p>${escapeHTML(milestone.detail)}</p>
              </li>
            `).join("")}
          </ol>
        </div>
      ` : statusMessage("empty", "Career milestones will appear after games or awards are recorded.")}
    </section>
  `;
}

function renderPlayerPassport(allData, playerId, profile, aliases) {
  const milestones = buildPlayerMilestones(allData, playerId, aliases);
  const achievements = unique([
    ...(profile.achievements || []),
    ...allData.flatMap((data) => (data.awards?.awards || []).filter((award) => award.playerId === playerId).map((award) => award.category)),
  ]);
  const stamps = [
    { label: "First Appearance", earned: milestones.some((item) => item.key === "first-game") },
    { label: "First Goal", earned: milestones.some((item) => item.key === "first-goal") },
    { label: "Multi-Goal Game", earned: milestones.some((item) => item.key === "first-two-goal-game") },
    { label: "Hat Trick", earned: milestones.some((item) => item.key === "first-hat-trick") },
    { label: "Playoff Champion", earned: milestones.some((item) => item.key.startsWith("champion-")) },
    { label: "Award Winner", earned: achievements.length > 0 },
  ];

  return `
    <section class="card player-passport-card" aria-labelledby="player-passport-title">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">LSL Passport</span>
          <h2 id="player-passport-title">Career Stamps</h2>
          <p>A compact record of the milestones and honors earned across the league.</p>
        </div>
        <strong class="player-passport-count">${stamps.filter((stamp) => stamp.earned).length}/${stamps.length}</strong>
      </div>
      <div class="player-passport-stamps">
        ${stamps.map((stamp) => `<span class="player-passport-stamp${stamp.earned ? " is-earned" : ""}"><strong>${stamp.earned ? "✓" : "·"}</strong>${escapeHTML(stamp.label)}</span>`).join("")}
      </div>
    </section>
  `;
}

function renderNextMatchCard(allData, current) {
  if (!current?.teamId) return "";
  const match = getNextTeamMatch(allData, current.teamId);
  if (!match) return "";
  const data = match.data || allData.find((season) => season.year === match.season) || {};
  const isHome = match.homeTeamId === current.teamId;
  const opponentId = isHome ? match.awayTeamId : match.homeTeamId;
  const opponent = (data.teams || []).find((team) => team.id === opponentId);
  return `
    <section class="card profile-next-match-card next-match-card">
      <span class="eyebrow">Next Match</span>
      <h2>${escapeHTML(isHome ? "vs" : "@")} ${escapeHTML(opponent?.name || "Opponent TBA")}</h2>
      <p>${escapeHTML(current.teamName || "Current team")} | ${escapeHTML(formatDate(match.date))} | ${escapeHTML(match.time || "Time TBA")}</p>
    </section>
  `;
}

function renderCareerSection(career, stageLabel, form) {
  return `
    <section class="card official-career-card" id="player-career">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Career Table</span>
          <h2>${escapeHTML(stageLabel)}</h2>
          <p>Choose a stats type, scan recent form, then read season-by-season totals.</p>
        </div>
      </div>
      <div class="official-filter-body career-filter-body">
        <div class="official-filter-control">
          ${controlSelect("stage", "Stats Type", stageOptions, state.stage)}
        </div>
        <div class="official-last-five-card">
          ${renderFormStrip(form)}
        </div>
      </div>
      ${renderPlayerCareerTable(career)}
    </section>
  `;
}

function seasonProductivitySort(a, b) {
  return (
    (Number(b.points) || 0) - (Number(a.points) || 0) ||
    (Number(b.goals) || 0) - (Number(a.goals) || 0) ||
    (Number(b.assists) || 0) - (Number(a.assists) || 0) ||
    (Number(b.shots) || 0) - (Number(a.shots) || 0) ||
    (Number(b.gamesPlayed) || 0) - (Number(a.gamesPlayed) || 0) ||
    Number(b.year) - Number(a.year)
  );
}

function renderSeasonProductionCard(label, row, tone = "") {
  return `
    <article class="productive-season-panel ${escapeHTML(tone)}">
      <div>
        <span class="eyebrow">${escapeHTML(label)}</span>
        <h3>${escapeHTML(row.year)} | ${escapeHTML(row.team)}</h3>
      </div>
      <div class="productive-season-stats">
        <span><strong>${row.points || 0}</strong><small>PTS</small></span>
        <span><strong>${row.goals || 0}</strong><small>Goals</small></span>
        <span><strong>${row.assists || 0}</strong><small>Assists</small></span>
        <span><strong>${row.shots || 0}</strong><small>Shots</small></span>
        <span><strong>${row.gamesPlayed || 0}</strong><small>Games</small></span>
      </div>
    </article>
  `;
}

function renderSeasonProductionSection(careerRows, stageLabel) {
  const seasons = (careerRows || []).filter((row) => row?.year);
  if (unique(seasons.map((row) => row.year)).length < 2) return "";

  const sorted = [...seasons].sort(seasonProductivitySort);
  const most = sorted[0];
  const least = sorted.at(-1);

  return `
    <section class="card productive-season-card">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Season Comparison</span>
          <h2>Most and Least Productive</h2>
          <p>Based on ${escapeHTML(stageLabel)} points first, then goals, assists, shots, and games.</p>
        </div>
      </div>
      <div class="productive-season-grid">
        ${renderSeasonProductionCard("Most Productive", most, "best")}
        ${renderSeasonProductionCard("Least Productive", least, "low")}
      </div>
    </section>
  `;
}

function renderPlayerDetailSections(allData, playerId, profile) {
  const regular = computeCombinedPlayerStats(allData, { stage: "regular" }).find((player) => player.id === playerId) || {};
  const playoffs = computeCombinedPlayerStats(allData, { stage: "playoffs" }).find((player) => player.id === playerId) || {};
  const careerRows = buildPlayerCareer(allData, playerId, { stage: "all" });
  const bestSeason = [...careerRows].sort((a, b) => b.points - a.points || b.goals - a.goals || b.gamesPlayed - a.gamesPlayed)[0];
  const teamHistory = unique(careerRows.map((row) => `${row.year}: ${row.team}`));
  const achievements = unique([...(profile.achievements || []), ...careerRows.flatMap((row) => row.achievements || [])]);

  return `
    <section class="player-detail-panels" id="player-more">
      <article class="card player-detail-card">
        <div class="player-detail-card-head">
          <span class="eyebrow">Player Summary</span>
        </div>
        ${
          bestSeason
            ? `
              <h3>Best season: ${escapeHTML(bestSeason.year)} | ${escapeHTML(bestSeason.team)}</h3>
              <div class="mini-stat-row">
                <span>${bestSeason.points} pts</span>
                <span>${bestSeason.goals} goals</span>
                <span>${bestSeason.shots} shots</span>
                <span>${bestSeason.assists} assists</span>
                <span>${bestSeason.gamesPlayed} games</span>
              </div>
            `
            : `<p>No season totals found yet.</p>`
        }
      </article>
      <article class="card player-detail-card">
        <div class="player-detail-card-head">
          <span class="eyebrow">Team History</span>
        </div>
        <h3>${escapeHTML(teamHistory.join(" / ") || "Team history TBA")}</h3>
        <div class="mini-stat-row">
          <span>${regular.points || 0} regular pts</span>
          <span>${playoffs.points || 0} playoff pts</span>
          <span>${playoffs.gamesPlayed || 0} playoff games</span>
        </div>
      </article>
      <article class="card player-detail-card">
        <div class="player-detail-card-head">
          <span class="eyebrow">Awards / Notes</span>
        </div>
        <h3>${escapeHTML(achievements.length ? "Listed notes" : "No awards listed yet")}</h3>
        <p>${escapeHTML(achievements.join(", ") || "No awards or notes listed yet.")}</p>
      </article>
    </section>
  `;
}

function vsYearOptions(allData, playerId) {
  const allRows = computePlayerVsTeamStatsBySeason(allData, playerId, { stage: "all" });
  const years = unique(allRows.map((row) => row.year)).sort((a, b) => Number(b) - Number(a));
  return years.map((year) => ({ value: year, label: year }));
}

function meetingBadge(game) {
  const cls = game.result === "W" ? "win" : game.result === "D" ? "draw" : "loss";
  const detailBits = [formatDate(game.date), game.result];
  if (game.goals) detailBits.push(`${game.goals} goal${game.goals === 1 ? "" : "s"}`);
  if (game.assists) detailBits.push(`${game.assists} assist${game.assists === 1 ? "" : "s"}`);
  return `<span class="form-badge mini ${cls}" title="${escapeHTML(detailBits.join(" - "))}">${escapeHTML(game.result)}</span>`;
}

function rosterHasPlayer(team, playerId, aliases = {}) {
  return (team?.roster || []).some((player) => eventPlayerId(player, aliases) === playerId);
}

function playerMatchEventTotal(events, playerId, aliases, key) {
  const matches = (events || []).filter((event) => eventPlayerId(event, aliases) === playerId);
  if (!matches.length) return key === "shots" ? null : 0;
  return matches.reduce((sum, event) => sum + eventStatCount(event, key), 0);
}

function playerPlayedMatchSortValue(season, match = {}) {
  const dateValue = match.date ? Date.parse(`${match.date}T00:00:00`) : 0;
  const weekOrRound = match.stage === "playoffs" ? 1000 : Number(match.week) || 0;
  return (Number(season) || 0) * 1000000000000 + weekOrRound * 1000000000 + (Number.isFinite(dateValue) ? dateValue : 0);
}

function buildPlayerPlayedGames(allData, playerId, aliases = {}) {
  return allData
    .flatMap((data) =>
      lslMatchesForSeason(data).flatMap((match) => {
        if (!Number.isFinite(match.homeScore) || !Number.isFinite(match.awayScore)) return [];
        if (/cancel|postpon|abandon/i.test(`${match.status || ""} ${match.label || ""}`)) return [];

        const homeTeam = (data.teams || []).find((team) => team.id === match.homeTeamId);
        const awayTeam = (data.teams || []).find((team) => team.id === match.awayTeamId);
        const profile = (data.players || []).find((player) => eventPlayerId(player, aliases) === playerId);
        const eligibleTeamId = profile ? playerTeamForMatch(profile, match) : "";
        const beforeDebut = profile?.tradeEffectiveDate && match.date && String(match.date) < String(profile.tradeEffectiveDate);
        const rosterTeamId = beforeDebut
          ? ""
          : eligibleTeamId === match.homeTeamId || eligibleTeamId === match.awayTeamId
          ? eligibleTeamId
          : rosterHasPlayer(homeTeam, playerId, aliases)
            ? match.homeTeamId
            : rosterHasPlayer(awayTeam, playerId, aliases)
              ? match.awayTeamId
              : "";
        const eventTeam = [
          ...(match.scorers || match.goalscorers || []),
          ...(match.assists || []),
          ...(match.shots || []),
        ].find((event) => eventPlayerId(event, aliases) === playerId && event?.teamId);
        const teamId = rosterTeamId || eventTeam?.teamId || "";
        if (!teamId || (match.absences || []).some((absence) => eventPlayerId(absence, aliases) === playerId)) return [];

        const opponentId = teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
        const winner = winnerTeamId(match);
        const result = !winner ? "Draw" : winner === teamId ? "Win" : "Loss";
        const stage = match.stage === "playoffs" ? "Playoffs" : "Regular Season";
        const weekLabel = match.stage === "playoffs" ? match.roundName || "Playoffs" : `Week ${match.week || "TBA"}`;
        const goals = playerMatchEventTotal(match.scorers || match.goalscorers, playerId, aliases, "goals");
        const assists = playerMatchEventTotal(match.assists, playerId, aliases, "assists");
        const shots = playerMatchEventTotal(match.shots, playerId, aliases, "shots");

        return [{
          season: data.year,
          matchId: match.id || "",
          weekLabel,
          stage,
          date: match.date || "",
          time: match.time || "",
          teamId,
          teamName: teamNameForMatch(data, teamId),
          opponentId,
          opponentName: teamNameForMatch(data, opponentId),
          homeTeamName: teamNameForMatch(data, match.homeTeamId, match.homeTeamName),
          awayTeamName: teamNameForMatch(data, match.awayTeamId, match.awayTeamName),
          score: scoredMatchScore(match),
          result,
          goals,
          assists,
          shots,
          notes: match.notes || (match.note ? [match.note] : []),
          sortValue: playerPlayedMatchSortValue(data.year, match),
        }];
      })
    )
    .sort((a, b) => b.sortValue - a.sortValue || String(b.matchId).localeCompare(String(a.matchId)));
}

function renderPlayerGameRow(game) {
  return `
    <article class="player-game-chart-row" role="listitem">
      <div class="player-game-chart-date">
        <span class="pill">${escapeHTML(game.season)}</span>
        <strong>${escapeHTML(game.weekLabel)}</strong>
        <small>${escapeHTML(formatDate(game.date) || "Date TBA")}</small>
        ${game.time ? `<small>${escapeHTML(game.time)}</small>` : ""}
      </div>
      <div class="player-game-chart-match">
        <div class="player-game-chart-teams">
          <span>${escapeHTML(game.homeTeamName)}</span>
          <strong>${escapeHTML(game.score)}</strong>
          <span>${escapeHTML(game.awayTeamName)}</span>
        </div>
        <p><span class="form-badge mini ${game.result === "Win" ? "win" : game.result === "Draw" ? "draw" : "loss"}">${escapeHTML(game.result)}</span> ${escapeHTML(game.teamName)} vs ${escapeHTML(game.opponentName)} | ${escapeHTML(game.stage)}</p>
        ${game.notes?.length ? `<small class="player-game-chart-note">${escapeHTML(game.notes[0])}</small>` : ""}
        ${game.matchId ? `<a class="text-link" href="./game.html?season=${encodeURIComponent(game.season)}&id=${encodeURIComponent(game.matchId)}">Match details</a>` : ""}
      </div>
      <div class="player-game-chart-stats" aria-label="Player match stats">
        <span><strong>${game.goals}</strong><small>Goals</small></span>
        <span><strong>${game.assists}</strong><small>Assists</small></span>
        <span><strong>${game.shots === null ? "N/A" : game.shots}</strong><small>Shots</small></span>
      </div>
    </article>
  `;
}

function renderPlayerGamesChart(allData, playerId, aliases) {
  const games = buildPlayerPlayedGames(allData, playerId, aliases);
  if (!games.length) return statusMessage("empty", "No completed games are listed for this player yet.");

  const gamesBySeason = new Map();
  games.forEach((game) => {
    const season = String(game.season || "Season TBA");
    if (!gamesBySeason.has(season)) gamesBySeason.set(season, []);
    gamesBySeason.get(season).push(game);
  });
  const seasons = [...gamesBySeason.keys()].sort((a, b) => Number(b) - Number(a));

  return `
    <section class="player-games-chart" aria-labelledby="player-games-chart-title">
      <div class="section-head compact-head player-games-chart-head">
        <div>
          <span class="eyebrow">Game Log</span>
          <h2 id="player-games-chart-title">All Games Played</h2>
          <p>Newest matches first. Open a year to view that season's games.</p>
        </div>
        <span class="pill green">${games.length} game${games.length === 1 ? "" : "s"}</span>
      </div>
      <div class="player-game-chart-years">
        ${seasons
          .map(
            (season, index) => `
              <details class="player-game-year"${index === 0 ? " open" : ""}>
                <summary class="player-game-year-toggle">
                  <span>
                    <strong>${escapeHTML(season)}</strong>
                    <small>${gamesBySeason.get(season).length} game${gamesBySeason.get(season).length === 1 ? "" : "s"}</small>
                  </span>
                  <span class="player-game-year-icon" aria-hidden="true"></span>
                </summary>
                <div class="player-game-year-list player-game-chart-list" role="list">
                  ${gamesBySeason.get(season).map(renderPlayerGameRow).join("")}
                </div>
              </details>
            `
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderVsOpponentSection(allData, playerId, viewState, aliases = {}) {
  const allRows = computePlayerVsTeamStatsBySeason(allData, playerId, { stage: "all" });
  const playedGames = buildPlayerPlayedGames(allData, playerId, aliases);
  if (!allRows.length && !playedGames.length) return "";

  const careerByYear = new Map(buildPlayerCareer(allData, playerId, { stage: "all" }).map((row) => [row.year, row]));
  const yearOptions = vsYearOptions(allData, playerId);
  let seasonRows = computePlayerVsTeamStatsBySeason(allData, playerId, { stage: viewState.vsStage });
  const activeYear = viewState.vsYear || yearOptions[0]?.value || "";
  seasonRows = seasonRows.filter((row) => row.year === activeYear);

  return `
    <section class="card vs-opponent-card" id="player-matchups">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Matchups</span>
          <h2>Stats vs Opponent</h2>
          <p>Choose a season and competition to compare this player's record against each opponent.</p>
        </div>
      </div>
      <div class="official-filter-body vs-opponent-filter-body">
        <div class="official-filter-control">
          ${controlSelect("vs-year", "Season", yearOptions, activeYear)}
        </div>
        <div class="official-filter-control">
          ${controlSelect("vs-stage", "Stats Type", vsStageOptions, viewState.vsStage)}
        </div>
      </div>
      ${
        seasonRows.length
          ? seasonRows
              .map(
                (season) => `
                  <div class="vs-opponent-season-info">
                    <span class="eyebrow">${escapeHTML(season.year)}</span>
                    <p class="source-note">${escapeHTML(careerByYear.get(season.year)?.team || "Team TBA")} | ${season.opponents.length} opponent${season.opponents.length === 1 ? "" : "s"}</p>
                  </div>
                  <div class="table-wrap player-career-wrap">
                    <table class="data-table player-career-table vs-opponent-table">
                      <colgroup>
                        <col class="vs-opponent-col-team">
                        <col class="vs-opponent-col-stat">
                        <col class="vs-opponent-col-stat">
                        <col class="vs-opponent-col-stat">
                        <col class="vs-opponent-col-stat">
                      </colgroup>
                      <thead>
                        <tr>
                          <th>Opponent</th>
                          <th class="num">GP</th>
                          <th class="num">W-D-L</th>
                          <th class="num">Goals</th>
                          <th class="num">Assists</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${season.opponents
                          .map(
                            (row) => `
                              <tr>
                                <td><a class="team-name" href="./team.html?id=${encodeURIComponent(row.teamId)}">${escapeHTML(row.teamName)}</a></td>
                                <td class="num">
                                  <span class="vs-gp-value">${row.gp}</span>
                                  ${row.gp > 1 ? `<span class="vs-meetings">${row.games.map((game) => meetingBadge(game)).join("")}</span>` : ""}
                                </td>
                                <td class="num">${row.wins}-${row.draws}-${row.losses}</td>
                                <td class="num">${row.goals}</td>
                                <td class="num">${row.assists}</td>
                              </tr>
                            `
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>
                `
              )
              .join("")
          : statusMessage("empty", "No opponent stats found for the selected season and stats type.")
      }
      ${renderPlayerGamesChart(allData, playerId, aliases)}
    </section>
  `;
}
async function init() {
  root.innerHTML = statusMessage("loading", "Loading player profile...");
  const requestedId = getQueryParam("id");
  const aliases = await loadJSON("./data/shared/player-aliases.json", {});
  const id = aliases[requestedId] || requestedId;
  const allData = await loadAllSeasons();
  const current = getCurrentPlayer(allData, id);
  const profile = computeCombinedPlayerStats(allData).find((player) => player.id === id);

  if (!id || !profile) {
    setDocumentTitle("Player Profile");
    root.innerHTML = `<section class="section-panel">${statusMessage("empty", "Player profile not found. Check the player ID in the URL.")}</section>`;
    return;
  }

  recordRecentlyViewed({ type: "player", id: profile.id, name: profile.name, href: `./player.html?id=${encodeURIComponent(profile.id)}` });

  function render() {
    const total = computeCombinedPlayerStats(allData, { stage: state.stage }).find((player) => player.id === id) || profile;
    const career = buildPlayerCareer(allData, id, { stage: state.stage }).map((row) => ({
      ...row,
      birthYear: row.birthYear || profile.birthYear || "",
    }));
    const careerAll = buildPlayerCareer(allData, id, { stage: "all" });
    const stageLabel = stageOptions.find((option) => option.value === state.stage)?.label || "All Games";
    const ovr = playerOVR(profile, computeCombinedPlayerStats(allData, { stage: "all" }));
    const form = calculatePlayerForm(allData, id, { stage: state.stage });

    setDocumentTitle(profile.name);
    root.innerHTML = `
      <section class="official-player-profile">
        ${renderProfileHeader(profile, current, ovr, careerAll)}
        ${renderPlayerStyleCard(profile, careerAll, allData)}

        <section class="player-profile-panel" id="player-overview-panel" data-profile-panel="overview" role="tabpanel" aria-label="At a glance"${state.profileSection !== "overview" ? " hidden" : ""}>
          ${renderMainStatsRow(total, profile)}
          ${renderPlayerInfoSection(profile, careerAll, allData)}
          ${renderPlayerTimeline(allData, id, aliases)}
        </section>

        <section class="player-profile-panel" id="player-career-panel" data-profile-panel="career" role="tabpanel" aria-label="Season Stats"${state.profileSection !== "career" ? " hidden" : ""}>
          ${renderCareerSection(career, stageLabel, form)}
          ${renderSeasonProductionSection(career, stageLabel)}
          ${renderNextMatchCard(allData, current)}
          ${renderScoredMatchSection(allData, id, aliases)}
        </section>

        <section class="player-profile-panel" id="player-matchups-panel" data-profile-panel="matchups" role="tabpanel" aria-label="Matchups"${state.profileSection !== "matchups" ? " hidden" : ""}>
          ${renderVsOpponentSection(allData, id, state, aliases)}
        </section>

        <section class="player-profile-panel" id="player-more-panel" data-profile-panel="more" role="tabpanel" aria-label="History and Awards"${state.profileSection !== "more" ? " hidden" : ""}>
          ${renderPlayerPassport(allData, id, profile, aliases)}
          ${renderInterMadrasahSection(allData, id, aliases)}
          ${renderPlayerDetailSections(allData, id, profile)}
        </section>
      </section>
    `;
    bindUserCollectionControls(root);

    document.querySelectorAll(".official-profile-photo:not(.placeholder)").forEach((photo) => {
      photo.addEventListener("error", () => {
        const fallback = document.createElement("div");
        fallback.className = "official-profile-photo placeholder";
        fallback.setAttribute("aria-hidden", "true");
        fallback.textContent = initials(profile.name);
        photo.replaceWith(fallback);
      }, { once: true });
    });

    document.querySelectorAll("[data-profile-section]").forEach((button) => {
      button.addEventListener("click", () => {
        state.profileSection = button.dataset.profileSection || "overview";
        render();
        document.querySelectorAll("[data-profile-section]").forEach((candidate) => {
          if (candidate.dataset.profileSection === state.profileSection) candidate.focus({ preventScroll: true });
        });
      });
    });

    document.getElementById("stage").addEventListener("change", (event) => {
      state.stage = event.target.value;
      render();
    });

    document.getElementById("vs-year")?.addEventListener("change", (event) => {
      state.vsYear = event.target.value;
      render();
    });

    document.getElementById("vs-stage")?.addEventListener("change", (event) => {
      state.vsStage = event.target.value;
      render();
    });

    document.querySelectorAll("[data-scored-move]").forEach((button) => {
      button.addEventListener("click", () => {
        const count = Number(document.querySelector("[data-scored-count]")?.dataset.scoredCount) || 0;
        if (count < 2) return;
        scoredMatchIndex = (scoredMatchIndex + Number(button.dataset.scoredMove || 0) + count) % count;
        render();
      });
    });
  }

  render();
}

init().catch((error) => {
  console.error("Could not load player profile", error);
  root.innerHTML = `<section class="section-panel">${statusMessage("error", "Player profile could not be loaded. Please try again.")}</section>`;
});


