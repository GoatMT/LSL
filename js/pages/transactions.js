import { SITE } from "../core/config.js?v=202701020217";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020217";
import { computePlayerStats } from "../core/leagueEngine.js?v=202701020217";
import { setupLayout } from "../core/layout.js?v=202701020217";
import { teamCodeForTeam } from "../core/teamNames.js?v=202701020217";
import { escapeHTML, getQueryParam, initials, setDocumentTitle, statusMessage, teamProfileHref } from "../core/utils.js?v=202701020217";

// Trades & Signings, from data/shared/transactions.json. A move with type "Trade"
// goes under Trades. Everything else (waiver pickups, team adjustments, signings)
// has one team gaining a player, so it goes under Signings.
setupLayout("transactions.html");
setDocumentTitle("Trades & Signings");

const root = document.getElementById("page-root");
const SEASONS = SITE.seasons;
const state = {
  tab: getQueryParam("tab") === "signings" ? "signings" : "trades",
  season: SEASONS.includes(getQueryParam("season")) ? getQueryParam("season") : SITE.defaultSeason,
  team: "",
  open: new Set(),
};
let moves = [];
let seasons = new Map();

const isTrade = (move) => /trade/i.test(move.type || "");
const sidesOf = (move) => move.teams || [];
// Entries such as "Roster spot" have no player ID. They mark the other side of a one-way move.
const playersIn = (side) => (side.receives || []).filter((item) => item.playerId);

// ---------- Season lookups ----------

function seasonInfo(year) {
  const data = seasons.get(String(year));
  if (data && !data.playerStats) {
    data.playerStats = new Map(computePlayerStats(data).map((player) => [player.id, player]));
    data.teamsById = new Map((data.teams || []).map((team) => [team.id, team]));
  }
  return data;
}

const teamIn = (year, id) => seasonInfo(year)?.teamsById.get(id);
const playerIn = (year, id) => seasonInfo(year)?.playerStats.get(id);

// ---------- Small parts ----------

const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>';
const swap = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" /></svg>';

function logo(team, name) {
  return team?.logo
    ? `<img class="move-logo" src="${escapeHTML(team.logo)}" alt="" loading="lazy" style="background-color:${escapeHTML(team.logoBg || "#ffffff")}">`
    : `<span class="move-logo" aria-hidden="true">${escapeHTML(initials(name, 2))}</span>`;
}

function face(player, name) {
  return player?.photo
    ? `<img class="move-face" src="${escapeHTML(player.photo)}" alt="" loading="lazy">`
    : `<span class="move-face" aria-hidden="true">${escapeHTML(initials(name))}</span>`;
}

const playerLink = (item) => `<a href="./player.html?id=${encodeURIComponent(item.playerId)}">${escapeHTML(item.name)}</a>`;
const facts = (pairs) => `<dl class="move-facts">${pairs.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>`;

function seasonFacts(year, player) {
  return [
    ["Jersey", player?.jersey ? `#${player.jersey}` : "N/A"],
    ["Games", player ? player.gamesPlayed : "N/A"],
    ["Goals", player ? player.goals : "N/A"],
    ["Assists", player ? player.assists : "N/A"],
  ];
}

// ---------- Trades ----------

function renderAsset(move, item, key) {
  if (!item.playerId) return `<li class="move-asset"><div><span class="move-other">${escapeHTML(item.name || "Not recorded")}</span></div></li>`;
  const player = playerIn(move.season, item.playerId);
  const open = state.open.has(key);
  return `
    <li class="move-asset">
      <div>
        ${face(player, item.name)}
        <span class="move-name">${playerLink(item)}${player?.position ? `<small>${escapeHTML(player.position)}</small>` : ""}</span>
        <button type="button" data-open="${escapeHTML(key)}" aria-expanded="${open}" aria-label="More about ${escapeHTML(item.name)}">${chevron}</button>
      </div>
      <div class="move-more"${open ? "" : " hidden"}>
        ${facts(seasonFacts(move.season, player))}
        ${item.note ? `<p>${escapeHTML(item.note)}</p>` : ""}
      </div>
    </li>`;
}

