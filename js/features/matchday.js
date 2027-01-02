import { gameHref } from "../../components/matchCard.js?v=202701020337";
import { SITE } from "../core/config.js?v=202701020337";
import { getMatchTeams } from "../core/leagueEngine.js?v=202701020337";
import { escapeHTML as esc, formatDate } from "../core/utils.js?v=202701020337";
import { fixtureState, kickoff, leagueMinute, pickKey, pickPoints, validPick } from "../models/matchday.js?v=202701020337";

const prefix = "lsl-score-pick-v1:";

function readPick(year, match) {
  try {
    const pick = JSON.parse(localStorage.getItem(prefix + pickKey(year, match)));
    return validPick(pick) ? pick : null;
  } catch {
    return null;
  }
}

function pickText(match, pick) {
  const points = pickPoints(match, pick);
  return "Your pick: " + pick.home + " : " + pick.away + " &middot; " +
    (points !== null ? points + (points === 1 ? " point" : " points") :
      fixtureState(match) === "open" ? "Editable" : /cancel|default|forfeit/i.test(match.status) ? "Void" : "Not scored");
}

function directions(data, match) {
  const custom = match.venue || match.location || match.address;
  const venue = custom ? match.venue || match.location : data.event?.venue;
  const address = custom ? match.address : data.event?.address;
  const place = [venue, address].filter(Boolean).join(", ") || SITE.venue;
  if (/^(tba|tbd|to be announced)$/i.test(place)) return "<span>Venue to be announced</span>";
  const query = encodeURIComponent(address || place);
  const route = "https://www.google.com/maps/dir/?api=1&destination=" + query + "&travelmode=";
  const links = [
    ["Drive", route + "driving"], ["Transit", route + "transit"],
    ["Parking nearby", "https://www.google.com/maps/search/?api=1&query=parking+near+" + query],
    ["Toronto weather", "https://weather.gc.ca/en/location/index.html?coords=43.689%2C-79.277"],
  ];
  return `<span>${esc(place)}</span><div class="md-links">${links.map(([label, href]) =>
    `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${label}</a>`).join("")}</div>`;
}

// Watch only when an open fixture is on screen. Refresh once at its deadline.
export function watchKickoff(root, refresh) {
  let timer;
  function check() {
    clearTimeout(timer);
    const next = [...root.querySelectorAll("[data-md-start]")].map(el => el.dataset.mdStart).sort()[0];
    if (!next) return;
    if (next <= leagueMinute()) {
      refresh();
      return;
    }
    timer = setTimeout(check, 60000 - Date.now() % 60000 + 25);
  }
  window.addEventListener("pageshow", check);
  document.addEventListener("visibilitychange", check);
  return check;
}

export function essentials(data, match, onGame = false) {
  const state = fixtureState(match);
  if (!["open", "changed", "untimed"].includes(state)) return "";
  const previous = [match.previousDate && formatDate(match.previousDate), match.previousTime].filter(Boolean).join(" ");
  const notice = [state === "changed" || /rescheduled/i.test(match.status) ? match.status : "",
    previous && "Previously " + previous, match.scheduleChange || match.changeNote].filter(Boolean).join(" / ");
  const pick = !onGame && state === "open" && readPick(data.year, match);
  return `<div class="md-plan"${state === "open" ? ` data-md-start="${kickoff(match)}"` : ""}>
    ${notice ? `<strong class="md-alert">${esc(notice)}</strong>` : ""}
    ${state === "changed" ? "" : `<div class="md-place"><strong>${esc(formatDate(match.date))} &middot; ${state === "open" ? esc(match.time) + " ET" : "Kickoff TBA"}</strong>${directions(data, match)}</div>`}
    ${!onGame && state === "open" ? `<a class="button primary" href="${esc(gameHref(match, data.year))}#prediction">${pick ? "Edit pick " + pick.home + " : " + pick.away : "Predict score"}</a>` : ""}
  </div>`;
}

