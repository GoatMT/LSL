import { setupLayout } from "../core/layout.js?v=202701020314";
import { SITE } from "../core/config.js?v=202701020314";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020314";
import { calculateStandings, computePlayerStats, getAwards, isCompletedMatch } from "../core/leagueEngine.js?v=202701020314";
import { controlSelect, escapeHTML, initials, setDocumentTitle, statusMessage, teamProfileHref } from "../core/utils.js?v=202701020314";
import { renderHomeOnThisWeek } from "../features/homeSpotlights.js?v=202701020314";
import { EXPECTED_LEAGUE_DATES } from "../core/seasonDates.js?v=202701020314";
import { renderCombineCountdown, startCountdown } from "../features/combineCountdown.js?v=202701020314";

function playerHref(playerId = "") {
  return playerId ? `./player.html?id=${encodeURIComponent(playerId)}` : "./players.html";
}

const HOME_LEADER_TYPES = [
  { key: "goals", label: "Goals", valueKey: "goals", valueLabel: "Goals" },
  { key: "goalies", label: "Goalies", valueKey: "wins", valueLabel: "Wins" },
  { key: "rookies", label: "Rookies", valueKey: "goals", valueLabel: "Goals" },
];

const homeLeaderState = {
  year: "2026",
  division: "Seniors",
  teamId: "All",
  stage: "all",
  stat: "goals",
};

function homeLeaderRank(rows, index, key) {
  if (index === 0) return 1;
  return rows[index - 1][key] === rows[index][key] ? homeLeaderRank(rows, index - 1, key) : index + 1;
}

function isGoalkeeper(player = {}) {
  return /goal\s*keeper|goalie|\bgk\b/i.test(String(player.position || ""));
}

function homeLeaderValue(player, type) {
  return Number(player[type.valueKey || type.key]) || 0;
}

function homeLeaderSecondary(player, type) {
  if (type.key === "goalies" && Number.isFinite(player.goalsAgainstPerGame)) return `GAA ${player.goalsAgainstPerGame.toFixed(2)}`;
  return "";
}

function goalieGaa(player) {
  return Number.isFinite(player.goalsAgainstPerGame) ? player.goalsAgainstPerGame : Infinity;
}

function renderHomeLeaderFeature(data, type, player, active = false) {
  return `
    <a
      class="home-leader-feature"
      href="${escapeHTML(playerHref(player.id))}"
      data-home-leader-feature="${escapeHTML(player.id)}"
      aria-label="Open ${escapeHTML(player.name)} player profile"
      ${active ? "" : "hidden"}
    >
      <div class="home-leader-avatar" aria-hidden="true">${player.photo ? `<img src="${escapeHTML(player.photo)}" alt="" loading="lazy" decoding="async">` : escapeHTML(initials(player.name))}</div>
      <div class="home-leader-feature-copy">
        <span>${escapeHTML(data.year)} ${escapeHTML(type.label)} Leader</span>
        <strong>${escapeHTML(player.name)}</strong>
        <small>${escapeHTML(player.teamName || "Team not listed")} | ${escapeHTML(player.division || "Seniors")}</small>
      </div>
      <div class="home-leader-total">
        <span>${escapeHTML(type.valueLabel || type.label)}</span>
        <strong>${homeLeaderValue(player, type)}</strong>
        ${homeLeaderSecondary(player, type) ? `<small>${escapeHTML(homeLeaderSecondary(player, type))}</small>` : ""}
      </div>
    </a>
  `;
}

function teamContributionRows(data, teamId, stage = "regular") {
  const players = new Map(computePlayerStats(data, { stage }).map((player) => [player.id, player]));
  const teams = new Map((data.teams || []).map((team) => [team.id, team]));
  const rows = new Map();
  const entryTeamId = (entry = {}) => entry.teamId || players.get(entry.playerId)?.teamId || "";
  const ensureRow = (entry = {}) => {
    if (!entry.playerId) return null;
    const base = players.get(entry.playerId) || {};
    const team = teams.get(teamId) || {};
    const existing = rows.get(entry.playerId) || {
      ...base,
      id: entry.playerId,
      name: base.name || entry.name || "Player",
      teamId,
      teamName: team.name || base.teamName || "Team",
      division: team.division || base.division || "Seniors",
      goals: 0,
      assists: 0,
      points: 0,
    };
    rows.set(entry.playerId, existing);
    return existing;
  };

  (data.matches || [])
    .filter((match) => (stage === "all" ? match.stage === "regular" || match.stage === "playoffs" : match.stage === stage))
    .filter((match) => isCompletedMatch(match))
    .forEach((match) => {
      (match.scorers || [])
        .filter((scorer) => entryTeamId(scorer) === teamId)
        .forEach((scorer) => {
          const row = ensureRow(scorer);
          if (!row) return;
          row.goals += Number(scorer.goals) || 0;
          row.points = row.goals + row.assists;
        });
      (match.assists || [])
        .filter((assist) => entryTeamId(assist) === teamId)
        .forEach((assist) => {
          const row = ensureRow(assist);
          if (!row) return;
          row.assists += Number(assist.assists) || 0;
          row.points = row.goals + row.assists;
        });
    });

  return [...rows.values()];
}