const keysFor = (move) => sidesOf(move).flatMap((side, sideIndex) => playersIn(side).map((item) => `${move.id}|${sideIndex}|${item.playerId}`));

function renderTrade(move) {
  const keys = keysFor(move);
  const allOpen = keys.length > 0 && keys.every((key) => state.open.has(key));
  const sides = sidesOf(move).map((side, index) => {
    const team = teamIn(move.season, side.teamId);
    const name = team?.name || side.teamName || "Team not recorded";
    return `
      <section class="trade-half">
        <h3>${logo(team, name)}${side.teamId ? `<a href="${escapeHTML(teamProfileHref(side.teamId, move.season))}">${escapeHTML(name)}</a>` : escapeHTML(name)}<span>Acquires</span></h3>
        <ul>${(side.receives || []).map((item) => renderAsset(move, item, `${move.id}|${index}|${item.playerId}`)).join("")}</ul>
      </section>`;
  });
  return `
    <article class="move-card">
      <header>
        <h2>${escapeHTML(move.date || "Date not recorded")}</h2>
        ${move.articleId ? `<a href="./news.html?id=${encodeURIComponent(move.articleId)}">Read story</a>` : ""}
        <a href="./trade.html?id=${encodeURIComponent(move.id)}">Trade details</a>
        <button type="button" data-open-all="${escapeHTML(move.id)}" aria-expanded="${allOpen}">${allOpen ? "Close all" : "Expand all"}${chevron}</button>
      </header>
      <div class="trade-halves">${sides.join(`<span class="trade-swap">${swap}</span>`)}</div>
    </article>`;
}

// ---------- Signings ----------

function renderSigning(move) {
  const gaining = sidesOf(move).find((side) => playersIn(side).length);
  if (!gaining) return "";
  const other = sidesOf(move).find((side) => side !== gaining);
  const team = teamIn(move.season, gaining.teamId);
  const name = team?.name || gaining.teamName;
  return `
    <article class="move-card">
      <header><h2>${escapeHTML(move.date || "Date not recorded")}</h2><a href="./trade.html?id=${encodeURIComponent(move.id)}">Details</a></header>
      ${playersIn(gaining).map((item) => {
        const player = playerIn(move.season, item.playerId);
        return `
          <div class="signing">
            <a class="signing-team" href="${escapeHTML(teamProfileHref(gaining.teamId, move.season))}" aria-label="${escapeHTML(name)}">${logo(team, name)}<span>${escapeHTML(teamCodeForTeam(team || { name }))}</span></a>
            <h3 class="move-name">${playerLink(item)}${player?.position ? `<small>${escapeHTML(player.position)}</small>` : ""}</h3>
            ${face(player, item.name)}
            ${facts([...seasonFacts(move.season, player), ["From", other?.teamName || "Not recorded"], ["Type", move.type || "Signing"]])}
          </div>`;
      }).join("")}
    </article>`;
}

// ---------- Page ----------

function shownMoves() {
  return moves.filter((move) => String(move.season) === state.season && isTrade(move) === (state.tab === "trades") && (!state.team || sidesOf(move).some((side) => side.teamId === state.team)));
}

function renderList() {
  const shown = shownMoves();
  if (shown.length) return shown.map(state.tab === "trades" ? renderTrade : renderSigning).join("");
  const what = state.tab === "trades" ? "trades" : "signings";
  const where = state.team ? ` for ${teamIn(state.season, state.team)?.name || "this team"}` : "";
  const otherTab = state.tab === "trades" ? "signings" : "trades";
  const sameSeason = moves.filter(move => String(move.season) === state.season && isTrade(move) === (otherTab === "trades") && (!state.team || sidesOf(move).some(side => side.teamId === state.team)));
  if (sameSeason.length) {
    return `<div class="move-empty"><p>No ${what} recorded${escapeHTML(where)} in ${escapeHTML(state.season)}.</p><button type="button" class="button secondary" data-tab="${otherTab}">See ${escapeHTML(state.season)} ${otherTab} (${sameSeason.length})</button></div>`;
  }
  const other = moves.filter((move) => isTrade(move) === (state.tab === "trades")).map((move) => String(move.season)).find((season) => season !== state.season);
  return `<div class="move-empty"><p>No ${what} recorded${escapeHTML(where)} in ${escapeHTML(state.season)}.</p>${!state.team && other ? `<button type="button" class="button secondary" data-go-season="${escapeHTML(other)}">See ${escapeHTML(other)} ${what}</button>` : ""}</div>`;
}

