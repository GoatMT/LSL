import { renderFormStrip } from "../../components/formStrip.js?v=202701011652";
import { ratingText, renderRatingParts } from "../../components/ratingGuide.js?v=202701011652";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701011652";
import { buildPlayerCareer, computeCombinedPlayerStats, getAwards, getCurrentPlayer, ratingDetails } from "../core/leagueEngine.js?v=202701011652";
import { setupLayout } from "../core/layout.js?v=202701011652";
import { emptyPage, escapeHTML, formatDate, getQueryParam, initials, setDocumentTitle, statusMessage, teamProfileHref, unique } from "../core/utils.js?v=202701011652";
import { bindUserCollectionControls, recordRecentlyViewed, renderFollowButton } from "../features/userCollections.js?v=202701011652";
import { buildInterMadrasahRows, buildPlayerGames, groupByOpponent } from "../models/playerHistory.js?v=202701011652";
import { SCOUTING_PLAYSTYLES } from "../models/scoutingReports.js?v=202701011652";

setupLayout("players.html");

const root = document.getElementById("page-root");
const GAMES_SHOWN = 5;
const STAGES = [
  ["all", "All games"],
  ["regular", "Regular season"],
  ["playoffs", "Playoffs"],
];
const RESULT_NAMES = { W: "Win", D: "Draw", L: "Loss" };
const OVR_NOTE = "A rating out of 99 that compares this player with others in the same position and division, per game. 70 is average.";

const number = (value) => Number(value) || 0;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const gameLink = (game) => `./game.html?season=${encodeURIComponent(game.season)}&id=${encodeURIComponent(game.matchId)}`;

function currentAge(birthYear, birthMonth) {
  const year = Number(birthYear);
  // Number("") is 0, so a missing birth year must be rejected explicitly.
  if (!Number.isFinite(year) || year < 1900) return "Not listed";
  const today = new Date();
  const month = Number(birthMonth);
  const birthdayAhead = month >= 1 && month <= 12 && today.getMonth() + 1 < month;
  return Math.max(0, today.getFullYear() - year - (birthdayAhead ? 1 : 0));
}

// ---------- Header ----------