export function homeLeaderRows(data, type, allData = []) {
  const selectedTeamId = homeLeaderState.teamId;
  const selectedDivision = homeLeaderState.division;
  const selectedStage = homeLeaderState.stage;
  let rows = type.key === "goals"
    ? selectedTeamId === "All"
      ? computePlayerStats(data, { stage: selectedStage }).filter((player) => player.gamesPlayed > 0)
      : teamContributionRows(data, selectedTeamId, selectedStage)
    : computePlayerStats(data, { stage: selectedStage }).filter((player) => player.gamesPlayed > 0);

  if (type.key === "goalies") rows = rows.filter(isGoalkeeper);
  if (type.key === "rookies") {
    const earlierYears = allData.filter((season) => Number(season.year) < Number(data.year));
    const previouslyPlayed = new Set(
      earlierYears.flatMap((season) => computePlayerStats(season, { stage: "all" }))
        .filter((player) => player.gamesPlayed > 0)
        .map((player) => player.id)
    );
    rows = rows.filter((player) => !previouslyPlayed.has(player.id));
  }
  if (selectedTeamId !== "All" && type.key !== "goals") rows = rows.filter((player) => player.teamId === selectedTeamId);

  return rows
    .filter((player) => selectedDivision === "All" || player.division === selectedDivision)
    .filter((player) => ["goalies", "rookies"].includes(type.key) || homeLeaderValue(player, type) > 0)
    .sort((a, b) =>
      homeLeaderValue(b, type) - homeLeaderValue(a, type) ||
      (type.key === "goalies" ? goalieGaa(a) - goalieGaa(b) : 0) ||
      (type.key === "rookies" ? b.gamesPlayed - a.gamesPlayed : 0) ||
      b.points - a.points ||
      b.goals - a.goals ||
      b.assists - a.assists ||
      b.wins - a.wins ||
      a.name.localeCompare(b.name)
    )
    .slice(0, 10);
}

