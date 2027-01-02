import { setupLayout } from "../core/layout.js?v=202701020337";
import { escapeHTML, setDocumentTitle } from "../core/utils.js?v=202701020337";
import { bindUserCollectionControls, getUserCollections, renderFollowButton, renderCollectionLink } from "../features/userCollections.js?v=202701020337";
import { SITE } from "../core/config.js?v=202701020337";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020337";
import { gameHref } from "../../components/matchCard.js?v=202701020337";
import { matchdayFeed } from "../models/matchday.js?v=202701020337";
import { essentials, fixtureLink, predictionHistory, watchKickoff } from "../features/matchday.js?v=202701020337";

setupLayout("my-lsl.html");

const root = document.getElementById("page-root");
let view = "all";

function collectionPanel(title, entries, allowUnfollow = false, emptyText = "Nothing here yet.") {
  return `
    <section class="section-panel lsl-collection-panel">
      <div class="section-head compact-head"><div><span class="eyebrow">Your LSL</span><h2>${escapeHTML(title)}</h2><p>${entries.length} saved</p></div></div>
      ${entries.length ? `<div class="lsl-collection-list">${entries.map((entry) => renderCollectionLink(entry, { allowUnfollow })).join("")}</div>` : `<div class="empty-state">${escapeHTML(emptyText)}</div>`}
    </section>
  `;
}

let seasons, articles;

function renderFeed(follows) {
  if (!seasons) return '<p role="status">Loading matchday...</p>';
  if (!seasons.length) return '<p role="status">Matchday data is unavailable. Your saved profiles are still here.</p>';
  const { upcoming, results, photos, updates } = matchdayFeed(seasons, follows, articles);
  return `
    ${follows.length ? `<section class="section-panel md-section">
      <div class="md-title"><h2>Your matchday</h2><a href="./matches.html?season=${SITE.upcomingSeason}">Full schedule &rarr;</a></div>
      ${upcoming.length ? upcoming.map(({data, match}) => `<div class="md-next">${fixtureLink(data, match)}${essentials(data, match)}</div>`).join("")
      : "<p>No upcoming fixtures for your teams yet.</p>"}
      ${results.length ? `<h3>Recent team results</h3><div class="md-games">${results.map(({data, match}) => fixtureLink(data, match)).join("")}</div>` : ""}
    </section>` : ""}
    ${photos.length || updates.length ? `<section class="section-panel md-section md-coverage">
      ${photos.length ? `<div><h2>Match photos</h2><div class="md-gallery">${photos.map(({data, match, photo}) =>
        `<a href="${escapeHTML(gameHref(match, data.year))}#match-media">
          <img src="${escapeHTML(photo.imageUrl)}" alt="" loading="lazy">
          <span>${escapeHTML(photo.title || "Match photo")}</span></a>`).join("")}</div></div>` : ""}
      ${updates.length ? `<div><h2>Official updates</h2>${updates.map(article =>
        `<a class="md-news" href="./news.html?id=${encodeURIComponent(article.id)}"><small>${escapeHTML(article.date)}</small><strong>${escapeHTML(article.headline)}</strong></a>`).join("")}</div>` : ""}
    </section>` : ""}
    ${predictionHistory(seasons)}`;
}

const checkKickoff = watchKickoff(root, render);
function render() {
  const collections = getUserCollections();
  const follows = view === "all" ? collections.follows : collections.follows.filter((entry) => entry.type === view);
  const recent = view === "all" ? collections.recent : collections.recent.filter((entry) => entry.type === view);
  setDocumentTitle("My LSL");
  const suggestions = [
    ["muzamil-kharooti", "Muzamil Kharooti"], ["mudassir", "Mudassir"],
    ["haroon-ahmadi", "Haroon Ahmadi"], ["hafizullah", "Hafizullah"],
  ].filter(([id]) => !follows.some(entry => entry.type === "player" && entry.id === id));
  root.innerHTML = `
    <section class="section-panel feature-page-heading">
      <span class="eyebrow">Saved on this device</span>
      <h1>My LSL</h1>
      <p>Follow a team or player to see their teams' fixtures, results and match photos here.</p>
      <div class="feature-controls" role="group" aria-label="Filter saved profiles">
        ${[["all", "All"], ["player", "Players"], ["team", "Teams"]].map(([key, label]) => `<button type="button" class="button ${view === key ? "primary" : "secondary"}" data-my-lsl-view="${key}" aria-pressed="${view === key}">${label}</button>`).join("")}
      </div>
    </section>
    ${renderFeed(follows)}
    <div class="lsl-collection-columns">
      ${collectionPanel("Following", follows, true, "Use the star on a player or team profile to save it here.")}
      <section class="section-panel lsl-collection-panel">
        <div class="section-head compact-head"><div><span class="eyebrow">Your history</span><h2>Recently Viewed</h2><p>${recent.length} recent profiles</p></div><button class="button secondary" type="button" data-clear-recent ${recent.length ? "" : "disabled"}>Clear</button></div>
        ${recent.length ? `<div class="lsl-collection-list">${recent.map((entry) => renderCollectionLink(entry)).join("")}</div>` : `<div class="empty-state">Player and team profiles you open will appear here.</div>`}
      </section>
    </div>
    ${view !== "team" && suggestions.length ? `<section class="section-panel">
      <h2>Players to follow</h2>
      <div class="lsl-collection-list">${suggestions.map(([id, name]) => {
        const href = "./player.html?id=" + id;
        return `<div class="suggested-player"><a href="${href}">${name}</a>${renderFollowButton({ type: "player", id, name, href })}</div>`;
      }).join("")}</div>
    </section>` : ""}
    <p class="source-note lsl-local-note">Your saved profiles are stored only in this browser on this device. They are not uploaded to an account.</p>
  `;
  checkKickoff();
  bindUserCollectionControls(root);
}

if (!root.dataset.myLslBound) {
  root.dataset.myLslBound = "true";
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-my-lsl-view]");
    if (!button) return;
    view = button.dataset.myLslView || "all";
    render();
  });
  window.addEventListener("lsl-follow-change", render);
  window.addEventListener("lsl-recent-change", render);
  window.addEventListener("lsl-collections-storage", render);
}

render();
Promise.all([
  loadAllSeasons(SITE.seasons, ["teams", "players", "matches", "photos"]).catch(() => []),
  loadJSON("./data/shared/news-articles.json", { articles: [] }).catch(() => null),
]).then(([data, news]) => {
  seasons = data;
  articles = news?.articles || [];
  render();
  if (location.hash === "#picks") root.querySelector("#picks")?.scrollIntoView();
});

window.addEventListener("pageshow", event => { if (event.persisted) render(); });
window.addEventListener("storage", event => {
  if (!event.key || event.key.startsWith("lsl-score-pick-v1:")) render();
});
