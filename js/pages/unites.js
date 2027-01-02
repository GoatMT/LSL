import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020337";
import { setupLayout } from "../core/layout.js?v=202701020337";
import { emptyPage, escapeHTML, initials, setDocumentTitle, statusMessage, teamProfileHref } from "../core/utils.js?v=202701020337";

// Sponsors page, from data/shared/partners.json. Each sponsor lists what it
// supported: a league team (teamId), a game day (date) or an event such as the
// Inter-Madrasah team. photo is a real picture from the sponsor; logo sits on top of it.
// A link only shows when it is in that file.
setupLayout("unites.html");
setDocumentTitle("Sponsors");

const root = document.getElementById("page-root");
const SEASONS = ["2026", "2025", "2024"];
let season = "all";
let sponsors = [];
let partners = [];
let teams = new Map();

const isEventSponsor = (sponsor) => sponsor.supported.some((item) => item.event && !item.date);
const isGameDaySponsor = (sponsor) => sponsor.supported.some((item) => item.date);

function logo(sponsor) {
  return sponsor.logo
    ? `<img${sponsor.logoRound ? ' class="is-round"' : ""} src="${escapeHTML(sponsor.logo)}" alt="${escapeHTML(sponsor.name)} logo" loading="lazy" decoding="async">`
    : `<span aria-hidden="true">${escapeHTML(initials(sponsor.name))}</span>`;
}

function renderPicture(sponsor) {
  const background = sponsor.logoBg ? ` style="background-color:${escapeHTML(sponsor.logoBg)}"` : "";
  if (!sponsor.photo) return `<div class="sponsor-picture is-logo"${background}>${logo(sponsor)}</div>`;
  return `
      <div class="sponsor-picture">
        <img class="sponsor-photo${sponsor.photoWhole ? " is-whole" : ""}" src="${escapeHTML(sponsor.photo)}" alt=""${sponsor.photoWhole ? ` style="background-color:${escapeHTML(sponsor.photoWhole)}"` : ""} loading="lazy" decoding="async">
        <div class="sponsor-badge"${background}>${logo(sponsor)}</div>
      </div>`;
}

function renderLinks(sponsor) {
  const outside = 'target="_blank" rel="noopener noreferrer"';
  const links = [
    sponsor.website && `<a href="${escapeHTML(sponsor.website)}" ${outside} aria-label="${escapeHTML(sponsor.name)} website">Visit website</a>`,
    sponsor.instagram && `<a href="${escapeHTML(sponsor.instagram)}" ${outside} aria-label="${escapeHTML(sponsor.name)} on Instagram">Instagram</a>`,
    sponsor.phone && `<a href="tel:+1${sponsor.phone.replace(/\D/g, "")}" aria-label="Call ${escapeHTML(sponsor.name)}">Call ${escapeHTML(sponsor.phone)}</a>`,
  ].filter(Boolean);
  return links.length ? `<div class="sponsor-links">${links.join("")}</div>` : "";
}

function supportedLine(item) {
  const team = teams.get(`${item.season}|${item.teamId}`);
  const name = item.event || team?.name || "Team not recorded";
  const href = item.event ? item.href : teamProfileHref(item.teamId, item.season);
  const division = team?.division === "Juniors" ? " (Juniors)" : "";
  return `<li><span>${escapeHTML(item.season)}</span><a href="${escapeHTML(href)}">${escapeHTML(name)}</a>${division}</li>`;
}

function renderCard(sponsor) {
  return `
    <article id="${escapeHTML(sponsor.id)}" class="sponsor-card">
      ${renderPicture(sponsor)}
      <div class="sponsor-copy">
        <h3>${escapeHTML(sponsor.name)}</h3>
        ${sponsor.about ? `<p>${escapeHTML(sponsor.about)}</p>` : ""}
        ${sponsor.address ? `<address>${escapeHTML(sponsor.address)}</address>` : ""}
        ${renderLinks(sponsor)}
        <ul aria-label="Sponsored">${sponsor.supported.map(supportedLine).join("")}</ul>
      </div>
    </article>`;
}

// Newest first, then whoever has backed the most seasons.
function teamSponsors() {
  const years = (sponsor) => sponsor.supported.filter((item) => item.teamId).map((item) => Number(item.season));
  return sponsors
    .filter((sponsor) => years(sponsor).some((year) => season === "all" || year === Number(season)))
    .sort((a, b) => Math.max(...years(b)) - Math.max(...years(a)) || years(b).length - years(a).length);
}

function renderTeamSponsors() {
  root.querySelector("[data-team-sponsors]").innerHTML = teamSponsors().map(renderCard).join("");
  root.querySelectorAll("[data-season]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.season === season)));
}

function render() {
  root.innerHTML = `
    <header class="sponsors-head"><h1>LSL Sponsors</h1><p>The businesses behind our teams. Please support them back.</p><a class="button primary" href="./owners.html">Become a sponsor</a></header>

    <section class="event-sponsors" aria-labelledby="event-title">
      <h2 id="event-title">2025 Inter-Madrasah team sponsors</h2>
      <p>These businesses sponsored Lantern's 2025 Inter-Madrasah Soccer Tournament team.</p>
      <div class="sponsor-grid">${sponsors.filter((item) => isEventSponsor(item) && !item.supported.some((entry) => entry.teamId)).map(renderCard).join("")}</div>
    </section>

    <section class="event-sponsors" aria-labelledby="gameday-title">
      <h2 id="gameday-title">2026 game day sponsor</h2>
      <p>Backyard Smash sponsored the Week 6 games on July 25, 2026.</p>
      <div class="sponsor-grid">${sponsors.filter(isGameDaySponsor).map(renderCard).join("")}</div>
    </section>

    <section aria-labelledby="teams-title">
      <div class="sponsors-bar">
        <div><h2 id="teams-title">Team sponsors</h2><p>Every LSL team carries its sponsor's name or logo.</p></div>
        <div class="sponsors-switch" role="group" aria-label="Season">${["all", ...SEASONS].map((value) => `<button type="button" data-season="${value}">${value === "all" ? "All" : value}</button>`).join("")}</div>
      </div>
      <div class="sponsor-grid" data-team-sponsors aria-live="polite"></div>
    </section>

    <section aria-labelledby="partner-title">
      <h2 id="partner-title">League partner</h2>
      ${partners.map((partner) => `
        <a class="partner-row" href="${escapeHTML(partner.url)}" target="_blank" rel="noopener noreferrer">
          <img src="${escapeHTML(partner.logo)}" alt="" loading="lazy"><strong>${escapeHTML(partner.name)}</strong><span>Visit website</span>
        </a>`).join("")}
    </section>`;
  renderTeamSponsors();
}

root.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-season]");
  if (!button) return;
  season = button.dataset.season;
  renderTeamSponsors();
});

async function init() {
  root.innerHTML = statusMessage("loading", "Loading sponsors...");
  const [data, seasons] = await Promise.all([loadJSON("./data/shared/partners.json", null), loadAllSeasons(SEASONS, ["teams"])]);
  if (!data) throw new Error("partners.json could not be loaded");
  sponsors = data.sponsors || [];
  partners = data.partners || [];
  teams = new Map(seasons.flatMap((item) => (item.teams || []).map((team) => [`${item.year}|${team.id}`, team])));
  render();
}

init().catch((error) => {
  console.error("Could not load sponsors", error);
  root.innerHTML = emptyPage("LSL Sponsors", "The sponsors could not be loaded. Check your internet and reload the page.");
});