function renderHomeLeaderView(data, type, allData = [], active = false) {
  const panelId = `home-leader-panel-${type.key}`;
  const selectedTeamId = homeLeaderState.teamId;
  const selectedTeam = (data.teams || []).find((team) => team.id === selectedTeamId);
  const divisionLabel = homeLeaderState.division === "All" ? "all divisions" : homeLeaderState.division;
  const scopeLabel = selectedTeam?.name || `${divisionLabel} teams`;
  const rows = homeLeaderRows(data, type, allData);

  if (!rows.length) {
    return `<div class="home-leader-view" id="${panelId}" role="tabpanel" aria-labelledby="home-leader-tab-${type.key}" tabindex="0" data-home-leader-panel="${type.key}"${active ? "" : " hidden"}>${statusMessage("empty", `No ${type.label.toLowerCase()} are listed for ${scopeLabel} yet.`)}</div>`;
  }

  return `
    <div class="home-leader-view" id="${panelId}" role="tabpanel" aria-labelledby="home-leader-tab-${type.key}" tabindex="0" data-home-leader-panel="${type.key}"${active ? "" : " hidden"}>
      <div class="home-leader-feature-stack">
        ${rows.map((player, index) => renderHomeLeaderFeature(data, type, player, index === 0)).join("")}
      </div>
      <div class="home-leader-list" aria-label="Top ${escapeHTML(type.label.toLowerCase())} leaders">
        ${rows
          .map(
            (player, index) => `
              <button
                class="home-leader-row${index === 0 ? " active" : ""}"
                type="button"
                data-home-leader-player="${escapeHTML(player.id)}"
                aria-pressed="${index === 0}"
              >
                <span class="home-leader-row-rank">${homeLeaderRank(rows, index, type.valueKey || type.key)}.</span>
                <span class="home-leader-row-name">
                  <span>${escapeHTML(player.name)}</span>
                  <small>${escapeHTML(player.teamName || player.division || "LSL")}</small>
                </span>
                <span class="home-leader-row-metric">
                  <strong>${homeLeaderValue(player, type)}</strong>
                  ${homeLeaderSecondary(player, type) ? `<small>${escapeHTML(homeLeaderSecondary(player, type))}</small>` : ""}
                </span>
              </button>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

function normalizeHomeLeaderState(allData = []) {
  const years = allData.map((season) => season.year);
  if (!years.includes(homeLeaderState.year)) {
    homeLeaderState.year = years.includes(SITE.defaultSeason) ? SITE.defaultSeason : years.at(-1) || SITE.defaultSeason;
  }
  if (!HOME_LEADER_TYPES.some((type) => type.key === homeLeaderState.stat)) {
    homeLeaderState.stat = HOME_LEADER_TYPES[0].key;
  }
  if (!["regular", "playoffs", "all"].includes(homeLeaderState.stage)) {
    homeLeaderState.stage = "regular";
  }
  const data = allData.find((season) => season.year === homeLeaderState.year) || allData.at(-1) || {};
  const divisions = [...new Set((data.teams || []).map((team) => team.division).filter(Boolean))];
  if (homeLeaderState.division !== "All" && !divisions.includes(homeLeaderState.division)) {
    homeLeaderState.division = divisions.includes("Seniors") ? "Seniors" : divisions[0] || "All";
  }
  const teams = [...(data.teams || [])]
    .filter((team) => homeLeaderState.division === "All" || team.division === homeLeaderState.division)
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  if (homeLeaderState.teamId !== "All" && !teams.some((team) => team.id === homeLeaderState.teamId)) {
    homeLeaderState.teamId = "All";
  }
  return { data, teams, divisions };
}

function renderHomeLeaders(allData = []) {
  const { data, teams, divisions } = normalizeHomeLeaderState(allData);
  const selectedTeam = teams.find((team) => team.id === homeLeaderState.teamId);
  const selectedDivision = homeLeaderState.division === "All" ? "All divisions" : homeLeaderState.division;
  const scopeLabel = selectedTeam?.name || (homeLeaderState.division === "All" ? "all teams" : `all ${selectedDivision.toLowerCase()} teams`);
  const stageLabel = homeLeaderState.stage === "playoffs" ? "Playoff" : homeLeaderState.stage === "all" ? "Regular-season and playoff" : "Regular-season";
  const divisionOptions = [
    { value: "All", label: "All divisions" },
    ...divisions.map((division) => ({ value: division, label: division })),
  ];
  const teamOptions = [
    { value: "All", label: "All teams" },
    ...teams.map((team) => ({ value: team.id, label: team.name })),
  ];
  const stageOptions = [
    { value: "regular", label: "Regular Season" },
    { value: "playoffs", label: "Playoffs" },
    { value: "all", label: "Both" },
  ];

  return `
    <section class="section-panel home-leaders-panel" data-home-leaders-panel aria-labelledby="home-leaders-title">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">League Leaders</span>
          <h2 id="home-leaders-title">${escapeHTML(data.year)} Player Leaders</h2>
          <p>Top 10 ${escapeHTML(stageLabel.toLowerCase())} leaders across ${escapeHTML(selectedDivision.toLowerCase())} for ${escapeHTML(scopeLabel)}.</p>
        </div>
        <a class="text-link" href="./players.html">All player stats</a>
      </div>
      <div class="controls home-leader-controls">
        ${controlSelect("home-leader-year", "Year", allData.map((season) => ({ value: season.year, label: season.year })), data.year)}
        ${controlSelect("home-leader-division", "Division", divisionOptions, homeLeaderState.division)}
        ${controlSelect("home-leader-team", "Team", teamOptions, homeLeaderState.teamId)}
        ${controlSelect("home-leader-stage", "Stage", stageOptions, homeLeaderState.stage)}
      </div>
      <div class="home-leader-tabs" role="tablist" aria-label="Player leader category">
        ${HOME_LEADER_TYPES.map(
          (type) => `
            <button type="button" role="tab" id="home-leader-tab-${type.key}" aria-controls="home-leader-panel-${type.key}" tabindex="${type.key === homeLeaderState.stat ? "0" : "-1"}" class="${type.key === homeLeaderState.stat ? "active" : ""}" data-home-leader-stat="${type.key}" aria-selected="${type.key === homeLeaderState.stat}">
              ${escapeHTML(type.label)}
            </button>
          `
        ).join("")}
      </div>
      ${HOME_LEADER_TYPES.map((type) => renderHomeLeaderView(data, type, allData, type.key === homeLeaderState.stat)).join("")}
    </section>
  `;
}

function hydrateHomeLeaders(allData = []) {
  const leaderPanel = document.querySelector("[data-home-leaders-panel]");
  const refreshLeaders = () => {
    if (!leaderPanel) return;
    leaderPanel.outerHTML = renderHomeLeaders(allData);
    hydrateHomeLeaders(allData);
  };
  const yearSelect = document.getElementById("home-leader-year");
  const divisionSelect = document.getElementById("home-leader-division");
  const teamSelect = document.getElementById("home-leader-team");
  const stageSelect = document.getElementById("home-leader-stage");

  yearSelect?.addEventListener("change", (event) => {
    homeLeaderState.year = event.target.value;
    homeLeaderState.teamId = "All";
    refreshLeaders();
  });

  divisionSelect?.addEventListener("change", (event) => {
    homeLeaderState.division = event.target.value;
    homeLeaderState.teamId = "All";
    refreshLeaders();
  });

  teamSelect?.addEventListener("change", (event) => {
    homeLeaderState.teamId = event.target.value;
    refreshLeaders();
  });

  stageSelect?.addEventListener("change", (event) => {
    homeLeaderState.stage = event.target.value;
    refreshLeaders();
  });

  const buttons = [...document.querySelectorAll("[data-home-leader-stat]")];
  const panels = [...document.querySelectorAll("[data-home-leader-panel]")];

  panels.forEach((panel) => {
    const playerButtons = [...panel.querySelectorAll("[data-home-leader-player]")];
    const features = [...panel.querySelectorAll("[data-home-leader-feature]")];
    const selectPlayer = (playerId) => {
      playerButtons.forEach((item) => {
        const isActive = item.dataset.homeLeaderPlayer === playerId;
        item.classList.toggle("active", isActive);
        item.setAttribute("aria-pressed", String(isActive));
      });
      features.forEach((feature) => {
        feature.hidden = feature.dataset.homeLeaderFeature !== playerId;
      });
    };

    playerButtons.forEach((playerButton) => {
      const select = () => selectPlayer(playerButton.dataset.homeLeaderPlayer);
      playerButton.addEventListener("mouseenter", select);
      playerButton.addEventListener("focus", select);
      playerButton.addEventListener("click", select);
    });
  });

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const selected = button.dataset.homeLeaderStat;
      homeLeaderState.stat = selected;
      buttons.forEach((item) => {
        const isActive = item.dataset.homeLeaderStat === selected;
        item.classList.toggle("active", isActive);
        item.setAttribute("aria-selected", String(isActive));
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.homeLeaderPanel !== selected;
      });
    });
  });
}

