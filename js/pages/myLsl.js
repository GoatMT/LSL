import { setupLayout } from "../core/layout.js?v=202701020314";
import { escapeHTML, setDocumentTitle } from "../core/utils.js?v=202701020314";
import { bindUserCollectionControls, getUserCollections, renderFollowButton, renderCollectionLink } from "../features/userCollections.js?v=202701020314";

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
      <p>Follow players and teams to keep their profiles close. Recently viewed profiles stay here too.</p>
      <div class="feature-controls" role="group" aria-label="Filter saved profiles">
        ${[["all", "All"], ["player", "Players"], ["team", "Teams"]].map(([key, label]) => `<button type="button" class="button ${view === key ? "primary" : "secondary"}" data-my-lsl-view="${key}" aria-pressed="${view === key}">${label}</button>`).join("")}
      </div>
    </section>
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