export function mountPrediction(host, data, match, home, away) {
  const key = prefix + pickKey(data.year, match);
  let state;
  function draw(message = "") {
    state = fixtureState(match);
    const pick = readPick(data.year, match);
    host.hidden = state !== "open" && !pick && !message;
    if (host.hidden) return;
    host.innerHTML = `<div class="md-title"><h2>Score prediction</h2><a href="./my-lsl.html#picks">My predictions</a></div>
      ${state === "open" ? `<p>3 points for the exact score, 1 for the right outcome, including a draw. Shootouts excluded.</p>
        <form class="md-form">
          ${[["home", home], ["away", away]].map(([side, name]) => `<label>${esc(name)}
            <input name="${side}" type="number" inputmode="numeric" min="0" max="99" step="1" required value="${pick?.[side] ?? ""}"></label>`).join("")}
          <button class="button primary" type="submit">${pick ? "Update" : "Save"} prediction</button>
        </form>
        <small>Just for fun. Saved on this device until you clear site data. Edits close at kickoff (Toronto time).</small>` : ""}
      <p role="status">${esc(message)} ${pick ? pickText(match, pick) : ""}</p>`;
  }
  host.addEventListener("submit", event => {
    event.preventDefault();
    const saved = Date.now();
    if (fixtureState(match, leagueMinute(saved)) !== "open") return draw("Predictions closed.");
    const inputs = event.target.elements;
    const pick = { home: inputs.home.valueAsNumber, away: inputs.away.valueAsNumber, saved };
    if (!validPick(pick)) return;
    try {
      localStorage.setItem(key, JSON.stringify(pick));
    } catch {
      host.querySelector("[role=status]").textContent = "Unable to save. Allow site storage and try again.";
      return;
    }
    draw("Saved.");
    host.querySelector("button")?.focus({ preventScroll: true });
  });
  draw();
  if (window.location.hash === "#prediction" && !host.hidden) host.scrollIntoView({ block: "center" });
  window.addEventListener("storage", event => { if (event.key === key || !event.key) draw(); });
  window.addEventListener("pageshow", event => { if (event.persisted) draw(); });
  watchKickoff(document, () => {
    document.querySelector(".md-plan")?.remove();
    draw("Predictions closed.");
  })();
}

export function fixtureLink(data, match, pick = null) {
  const { home, away } = getMatchTeams(data, match);
  const final = fixtureState(match) === "final";
  const side = (team, fallback, score) => `<span class="md-side">
    ${team?.logo ? `<img loading="lazy" src="${esc(team.logo)}" alt="">` : ""}
    <strong>${esc(team?.name || fallback)}</strong>${final ? `<b>${score}</b>` : ""}</span>`;
  return `<a class="md-game" href="${esc(gameHref(match, data.year))}${pick ? "#prediction" : ""}">
    <small>${esc([formatDate(match.date), match.division, final ? "Final" : match.status].filter(Boolean).join(" / "))}</small>
    ${side(home, match.homeTeamName, match.homeScore)}${side(away, match.awayTeamName, match.awayScore)}
    ${pick ? `<strong class="md-earned">${pickText(match, pick)}</strong>` : ""}
  </a>`;
}

export function predictionHistory(seasons) {
  const games = [];
  let points = 0;
  for (const data of seasons) {
    for (const match of data.matches) {
      const pick = readPick(data.year, match);
      if (!pick) continue;
      games.push({ data, match, pick });
      points += pickPoints(match, pick) ?? 0;
    }
  }
  games.sort((a, b) => b.pick.saved - a.pick.saved);
  return `<section id="picks" class="section-panel md-section">
    <div class="md-title"><h2>My predictions</h2><strong>${points} ${points === 1 ? "point" : "points"}</strong></div>
    ${games.length ? `<div class="md-games">${games.map(({data, match, pick}) => fixtureLink(data, match, pick)).join("")}</div>`
    : "<p>Pick a score before kickoff. Points count only after the league publishes a final score.</p>"}
    <a class="text-link" href="./matches.html?season=${SITE.upcomingSeason}">Browse ${SITE.upcomingSeason} matches &rarr;</a>
  </section>`;
}