// ---------- Champions ticker ----------

// A thin strip of scrolling text. Every fact comes from the recorded final.
function renderChampionTicker(data, allData = []) {
  const season = allData.find((item) => String(item.year) === "2026") || data;
  const team = (season.teams || []).find((item) => item.id === "em-haulers-fc");
  const final = (season.matches || []).find((match) => match.id === "2026-seniors-playoffs-final" && match.winnerId === team?.id);
  if (!team || !final) return "";

  const home = final.homeTeamId === team.id;
  const rival = home ? final.awayTeamName : final.homeTeamName;
  const score = home ? `${final.homeScore}-${final.awayScore}` : `${final.awayScore}-${final.homeScore}`;
  const extraTime = /extra time/i.test(final.status || "");
  const date = new Date(`${final.date}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }).replace(".", "");
  const scorers = (final.scorers || []).filter((goal) => goal.teamId === team.id).map((goal) => goal.name);

  const items = [
    `<b>${escapeHTML(team.name)} wins the ${escapeHTML(season.year)} LSL title</b>`,
    `${escapeHTML(team.name)} ${escapeHTML(score)} ${escapeHTML(rival)}`,
    extraTime ? "Won in extra time" : "",
    scorers.length ? `Goals: ${escapeHTML(scorers.join(" + "))}` : "",
    "Captain Haroon Ahmadi",
    escapeHTML(date),
  ].filter(Boolean);
  const run = items.map((item) => `<span>${item}</span>`).join("");
  const label = `${season.year} LSL champions: ${team.name}, sponsored by EM Truck Repair. They beat ${rival} ${score}${extraTime ? " in extra time" : ""} on ${date}. Open the team page.`;

  // The same text runs twice side by side, so the loop has no gap.
  return `
    <section class="champion-ticker" aria-label="${escapeHTML(season.year)} LSL champions">
      <a href="${escapeHTML(teamProfileHref(team.id, season.year))}" aria-label="${escapeHTML(label)}">
        <div class="champion-ticker-track" aria-hidden="true"><div>${run}${run}</div><div>${run}${run}</div></div>
      </a>
    </section>
  `;
}

// Picks the single most notable record tied to either team in a matchup: an outright
// all-time record beats a lopsided head-to-head blowout, which beats a plain scoring lead.
function seasonStartDate(event = {}) {
  if (event.firstDay && !/coming soon/i.test(event.firstDay)) return event.firstDay;
  const dateRange = String(event.dates || "");
  const year = dateRange.match(/\b20\d{2}\b/)?.[0];
  const start = dateRange.split(/\s+[–-]\s+/)[0]?.replace(/^[A-Za-z]+,\s*/, "").trim();
  return start && year ? `${start}, ${year}` : "Start date not listed";
}

function renderExpectedDates(allData = []) {
  const pastSeasons = allData.filter((season) => Number(season.year) >= 2024 && Number(season.year) < 2027);

  return `
    <section class="section-panel home-expected-dates" aria-labelledby="home-expected-dates-title">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">Looking Ahead</span>
          <h2 id="home-expected-dates-title">2027 Expected Dates</h2>
          <p>Early planning dates for the next LSL season.</p>
        </div>
        <span class="pill">Planning</span>
      </div>
      <div class="home-expected-grid">
        ${EXPECTED_LEAGUE_DATES
          .map(
            (item) => `
              <article class="home-expected-card">
                <span>${escapeHTML(item.label)}</span>
                <strong>${escapeHTML(item.date)}</strong>
              </article>
            `
          )
          .join("")}
      </div>
      <details class="home-season-history">
        <summary>Past season dates</summary>
        <div class="home-season-history-grid">
          ${pastSeasons
            .map((season) => {
              const event = season.event || {};
              const details = [
                { label: "Season dates", value: event.dates },
                { label: "Game-day schedule", value: event.schedule && !/results are posted/i.test(event.schedule) ? event.schedule : "" },
                { label: "Registration deadline", value: event.registrationDeadline },
                { label: "Combine day", value: event.combineDay },
              ].filter((item) => item.value);
              return `
                <article class="home-season-date-card">
                  <span class="home-season-date-year">${escapeHTML(season.year)} Season</span>
                  <strong class="home-season-start">Started ${escapeHTML(seasonStartDate(event))}</strong>
                  <dl>
                    ${details
                      .map((item) => `<div><dt>${escapeHTML(item.label)}</dt><dd>${escapeHTML(item.value)}</dd></div>`)
                      .join("")}
                  </dl>
                </article>
              `;
            })
            .join("")}
        </div>
      </details>
    </section>
  `;
}

function renderSignUp() {
  return `
    <section class="signup-banner" aria-labelledby="home-signup-title">
      <div class="signup-banner-copy">
        <h2 id="home-signup-title">${escapeHTML(SITE.upcomingSeason)} Combine Day</h2>
        <p>Expected Monday, May 24. Get ready for the new LSL season.</p>
      </div>
      ${renderCombineCountdown()}
      <a class="button primary" href="./signup.html">2027 sign-up</a>
    </section>
  `;
}

function renderLanternRushSpotlight() {
  return `
    <section class="section-panel home-lantern-rush" aria-labelledby="home-lantern-rush-title">
      <div class="home-lantern-rush-mark" aria-hidden="true">
        <img src="./Logos/LanternRush.webp" alt="">
      </div>
      <div class="home-lantern-rush-copy">
        <span class="eyebrow">New LSL Game</span>
        <h2 id="home-lantern-rush-title">Try Lantern Rush</h2>
        <p>Put your soccer instincts to the test in our new Lantern Soccer League game.</p>
      </div>
      <a class="button primary home-lantern-rush-action" href="https://goatmt.github.io/Lantern-Rush/" target="_blank" rel="noopener noreferrer">
        Play Lantern Rush
      </a>
    </section>
  `;
}

export function renderHomeContent(data, allData) {
  const allChampions = getAwards(allData, { division: "Seniors" }).filter((award) => award.category === "Champion Team");
  const bestRegularSeasonByYear = new Map(allData.map((season) => {
    const leader = calculateStandings(season, { division: "Seniors" })
      .find((row) => row.gp > 0 && row.pendingScores === 0);
    return [String(season.year), leader || null];
  }));

  return `
    <h1 class="lsl-sr-only">Lantern Soccer League</h1>
    ${renderChampionTicker(data, allData)}

    ${renderSignUp()}

    ${renderExpectedDates(allData)}
    <div id="home-updates"></div>
    ${renderHomeLeaders(allData)}

    ${renderHomeOnThisWeek(allData)}

    ${renderLanternRushSpotlight()}

    <section id="history" class="section-panel home-low-priority history-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Senior Champions</span>
          <h2>History</h2>
          <p>Season champions and the teams that led the regular-season table.</p>
        </div>
        <a class="text-link" href="./awards.html">Awards</a>
      </div>
      <div class="history-grid">
        ${allChampions
          .map(
            (award) => {
              const pending = /to be announced/i.test(award.winner);
              return `
                <article class="history-card${pending ? " pending" : ""}">
                  <div class="history-card-top">
                    <span class="history-season">${escapeHTML(award.season)}</span>
                    <span class="pill ${pending ? "" : "green"}">${pending ? "Pending" : "Champion"}</span>
                  </div>
                  <h3>${escapeHTML(award.winner)}</h3>
                  <p>${escapeHTML(award.sourceNote || "Season champion.")}</p>
                  ${(() => {
                    const leader = bestRegularSeasonByYear.get(String(award.season));
                    if (!leader) return `<p class="history-best-team"><strong>Best regular-season team</strong><span>Not recorded</span></p>`;
                    const rankText = leader.rankLabel.includes("/") ? "Tied for best regular-season record" : "Best regular-season team";
                    return `<p class="history-best-team"><strong>${escapeHTML(rankText)}</strong><a href="${escapeHTML(teamProfileHref(leader.teamId, award.season))}">${escapeHTML(leader.team.name)}</a><span>${leader.w}-${leader.d}-${leader.l} | ${leader.pts} pts</span></p>`;
                  })()}
                </article>
              `;
            }
          )
          .join("")}
      </div>
    </section>
  `;
}

async function renderHome() {
  setupLayout("index.html");
  setDocumentTitle("Home");
  const root = document.getElementById("page-root");
  root.innerHTML = statusMessage("loading", "Loading league dashboard...");
  root.setAttribute("aria-busy", "true");

  try {
    const allData = await loadAllSeasons(["2024", "2025", "2026"], ["teams", "players", "matches", "standings", "playoffs", "awards"]);
    const data = allData.find((season) => String(season.year) === "2026") || allData.at(-1) || {};
    root.innerHTML = renderHomeContent(data, allData);
    hydrateHomeLeaders(allData);
    startCountdown(root);
    const [news, partners] = await Promise.all([
      loadJSON("./data/shared/news-articles.json", { articles: [] }),
      loadJSON("./data/shared/partners.json", { sponsors: [] }),
    ]);
    const latest = news.articles?.[0];
    root.querySelector("#home-updates").innerHTML = `
      ${latest ? `<section class="section-panel home-news"><img src="${escapeHTML(latest.heroImage || latest.thumbnail)}" alt="" loading="lazy">
        <div><span class="eyebrow">Latest news</span><h2><a href="./news.html?id=${encodeURIComponent(latest.id)}">${escapeHTML(latest.headline)}</a></h2><p>${escapeHTML(latest.subtitle)}</p><a class="text-link" href="./news.html">All news</a></div></section>` : ""}
      <section class="section-panel"><div class="section-head"><h2>League sponsors</h2><a class="text-link" href="./unites.html">All sponsors</a></div>
        <div class="home-sponsors">${(partners.sponsors || []).filter((item) => item.logo && item.supported.some((s) => s.season === "2026")).slice(0,6).map((item) => `<a href="./unites.html#${escapeHTML(item.id)}"><img src="${escapeHTML(item.logo)}" alt="${escapeHTML(item.name)}" loading="lazy"></a>`).join("")}</div>
      </section>`;
  } catch (error) {
    console.error("Could not load the LSL homepage", error);
    root.innerHTML = `<section class="section-panel">${statusMessage("error", "The LSL homepage could not load right now. Please check your connection and try again.")}</section>`;
  } finally {
    root.removeAttribute("aria-busy");
  }
}

if ([...document.scripts].some((script) => script.src.includes("/js/pages/home.js"))) {
  renderHome();
}