function drawList() {
  root.querySelector("[data-moves]").innerHTML = renderList();
}

function draw() {
  const teams = [...(seasonInfo(state.season)?.teams || [])].sort((a, b) => a.name.localeCompare(b.name));
  if (!teams.some((team) => team.id === state.team)) state.team = "";
  root.innerHTML = `
    <header class="moves-head"><h1>${state.tab === "trades" ? "LSL Trade Tracker" : "LSL Signings"}</h1><p>${state.tab === "trades" ? "Every official trade, and who each team got." : "Waiver pickups, team adjustments and new additions."}</p></header>
    <div class="moves-bar">
      <div class="moves-switch" role="group" aria-label="Show">
        ${[["trades", "Trades"], ["signings", "Signings"]].map(([value, label]) => `<button type="button" data-tab="${value}" aria-pressed="${value === state.tab}">${label}</button>`).join("")}
      </div>
      <label><span>Season</span><select data-season>${[...SEASONS].reverse().map((season) => `<option${season === state.season ? " selected" : ""}>${season}</option>`).join("")}</select></label>
      <label><span>Team</span><select data-team><option value="">All teams</option>${teams.map((team) => `<option value="${escapeHTML(team.id)}"${team.id === state.team ? " selected" : ""}>${escapeHTML(team.name)}</option>`).join("")}</select></label>
    </div>
    <div class="moves-list" data-moves>${renderList()}</div>`;
  const url = new URL(window.location.href);
  url.searchParams.set("tab", state.tab);
  url.searchParams.set("season", state.season);
  window.history.replaceState(null, "", url);
}

root.addEventListener("change", ({ target }) => {
  if (target.matches("[data-season]")) state.season = target.value;
  else if (target.matches("[data-team]")) state.team = target.value;
  else return;
  const selector = target.matches("[data-season]") ? "[data-season]" : "[data-team]";
  draw();
  root.querySelector(selector).focus();
});

root.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { tab, goSeason, open, openAll } = button.dataset;
  if (tab) {
    state.tab = tab;
    draw();
    root.querySelector(`[data-tab="${tab}"]`).focus();
  } else if (goSeason) {
    state.season = goSeason;
    draw();
    root.querySelector("[data-season]").focus();
  } else if (open || openAll) {
    const keys = open ? [open] : keysFor(moves.find((move) => move.id === openAll));
    const close = keys.every((key) => state.open.has(key));
    keys.forEach((key) => (close ? state.open.delete(key) : state.open.add(key)));
    drawList();
    [...root.querySelectorAll(open ? "[data-open]" : "[data-open-all]")].find((item) => (item.dataset.open || item.dataset.openAll) === (open || openAll))?.focus({ preventScroll: true });
  }
});

async function init() {
  root.innerHTML = statusMessage("loading", "Loading trades and signings...");
  const [data, allSeasons] = await Promise.all([loadJSON("./data/shared/transactions.json", { transactions: [] }), loadAllSeasons()]);
  moves = data.transactions || [];
  seasons = new Map(allSeasons.map((season) => [String(season.year), season]));
  draw();
}

init().catch((error) => {
  console.error("Could not load trades and signings", error);
  root.innerHTML = `<section class="section-panel">${statusMessage("error", "Trades and signings could not be loaded. Please try again.")}</section>`;
});
