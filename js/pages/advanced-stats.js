import { loadSeasonData } from "../core/dataLoader.js?v=202701020314";
import { calculateStandings, computePlayerStats, isCompletedMatch, winnerTeamId } from "../core/leagueEngine.js?v=202701020314";
import { setupLayout } from "../core/layout.js?v=202701020314";
import { SITE } from "../core/config.js?v=202701020314";
import { controlSelect, escapeHTML, formatPercent, initials, setDocumentTitle, statusMessage, teamProfileHref } from "../core/utils.js?v=202701020314";

setupLayout("advanced-stats.html");
setDocumentTitle("Advanced Stats");

const root = document.getElementById("page-root");
const state = {
  season: SITE.defaultSeason,
  division: "Seniors",
  week: "all",
};

const TIERS = [
  { key: "top", label: "Top" },
  { key: "mid", label: "Middle" },
  { key: "lower", label: "Lower" },
];

function pct(value, max) {
  if (!max) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

function teamLogo(team = {}) {
  const style = team.logoBg ? ` style="--logo-bg: ${escapeHTML(team.logoBg)}"` : "";
  if (team.logo) {
    return `<img class="team-logo small" src="${escapeHTML(team.logo)}" alt="${escapeHTML(team.name)} logo"${style}>`;
  }
  return `<span class="team-mark small"${style}>${escapeHTML(initials(team.name || "LSL", 3))}</span>`;
}

function completedMatches(data) {
  return (data.matches || [])
    .filter((match) => match.division === state.division && match.stage === "regular")
    .filter(isCompletedMatch);
}

function weeks(data) {
  const values = [...new Set(completedMatches(data)
    .map((match) => Number(match.week))
    .filter(Number.isFinite))].sort((a, b) => a - b);
  return [{ value: "all", label: "All weeks" }, ...values.map((week) => ({ value: week, label: `Through Week ${week}` }))];
}

function tierForRank(index, count) {
  // Keep the existing Seniors groups. Four-team Juniors use first, middle two, last.
  if (count === 4) return ["top", "mid", "mid", "lower"][index];
  return index < 3 ? "top" : index < 5 ? "mid" : "lower";
}

function buildAnalytics(data) {
  const standings = calculateStandings(data, { division: state.division, upToWeek: state.week });
  const matches = completedMatches(data).filter((match) => state.week === "all" || Number(match.week) <= Number(state.week));
  const rows = standings.map((row, index) => ({
    ...row,
    tier: tierForRank(index, standings.length),
    pointsByTier: { top: 0, mid: 0, lower: 0 },
  }));
  const rowMap = new Map(rows.map((row) => [row.teamId, row]));

  matches.forEach((match) => {
    const winner = winnerTeamId(match);
    const home = rowMap.get(match.homeTeamId);
    const away = rowMap.get(match.awayTeamId);
    if (!home || !away) return;

    home.pointsByTier[away.tier] += winner === home.teamId ? 3 : winner ? 0 : 1;
    away.pointsByTier[home.tier] += winner === away.teamId ? 3 : winner ? 0 : 1;
  });

  rows.forEach((row) => {
    const scoredGames = row.gp - row.pendingScores;
    row.gfPerGame = scoredGames ? row.gf / scoredGames : null;
    row.gaPerGame = scoredGames ? row.ga / scoredGames : null;
    row.winPct = row.gp ? (row.w / row.gp) * 100 : 0;
  });

  return { rows, matches };
}

function renderHighlights(rows) {
  const leader = rows[0];
  const scored = rows.filter((row) => row.gp > row.pendingScores);
  const attack = [...scored].sort((a, b) => b.gf - a.gf)[0];
  const defense = [...scored].sort((a, b) => a.ga - b.ga)[0];
  const combined = [...scored].sort((a, b) => b.gf + b.ga - a.gf - a.ga)[0];
  const highlights = [
    ["League leader", leader, `${leader.pts} pts | ${leader.w}-${leader.d}-${leader.l}`],
    ["Most goals", attack, `${attack?.gf} GF`],
    ["Best defense", defense, `${defense?.ga} GA`],
    ["Combined goals", combined, combined && `${combined.gf + combined.ga} total`],
  ];
  return `<div class="advanced-quick-grid">${highlights.map(([label, row, value]) => `
    <article>
      <span>${label}</span>
      <strong>${escapeHTML(row?.team.name || "Not recorded")}</strong>
      <small>${row ? value : ""}</small>
    </article>`).join("")}</div>`;
}

function renderOverview(data, divisions, rows, count) {
  return `
    <section class="section-panel advanced-hero-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">${escapeHTML(state.season)} ${escapeHTML(state.division)} | Regular season</span>
          <h1>Advanced Stats</h1>
        </div>
        <span class="pill green">${count} ${count === 1 ? "match" : "matches"}</span>
      </div>
      <div class="advanced-controls">
        ${controlSelect("season", "Season", SITE.seasons.map((season) => ({ value: season, label: season })), state.season)}
        ${controlSelect("division", "Division", divisions.map((value) => ({ value, label: value })), state.division)}
        ${controlSelect("week", "Week", weeks(data), state.week)}
      </div>
      ${count && rows.length ? renderHighlights(rows) : statusMessage("empty", "No completed regular-season games for this selection.")}
    </section>
  `;
}

function renderPointsBreakdown(rows) {
  return `
    <article class="advanced-chart-card">
      <div class="advanced-chart-head">
        <span>Points Breakdown</span>
        <h3>Points by opponent group</h3>
      </div>
      <div class="advanced-stack-list">
        ${rows
          .map((row) => {
            const total = Math.max(1, TIERS.reduce((sum, tier) => sum + row.pointsByTier[tier.key], 0));
            return `
              <div class="advanced-stack-row">
                <strong>${escapeHTML(row.team.name)}</strong>
                <div class="advanced-stack-bar">
                  ${TIERS.map((tier) => `<span class="${tier.key}" style="width:${pct(row.pointsByTier[tier.key], total)}%" title="${tier.label}: ${row.pointsByTier[tier.key]} pts"></span>`).join("")}
                </div>
                <small>${TIERS.map((tier) => `${tier.label}: ${row.pointsByTier[tier.key]}`).join(" | ")}</small>
              </div>
            `;
          })
          .join("")}
      </div>
    </article>
  `;
}

function renderScoringRates(rows, matches) {
  const shutouts = computeShutoutCounts(matches, rows);
  const ranked = [...rows].sort((a, b) => b.gfPerGame - a.gfPerGame || a.gaPerGame - b.gaPerGame);
  return `
    <article class="advanced-chart-card wide">
      <div class="advanced-chart-head">
        <span>Scoring Rates</span>
        <h3>Goals For / Against Per Game</h3>
      </div>
      <div class="table-wrap mobile-card-table-wrap">
        <table class="data-table mobile-card-table advanced-table">
          <thead>
            <tr>
              <th>Team</th>
              <th class="num">GF</th>
              <th class="num">GA</th>
              <th class="num">GF/G</th>
              <th class="num">GA/G</th>
              <th class="num">Shutouts</th>
            </tr>
          </thead>
          <tbody>
            ${ranked
              .map(
                (row) => `
                  <tr>
                    <td data-label="Team">${escapeHTML(row.team.name)}</td>
                    <td class="num" data-label="GF">${row.gf}</td>
                    <td class="num" data-label="GA">${row.ga}</td>
                    <td class="num" data-label="GF/G">${row.gfPerGame?.toFixed(2) ?? "N/A"}</td>
                    <td class="num" data-label="GA/G">${row.gaPerGame?.toFixed(2) ?? "N/A"}</td>
                    <td class="num" data-label="Shutouts">${shutouts.get(row.teamId) || 0}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </article>
  `;
}

function renderTopScorers(data) {
  const players = computePlayerStats(data, { stage: "regular" })
    .filter((player) => player.division === state.division)
    .filter((player) => player.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 8);
  if (!players.length) return "";
  const max = Math.max(1, ...players.map((player) => player.goals));
  return `
    <article class="advanced-chart-card wide">
      <div class="advanced-chart-head">
        <span>Individual Leaders</span>
        <h3>Top scorers</h3>
      </div>
      <div class="advanced-stack-list">
        ${players
          .map(
            (player) => `
              <div class="advanced-stack-row">
                <strong><a class="team-name" href="./player.html?id=${escapeHTML(player.id)}">${escapeHTML(player.name)}</a></strong>
                <div class="advanced-stack-bar">
                  <span class="top" style="width:${pct(player.goals, max)}%"></span>
                </div>
                <small>${player.goals} ${player.goals === 1 ? "goal" : "goals"}${player.assists ? ` | ${player.assists} ${player.assists === 1 ? "assist" : "assists"}` : ""} | ${escapeHTML(player.teamName || "Team TBA")}</small>
              </div>
            `
          )
          .join("")}
      </div>
    </article>
  `;
}

function computeShutoutCounts(matches, rows) {
  const counts = new Map(rows.map((row) => [row.teamId, 0]));
  matches.forEach((match) => {
    if (match.awayScore === 0 && counts.has(match.homeTeamId)) counts.set(match.homeTeamId, counts.get(match.homeTeamId) + 1);
    if (match.homeScore === 0 && counts.has(match.awayTeamId)) counts.set(match.awayTeamId, counts.get(match.awayTeamId) + 1);
  });
  return counts;
}

function renderCleanSheets(matches, rows) {
  const counts = computeShutoutCounts(matches, rows);
  const ranked = rows
    .map((row) => ({ row, cleanSheets: counts.get(row.teamId) || 0 }))
    .filter((entry) => entry.cleanSheets > 0)
    .sort((a, b) => b.cleanSheets - a.cleanSheets);
  if (!ranked.length) return "";
  const max = Math.max(1, ...ranked.map((entry) => entry.cleanSheets));
  return `
    <article class="advanced-chart-card">
      <div class="advanced-chart-head">
        <span>Defense</span>
        <h3>Clean sheets</h3>
      </div>
      <div class="advanced-stack-list">
        ${ranked
          .map(
            ({ row, cleanSheets }) => `
              <div class="advanced-stack-row">
                <strong>${escapeHTML(row.team.name)}</strong>
                <div class="advanced-stack-bar">
                  <span class="top" style="width:${pct(cleanSheets, max)}%"></span>
                </div>
                <small>${cleanSheets} shutout${cleanSheets === 1 ? "" : "s"}</small>
              </div>
            `
          )
          .join("")}
      </div>
    </article>
  `;
}

function renderPointsRace(matches, rows) {
  const weekList = [...new Set(matches.map((match) => Number(match.week)).filter(Number.isFinite))].sort((a, b) => a - b);
  if (weekList.length < 2) return "";
  const topRows = rows.slice(0, 6);
  const cumulative = new Map(topRows.map((row) => [row.teamId, 0]));
  const series = new Map(topRows.map((row) => [row.teamId, []]));

  weekList.forEach((week) => {
    matches
      .filter((match) => Number(match.week) === week)
      .forEach((match) => {
        const winner = winnerTeamId(match);
        [match.homeTeamId, match.awayTeamId].forEach((teamId) => {
          if (!cumulative.has(teamId)) return;
          if (!winner) cumulative.set(teamId, cumulative.get(teamId) + 1);
          else if (winner === teamId) cumulative.set(teamId, cumulative.get(teamId) + 3);
        });
      });
    topRows.forEach((row) => series.get(row.teamId).push(cumulative.get(row.teamId)));
  });

  const maxPts = Math.max(1, ...[...series.values()].flat());
  const innerLeft = 60;
  const innerRight = 520;
  const xFor = (index) => innerLeft + (index * (innerRight - innerLeft)) / (weekList.length - 1);
  const yFor = (value) => 230 - pct(value, maxPts) * 1.9;

  return `
    <article class="advanced-chart-card wide">
      <div class="advanced-chart-head">
        <span>Season Trend</span>
        <h3>Points by week</h3>
      </div>
      <svg class="advanced-line-chart" viewBox="0 0 560 260" role="img" aria-label="Cumulative points by week for the top teams">
        <line x1="${innerLeft}" y1="230" x2="${innerRight}" y2="230"></line>
        <line x1="${innerLeft}" y1="30" x2="${innerLeft}" y2="230"></line>
        ${[...new Set([0, Math.ceil(maxPts / 2), maxPts])].map((value) => `<text x="31" y="${yFor(value) + 6}">${value}</text>`).join("")}
        ${weekList.map((week, index) => `<text x="${xFor(index)}" y="250">W${week}</text>`).join("")}
        ${topRows
          .map((row, index) => {
            const points = series.get(row.teamId).map((value, i) => `${xFor(i)},${yFor(value)}`).join(" ");
            return `<polyline class="line-${index}" points="${points}"></polyline>`;
          })
          .join("")}
      </svg>
      <div class="advanced-chart-legend">
        ${topRows.map((row, index) => `<span class="line-${index}">${escapeHTML(row.team.name)}</span>`).join("")}
      </div>
    </article>
  `;
}

function renderBiggestWins(matches, teamsById) {
  const decided = matches
    .filter((match) => match.homeScore !== match.awayScore)
    .map((match) => {
      const winner = match.homeScore > match.awayScore ? match.homeTeamId : match.awayTeamId;
      const loser = winner === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
      const winnerScore = Math.max(match.homeScore, match.awayScore);
      const loserScore = Math.min(match.homeScore, match.awayScore);
      return { match, winner, loser, margin: winnerScore - loserScore, winnerScore, loserScore };
    })
    .sort((a, b) => b.margin - a.margin)
    .slice(0, 6);
  if (!decided.length) return "";
  return `
    <article class="advanced-chart-card wide">
      <div class="advanced-chart-head">
        <span>Results</span>
        <h3>Largest winning margins</h3>
      </div>
      <div class="table-wrap mobile-card-table-wrap">
        <table class="data-table mobile-card-table advanced-table">
          <thead>
            <tr>
              <th>Week</th>
              <th>Winner</th>
              <th>Opponent</th>
              <th class="num">Score</th>
              <th class="num">Margin</th>
            </tr>
          </thead>
          <tbody>
            ${decided
              .map(
                ({ match, winner, loser, margin, winnerScore, loserScore }) => `
                  <tr>
                    <td data-label="Week">${escapeHTML(match.week ?? "-")}</td>
                    <td data-label="Winner">${escapeHTML(teamsById.get(winner)?.name || "Team")}</td>
                    <td data-label="Opponent">${escapeHTML(teamsById.get(loser)?.name || "Team")}</td>
                    <td class="num" data-label="Score">${winnerScore}-${loserScore}</td>
                    <td class="num" data-label="Margin">+${margin}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </article>
  `;
}

function renderTeamTable(rows) {
  if (!rows.length) return "";
  return `
    <section class="section-panel advanced-table-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Team Snapshot</span>
          <h2>${escapeHTML(state.season)} Advanced Team Table</h2>
          <p>Ranked by points, wins, then goal difference.</p>
        </div>
      </div>
      <div class="table-wrap mobile-card-table-wrap">
        <table class="data-table mobile-card-table advanced-table">
          <thead>
            <tr>
              <th>Team</th>
              <th class="num">GP</th>
              <th class="num">W</th>
              <th class="num">D</th>
              <th class="num">L</th>
              <th class="num">PTS</th>
              <th class="num">GF</th>
              <th class="num">GA</th>
              <th class="num">GD</th>
              <th class="num">Win %</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr>
                    <td data-label="Team">
                      <div class="team-cell">
                        ${teamLogo(row.team)}
                        <div>
                          <a class="team-name" href="${escapeHTML(teamProfileHref(row.teamId, state.season))}">${escapeHTML(row.team.name)}</a>
                          <small>${escapeHTML(TIERS.find((tier) => tier.key === row.tier)?.label || "Tier")}</small>
                        </div>
                      </div>
                    </td>
                    <td class="num" data-label="GP">${row.gp}</td>
                    <td class="num" data-label="W">${row.w}</td>
                    <td class="num" data-label="D">${row.d}</td>
                    <td class="num" data-label="L">${row.l}</td>
                    <td class="num" data-label="PTS">${row.pts}</td>
                    <td class="num" data-label="GF">${row.gf}</td>
                    <td class="num" data-label="GA">${row.ga}</td>
                    <td class="num" data-label="GD">${row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td class="num" data-label="Win %">${formatPercent(row.winPct)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function render(data) {
  const divisions = SITE.divisions.filter((division) => data.teams.some((team) => team.division === division));
  if (!divisions.length) divisions.push(SITE.divisions[0]);
  if (!divisions.includes(state.division)) state.division = divisions[0];
  const { rows, matches } = buildAnalytics(data);
  const scored = matches.filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore));
  root.innerHTML = `
    ${renderOverview(data, divisions, rows, matches.length)}
    ${matches.length ? `
    <section class="section-panel advanced-chart-panel">
      <div class="section-head">
        <h2>Team and player performance</h2>
      </div>
      <div class="advanced-chart-grid">
        ${renderPointsBreakdown(rows)}
        ${renderCleanSheets(scored, rows)}
        ${renderScoringRates(rows, scored)}
        ${renderPointsRace(matches, rows)}
        ${renderBiggestWins(scored, new Map(rows.map((row) => [row.teamId, row.team])))}
        ${renderTopScorers({ ...data, matches })}
      </div>
    </section>
    ${renderTeamTable(rows)}` : ""}
  `;

  document.getElementById("division").disabled = divisions.length < 2;
  document.getElementById("week").disabled = !matches.length;
  ["season", "division", "week"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", async (event) => {
      state[id] = event.target.value;
      if (id !== "week") state.week = "all";
      if (id === "season") await init();
      else render(data);
      document.getElementById(id)?.focus({ preventScroll: true });
    });
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading advanced stats...");
  try {
    render(await loadSeasonData(state.season));
  } catch (error) {
    console.error(error);
    root.innerHTML = statusMessage("error", "Advanced stats are coming soon.");
  }
}

init();


