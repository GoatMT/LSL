import { loadJSON } from "../core/dataLoader.js?v=202701011652";
import { setupLayout } from "../core/layout.js?v=202701011652";
import { emptyPage, escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701011652";

setupLayout("rules.html");
setDocumentTitle("Rules");

const root = document.getElementById("page-root");

// The rules follow a Saturday from start to finish. Each rule in rules.json has a "when"
// (one of these ids) and a "who" list. A rule without them still shows, under "Any time".
const PHASES = [
  { id: "before", title: "Before you leave home" },
  { id: "arrive", title: "When you get to the field" },
  { id: "game", title: "During the game" },
  { id: "after", title: "After the final whistle" },
  { id: "any", title: "Any time" },
];
const READERS = [
  { id: "all", label: "Everyone" },
  { id: "players", label: "Players" },
  { id: "parents", label: "Parents" },
];

const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const phaseOf = (rule) => (PHASES.some((phase) => phase.id === rule.when) ? rule.when : "any");
const isFor = (rule, reader) => reader === "all" || !list(rule.who).length || list(rule.who).includes(reader);

// "09:15" and 20 minutes give "8:55 AM".
function arrivalTime(kickoff, minutesEarly) {
  const match = String(kickoff || "").match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "";
  const total = (Number(match[1]) * 60 + Number(match[2]) - minutesEarly + 1440) % 1440;
  const hour = Math.floor(total / 60);
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

function renderTop(data) {
  const early = Number(data.arrivalMinutes) || 0;
  return `
    <section class="rulebook-top">
      <div class="rulebook-intro">
        <h1>${escapeHTML(data.title || "Rules")}</h1>
        <p>${escapeHTML(data.subtitle || "")}</p>
        ${data.updated ? `<small>Updated ${escapeHTML(data.updated)}</small>` : ""}
      </div>
      ${early ? `
        <div class="rulebook-clock">
          <label for="rulebook-kickoff">My game starts at</label>
          <input id="rulebook-kickoff" type="time" value="09:15" step="300">
          <span>Be at the field by</span>
          <output id="rulebook-arrive" for="rulebook-kickoff">${arrivalTime("09:15", early)}</output>
          <p>That is ${early} minutes early. Referees start on time and will not wait for late players.</p>
        </div>` : ""}
    </section>
  `;
}

function renderShortVersion(items) {
  if (!items.length) return "";
  return `
    <section class="rulebook-short" aria-label="The short version">
      <dl>${items.map((item) => `<div><dt>${escapeHTML(item.label)}</dt><dd>${escapeHTML(item.value)}</dd></div>`).join("")}</dl>
    </section>
  `;
}

function renderReaders(rules) {
  return `
    <div class="rulebook-readers" role="group" aria-label="Show rules for">
      ${READERS.map((reader) => `<button type="button" data-rules-for="${reader.id}" aria-pressed="false">${reader.label} <small>${rules.filter((rule) => isFor(rule, reader.id)).length}</small></button>`).join("")}
    </div>
  `;
}

// Who may stand where, as a small pitch. It says the same as the "Grass Access" rule.
function renderGrassMap() {
  const people = (names) => `<ul>${names.map((name) => `<li>${name}</li>`).join("")}</ul>`;
  return `
    <figure class="grass-map">
      <div class="grass-map-off">
        <strong>Off the grass</strong>
        ${people(["Parents", "Spectators", "Players waiting for their game"])}
      </div>
      <div class="grass-map-on">
        <svg viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
          <path pathLength="1" d="M300 0V220M0 50H84V170H0M600 50H516V170H600"/><ellipse pathLength="1" cx="300" cy="110" rx="62" ry="62"/>
        </svg>
        <strong>On the grass</strong>
        ${people(["Players in this game", "Coaches", "Referees", "Volunteers"])}
      </div>
      <figcaption>Who can be where while a game is being played</figcaption>
    </figure>
  `;
}

function renderRule(rule) {
  return `
    <article class="rulebook-rule" data-who="${escapeHTML(list(rule.who).join(" "))}">
      <h3>${escapeHTML(rule.title || "League rule")}</h3>
      <div>
        ${list(rule.body).map((line) => `<p>${escapeHTML(line)}</p>`).join("")}
        ${rule.penalty ? `<p class="rulebook-penalty${/red card/i.test(rule.penalty) ? " is-red" : ""}">${escapeHTML(rule.penalty)}</p>` : ""}
        ${rule.link?.href ? `<a class="button secondary small" href="${escapeHTML(rule.link.href)}">${escapeHTML(rule.link.label || "Open")}</a>` : ""}
      </div>
    </article>
  `;
}

function renderPhases(rules) {
  return PHASES.map((phase) => {
    const own = rules.filter((rule) => phaseOf(rule) === phase.id);
    if (!own.length) return "";
    return `
      <section class="rulebook-phase" data-phase="${phase.id}" aria-labelledby="phase-${phase.id}">
        <h2 id="phase-${phase.id}">${phase.title}</h2>
        <div class="rulebook-list">
          ${phase.id === "game" ? renderGrassMap() : ""}
          ${own.map(renderRule).join("")}
        </div>
      </section>
    `;
  }).join("");
}

function renderSuspensions(data) {
  const items = list(data.suspensions);
  return `
    <section class="rulebook-suspensions" aria-labelledby="suspensions-title">
      <div>
        <h2 id="suspensions-title">Suspensions</h2>
        <p>${escapeHTML(items.length ? data.suspensionsNote || "" : "No player suspensions are posted right now.")}</p>
      </div>
      ${items.map((item) => `
        <article>
          <h3>${item.playerId ? `<a href="./player.html?id=${encodeURIComponent(item.playerId)}">${escapeHTML(item.title)}</a>` : escapeHTML(item.title)}</h3>
          <strong>${escapeHTML(item.status || "Suspension")}</strong>
          ${list(item.body).map((line) => `<p>${escapeHTML(line)}</p>`).join("")}
        </article>`).join("")}
    </section>
  `;
}

function showFor(reader) {
  root.querySelectorAll("[data-rules-for]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.rulesFor === reader)));
  root.querySelectorAll(".rulebook-rule").forEach((rule) => {
    const who = rule.dataset.who.split(" ").filter(Boolean);
    rule.hidden = !isFor({ who }, reader);
  });
  root.querySelectorAll(".rulebook-phase").forEach((phase) => {
    phase.hidden = !phase.querySelector(".rulebook-rule:not([hidden])");
  });
}

function hydrate(data) {
  const asked = new URLSearchParams(window.location.search).get("for");
  showFor(READERS.some((reader) => reader.id === asked) ? asked : "all");

  root.querySelector(".rulebook-readers").addEventListener("click", (event) => {
    const button = event.target.closest("[data-rules-for]");
    if (!button) return;
    const reader = button.dataset.rulesFor;
    // The address remembers the choice, so a coach can send parents straight to their rules.
    window.history.replaceState(null, "", reader === "all" ? "./rules.html" : `./rules.html?for=${reader}`);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!document.startViewTransition || still) showFor(reader);
    else document.startViewTransition(() => showFor(reader)).ready.catch(() => {});
  });

  const kickoff = document.getElementById("rulebook-kickoff");
  kickoff?.addEventListener("input", () => {
    document.getElementById("rulebook-arrive").textContent = arrivalTime(kickoff.value, Number(data.arrivalMinutes)) || "Pick a time";
  });
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading rules...");
  try {
    const data = await loadJSON("./data/shared/rules.json", null);
    if (!data) throw new Error("Rules are unavailable");
    const rules = list(data.sections);
    root.innerHTML = `
      ${renderTop(data)}
      ${renderShortVersion(list(data.summary))}
      ${renderReaders(rules)}
      <div class="rulebook-day">${renderPhases(rules)}</div>
      ${renderSuspensions(data)}
    `;
    hydrate(data);
  } catch (error) {
    console.error("Could not load rules", error);
    root.innerHTML = emptyPage("LSL Rules", "The rules could not be loaded. Check your internet and reload the page.");
  }
}

init();