function renderHeader(profile, current, ovr, seasons) {
  const latest = seasons[0];
  const position = current?.position || profile.position || "Position not listed";
  const jersey = current?.jersey || profile.jersey;
  const team = latest?.teamId ? `<a href="${teamProfileHref(latest.teamId)}">${escapeHTML(latest.team)}</a>` : escapeHTML(latest?.team || "Team not recorded");
  return `
    <header class="player-top">
      ${
        profile.photo
          ? `<img class="player-photo" src="${escapeHTML(profile.photo)}" alt="">`
          : `<span class="player-photo is-initials" aria-hidden="true">${escapeHTML(initials(profile.name))}</span>`
      }
      <div class="player-who">
        <h1>${escapeHTML(profile.name)}</h1>
        <p>${escapeHTML(position)}, ${escapeHTML(current?.division || profile.division || "division not listed")}</p>
        <p>${team}${latest ? ` (${escapeHTML(latest.year)} season)` : ""}</p>
        <dl>
          <div><dt>Jersey</dt><dd>${jersey ? `#${escapeHTML(jersey)}` : "Not listed"}</dd></div>
          <div><dt>Age</dt><dd>${escapeHTML(currentAge(current?.birthYear || profile.birthYear, current?.birthMonth || profile.birthMonth))}</dd></div>
          <div><dt>Seasons</dt><dd>${seasons.length || "Not recorded"}</dd></div>
        </dl>
      </div>
      <div class="player-ovr" title="${escapeHTML(OVR_NOTE)}"><strong>${escapeHTML(ratingText(ovr))}</strong><span>Overall rating</span></div>
      <div class="player-actions">
        ${renderFollowButton({ type: "player", id: profile.id, name: profile.name, href: `./player.html?id=${encodeURIComponent(profile.id)}` })}
        <a class="button primary" href="./player-card-studio.html?id=${encodeURIComponent(profile.id)}">Create Player Card</a>
        <a class="button secondary" href="./player-vs-player.html?a=${encodeURIComponent(profile.id)}">Compare</a>
      </div>
    </header>`;
}

// ---------- Career numbers ----------

function renderNumbers(total) {
  const games = number(total.gamesPlayed);
  const winRate = games ? `${Math.round((number(total.wins) / games) * 100)}%` : "N/A";
  const inGoal = number(total.goalkeeperGames);
  const mostlyInGoal = inGoal > 0 && inGoal >= games / 2;
  const stats = mostlyInGoal
    ? [
        ["Games", games],
        ["Games in goal", inGoal],
        ["Goals Against / Game", Number.isFinite(total.goalsAgainstPerGame) ? total.goalsAgainstPerGame.toFixed(2) : "N/A"],
        ["Clean Sheets", Number.isFinite(total.cleanSheets) ? total.cleanSheets : "N/A"],
        ["Win rate", winRate],
      ]
    : [
        ["Games", games],
        ["Goals", number(total.goals)],
        ["Assists", number(total.assists)],
        ["Goals per game", games ? (number(total.goals) / games).toFixed(2) : "N/A"],
        ["Win rate", winRate],
      ];
  return `<dl class="player-numbers" aria-label="Career totals">${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>`;
}

// ---------- Seasons ----------

function renderSeasonTable(rows) {
  if (!rows.length) return statusMessage("empty", "No games recorded for this choice.");
  const keeper = rows.some((row) => row.goalkeeperGames);
  const shots = rows.some((row) => row.shots);
  const sum = (key) => rows.reduce((total, row) => total + number(row[key]), 0);
  const cells = (row) => `
    <td class="num">${row.gamesPlayed}</td>
    <td class="num">${row.goals}</td>
    <td class="num">${row.assists}</td>
    ${shots ? `<td class="num">${row.shots}</td>` : ""}
    <td class="num">${row.wins}-${row.ties}-${row.losses}</td>
    ${keeper ? `<td class="num">${row.goalkeeperGames ? (number(row.goalsAgainst) / row.goalkeeperGames).toFixed(2) : "N/A"}</td><td class="num">${row.goalkeeperGames ? number(row.cleanSheets) : "N/A"}</td>` : ""}`;
  const total = Object.fromEntries(["gamesPlayed", "goals", "assists", "shots", "wins", "ties", "losses", "goalkeeperGames", "goalsAgainst", "cleanSheets"].map((key) => [key, sum(key)]));
  return `
    <div class="table-wrap">
      <table class="data-table player-seasons">
        <thead><tr><th scope="col">Season</th><th scope="col">Team</th><th scope="col" class="num">Games</th><th scope="col" class="num">Goals</th><th scope="col" class="num">Assists</th>${shots ? '<th scope="col" class="num">Shots</th>' : ""}<th scope="col" class="num">W-D-L</th>${keeper ? '<th scope="col" class="num">Goals against per game</th><th scope="col" class="num">Clean sheets</th>' : ""}</tr></thead>
        <tbody>${rows.map((row) => `<tr><th scope="row">${escapeHTML(row.year)}</th><td>${row.teamId ? `<a href="${teamProfileHref(row.teamId)}">${escapeHTML(row.team)}</a>` : escapeHTML(row.team)}</td>${cells(row)}</tr>`).join("")}</tbody>
        ${rows.length > 1 ? `<tfoot><tr><th scope="row">Total</th><td></td>${cells(total)}</tr></tfoot>` : ""}
      </table>
    </div>`;
}

// ---------- Games ----------

function renderGame(game) {
  const own = [game.goals ? plural(game.goals, "goal") : "", game.assists ? plural(game.assists, "assist") : ""].filter(Boolean).join(", ");
  const inside = `
    <span class="form-badge ${{ W: "win", D: "draw", L: "loss" }[game.result]}" aria-label="${RESULT_NAMES[game.result]}">${game.result}</span>
    <span class="player-game-who"><strong>vs ${escapeHTML(game.opponentName)}</strong><small>${escapeHTML([game.round, game.date ? formatDate(game.date) : game.season].join(", "))}</small></span>
    <span class="player-game-own">${own}</span>
    ${Number.isFinite(game.goalsFor) && Number.isFinite(game.goalsAgainst) ? `<b>${game.goalsFor}-${game.goalsAgainst}</b>` : "<small>No score recorded</small>"}`;
  return `<li>${game.matchId ? `<a class="player-game" href="${gameLink(game)}">${inside}</a>` : `<div class="player-game">${inside}</div>`}</li>`;
}

function renderGames(games, showAll) {
  if (!games.length) return statusMessage("empty", "No finished games recorded for this choice.");
  return `
    <ul class="player-games">${(showAll ? games : games.slice(0, GAMES_SHOWN)).map(renderGame).join("")}</ul>
    ${games.length > GAMES_SHOWN ? `<button class="button secondary" type="button" data-all-games aria-expanded="${showAll}">${showAll ? "Show fewer games" : `Show all ${games.length} games`}</button>` : ""}`;
}

function renderOpponents(games) {
  const rows = groupByOpponent(games);
  if (!rows.length) return "";
  return `
    <details class="player-more">
      <summary>Record against each team</summary>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th scope="col">Opponent</th><th scope="col" class="num">Games</th><th scope="col" class="num">W-D-L</th><th scope="col" class="num">Goals</th><th scope="col" class="num">Assists</th></tr></thead>
          <tbody>${rows.map((row) => `<tr><th scope="row"><a href="${teamProfileHref(row.id)}">${escapeHTML(row.name)}</a></th><td class="num">${row.games}</td><td class="num">${row.W}-${row.D}-${row.L}</td><td class="num">${row.goals}</td><td class="num">${row.assists}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </details>`;
}

// ---------- Honours and firsts ----------

// "2026 MVP: Haroon Ahmadi" reads as "MVP" under 2026. Notes such as trades are
// not honours, so they are listed on their own.
function readAchievement(text) {
  const match = String(text).match(/^(\d{4})\s+([^:]+)(?::\s*(.+))?$/);
  const isHonour = match && /^(champion team|regular season champion|playoff final finalist|[23](nd|rd) place team|(.*\b)?mvp|golden boot|best goalkeeper)$/i.test(match[2].trim());
  if (!isHonour) return { note: String(text) };
  return { year: match[1], title: match[2].trim().replace(/^Champion Team$/i, "League champion").replace(/^Playoff Final Finalist$/i, "Playoff finalist").replace(/^(\S+) Place Team$/i, "$1 place"), detail: /team$/i.test(match[2].trim()) ? match[3] || "" : "" };
}

function renderHonours(achievements, awards) {
  const read = achievements.map(readAchievement);
  const honours = read.filter((item) => item.title);
  awards.forEach((award) => {
    const year = String(award.season);
    if (!honours.some((item) => item.year === year && item.title.toLowerCase() === String(award.category).toLowerCase())) honours.push({ year, title: award.category, detail: award.division || "" });
  });
  honours.sort((a, b) => b.year.localeCompare(a.year) || a.title.localeCompare(b.title));
  const notes = unique(read.map((item) => item.note).filter(Boolean));
  return `
    <section class="section-panel">
      <h2>Honours</h2>
      ${honours.length ? `<ul class="player-honours">${honours.map((item) => `<li class="${/champion$/i.test(item.title) ? "is-title" : ""}"><span>${escapeHTML(item.year)}</span><strong>${escapeHTML(item.title)}</strong>${item.detail ? `<small>${escapeHTML(item.detail)}</small>` : ""}</li>`).join("")}</ul>` : '<p class="player-quiet">No awards or titles recorded yet.</p>'}
      ${notes.length ? `<h3>Notes</h3><ul class="player-notes">${notes.map((note) => `<li>${escapeHTML(note)}</li>`).join("")}</ul>` : ""}
    </section>`;
}

function renderFirsts(games) {
  const oldest = [...games].reverse();
  const scoring = oldest.filter((game) => game.goals);
  const best = [...games].sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.goals - a.goals)[0];
  const items = [
    ["First recorded game", oldest[0]],
    ["First goal", scoring[0]],
    ["First hat-trick", scoring.find((game) => game.goals >= 3)],
    ["Best game", best?.goals ? best : null],
  ].filter(([, game]) => game);
  if (!items.length) return "";
  return `
    <section class="section-panel">
      <h2>Big moments</h2>
      <ul class="player-firsts">${items
        .map(([label, game]) => {
          const own = label === "Best game" ? `${[plural(game.goals, "goal"), game.assists ? plural(game.assists, "assist") : ""].filter(Boolean).join(", ")} ` : "";
          const text = `${own}vs ${game.opponentName}`;
          return `<li><span>${label}</span><strong>${game.matchId ? `<a href="${gameLink(game)}">${escapeHTML(text)}</a>` : escapeHTML(text)}</strong><small>${escapeHTML(game.date ? formatDate(game.date) : `${game.season} season`)}</small></li>`;
        })
        .join("")}</ul>
    </section>`;
}

// ---------- Inter-Madrasah ----------

function renderInterMadrasah(rows) {
  if (!rows.length) return "";
  return `
    <section class="section-panel">
      <h2>Inter-Madrasah tournament</h2>
      <p class="player-quiet">A separate tournament. These numbers are not part of the league totals above.</p>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th scope="col">Year</th><th scope="col">Team</th><th scope="col">Division</th><th scope="col" class="num">Goals</th><th scope="col" class="num">Assists</th><th scope="col" class="num">Team W-D-L</th></tr></thead>
          <tbody>${rows.map((row) => `<tr><th scope="row">${escapeHTML(row.year)}</th><td>${escapeHTML(row.teamName)}</td><td>${escapeHTML(row.division)}</td><td class="num">${row.goals}</td><td class="num">${row.assists}</td><td class="num">${row.record.wins}-${row.record.ties}-${row.record.losses}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </section>`;
}

// ---------- Page ----------

async function init() {
  root.innerHTML = statusMessage("loading", "Loading player profile...");
  const requestedId = getQueryParam("id");
  const [aliases, allData] = await Promise.all([loadJSON("./data/shared/player-aliases.json", {}), loadAllSeasons()]);
  const id = aliases[requestedId] || requestedId;
  const combined = computeCombinedPlayerStats(allData);
  const profile = combined.find((player) => player.id === id);

  if (!profile) {
    setDocumentTitle("Player Profile");
    root.innerHTML = emptyPage("Player not found", "We could not find that player. The link may be old.", { href: "./players.html", label: "See all players" });
    return;
  }

  setDocumentTitle(profile.name);
  recordRecentlyViewed({ type: "player", id, name: profile.name, href: `./player.html?id=${encodeURIComponent(id)}` });

  // Seasons with no games yet (such as the upcoming one) are not history.
  const played = allData.filter((data) => data.matches?.length);
  const seasonsFor = (stage) => buildPlayerCareer(played, id, { stage });
  const seasons = seasonsFor("all");
  const games = buildPlayerGames(played, id, aliases);
  const style = SCOUTING_PLAYSTYLES[id];
  const rating = ratingDetails(profile, combined);
  const awards = getAwards(allData, { season: "All", division: "All" }).filter((award) => award.playerId === id);
  let stage = "all";
  let showAll = false;

  root.innerHTML = `
    <article class="player-page">
      ${renderHeader(profile, getCurrentPlayer(allData, id), rating?.overall, seasons)}
      ${renderNumbers(profile)}
      ${renderRatingParts(rating)}
      ${style ? `<section class="player-style"><h2>${escapeHTML(style.label)}</h2><p>${escapeHTML(style.description)}</p></section>` : ""}
      <section class="section-panel" id="player-record"></section>
      <div class="player-columns">${renderHonours(unique(profile.achievements || []), awards)}${renderFirsts(games)}</div>
      ${renderInterMadrasah(buildInterMadrasahRows(allData, id, aliases))}
    </article>`;

  const record = document.getElementById("player-record");
  function renderRecord() {
    const shown = stage === "all" ? games : games.filter((game) => game.stage === stage);
    record.innerHTML = `
      <div class="player-record-top">
        <h2>Season by season</h2>
        <div class="player-stage" role="group" aria-label="Which games to count">${STAGES.map(([value, label]) => `<button type="button" data-stage="${value}" aria-pressed="${value === stage}">${label}</button>`).join("")}</div>
      </div>
      ${renderSeasonTable(seasonsFor(stage).filter((row) => stage === "all" || row.gamesPlayed))}
      <div class="player-record-top"><h2>${showAll ? "All games" : "Latest games"}</h2>${shown.length ? renderFormStrip(shown.slice(0, 5).reverse().map((game) => game.result)) : ""}</div>
      ${renderGames(shown, showAll)}
      ${renderOpponents(shown)}`;
  }
  renderRecord();

  record.addEventListener("click", (event) => {
    const stageButton = event.target.closest("[data-stage]");
    if (!stageButton && !event.target.closest("[data-all-games]")) return;
    if (stageButton) {
      stage = stageButton.dataset.stage;
      showAll = false;
    } else showAll = !showAll;
    renderRecord();
    record.querySelector(stageButton ? `[data-stage="${stage}"]` : "[data-all-games]")?.focus({ preventScroll: true });
  });

  bindUserCollectionControls(root);
  const photo = root.querySelector("img.player-photo");
  photo?.addEventListener("error", () => {
    const fallback = document.createElement("span");
    fallback.className = "player-photo is-initials";
    fallback.setAttribute("aria-hidden", "true");
    fallback.textContent = initials(profile.name);
    photo.replaceWith(fallback);
  }, { once: true });
}

init().catch((error) => {
  console.error("Could not load player profile", error);
  root.innerHTML = `<section class="section-panel">${statusMessage("error", "This player could not be loaded. Please try again.")}</section>`;
});
