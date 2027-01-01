import { setupLayout } from "../core/layout.js?v=202701011535";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701011535";
import { matchToCalendarEvent, parseCalendarDateKey, renderCalendarDownloadButton } from "../features/calendarLinks.js?v=202701011535";
import { EXPECTED_LEAGUE_DATES } from "../core/seasonDates.js?v=202701011535";
import { scheduleMatches } from "../models/tournamentData.js?v=202701011535";
import { getMatchTeams, regularSeasonGameLabel } from "../core/leagueEngine.js?v=202701011535";
import { escapeHTML, formatDate, matchesPageHref, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701011535";

setupLayout("calendar.html");

const root = document.getElementById("page-root");
const eventOptions = [["all", "All Events"], ["match", "Matches"], ["tournament", "Tournament"], ["activity", "League Activities"], ["planning", "2027 Planning"]];
let allEvents = [];
let seasonNotes = [];
let filters = { year: "All", division: "All", type: "all" };
let currentMonth = new Date(2026, 7, 1);
let selectedDate = "";

function tournamentDateKey(tournament) {
  const event = tournament?.event || {};
  return parseCalendarDateKey(event.isoDate) || parseCalendarDateKey(event.date || event.dates);
}

function createTournamentEvents(tournament) {
  const event = tournament?.event || {};
  const year = String(tournament?.season || "");
  const date = tournamentDateKey(tournament);
  if (!year || !date) return [];
  const source = { year, event: { venue: event.venue, address: event.address } };
  const eventHref = `./tournament.html?season=${encodeURIComponent(year)}`;
  const dayEvent = matchToCalendarEvent({
    id: `imt-${year}-event`,
    date,
    time: event.time || event.schedule || "",
    activityTitle: event.name || "Inter-Madrasah Soccer Tournament",
    division: "Inter-Madrasah",
    label: "Tournament Day",
  }, source);
  const entries = dayEvent ? [{
    ...dayEvent,
    year,
    division: "Inter-Madrasah",
    type: "tournament",
    stage: "tournament",
    dateKey: date,
    timeLabel: event.time || event.schedule || "Time not listed",
    label: "Tournament Day",
    href: `${eventHref}#home`,
    score: "",
  }] : [];

  scheduleMatches(tournament).forEach((match) => {
    const calendarEvent = matchToCalendarEvent({
      ...match,
      date,
      division: "Inter-Madrasah",
      label: `${match.round || "Tournament"} | ${match.label || "Match"}`,
    }, source, { home: match.homeTeamName, away: match.awayTeamName });
    if (!calendarEvent) return;
    const hasScore = match.homeScore != null && match.homeScore !== "" && match.awayScore != null && match.awayScore !== "" &&
      Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore));
    const score = hasScore ? `${match.homeScore}-${match.awayScore}` : "";
    entries.push({
      ...calendarEvent,
      description: score ? `${calendarEvent.description} Final score: ${score}.` : calendarEvent.description,
      year,
      division: "Inter-Madrasah",
      type: "tournament",
      stage: match.round || "tournament",
      matchId: match.id || "",
      dateKey: date,
      timeLabel: match.time || "Time not listed",
      label: `${match.round || "Tournament"} | ${match.label || "Match"}`,
      href: `${eventHref}#schedule`,
      score,
    });
  });
  return entries;
}

function createCalendarEvents(seasons, tournaments = []) {
  const events = seasons.flatMap((data) => (data.matches || []).map((match) => {
    const teams = getMatchTeams(data, match);
    const event = matchToCalendarEvent(match, data, { home: teams.home?.name, away: teams.away?.name });
    if (!event) return null;
    const isActivity = Boolean(match.activityTitle);
    const label = match.stage === "regular" ? regularSeasonGameLabel(data.matches, match) : match.label || (match.stage === "playoffs" ? "Playoffs" : "League event");
    event.year = String(data.year);
    event.division = match.division || "LSL";
    event.type = isActivity ? "activity" : "match";
    event.stage = match.stage || "";
    event.matchId = match.id || "";
    event.dateKey = match.date;
    event.timeLabel = match.time || "Time not listed";
    event.label = label;
    event.href = isActivity ? matchesPageHref(data.year, match) : match.id ? `./game.html?id=${encodeURIComponent(match.id)}&season=${encodeURIComponent(data.year)}` : "./matches.html";
    event.score = Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore) ? `${match.homeScore}-${match.awayScore}` : "";
    if (event.score) event.description = `${event.description} Final score: ${event.score}.`;
    return event;
  }).filter(Boolean));

  tournaments.forEach((tournament) => events.push(...createTournamentEvents(tournament)));

  EXPECTED_LEAGUE_DATES.forEach((item, index) => {
    const start = new Date(`${item.isoDate}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    events.push({
      uid: `lsl-planning-${index}-${item.isoDate}@lanternsoccerleague`,
      title: item.label,
      description: "Expected 2027 planning date. This is not a confirmed fixture.",
      start,
      end,
      allDay: true,
      year: "2027",
      division: "All",
      type: "planning",
      stage: "expected",
      dateKey: item.isoDate,
      timeLabel: "Time not listed",
      label: "Expected date",
      href: "./signup.html",
      score: "",
      location: "",
    });
  });
  return events.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}

function renderSeasonDateNotes() {
  return `
    <section class="section-panel calendar-archive-panel">
      <div class="section-head compact-head"><div><span class="eyebrow">Season Archive</span><h2>Past Season Dates</h2><p>Exact date notes preserved from season records.</p></div></div>
      <div class="calendar-archive-grid">${seasonNotes.map(({ year, event }) => {
        const details = [
          ["Season dates", event.dates],
          ["Schedule note", event.schedule],
          ["First day", event.firstDay],
          ["Registration deadline", event.registrationDeadline],
          ["Combine day", event.combineDay],
        ].filter(([, value]) => value);
        return `<article><h3>${escapeHTML(year)}</h3>${details.length ? `<dl>${details.map(([label, value]) => `<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>` : `<p class="source-note">No date notes published.</p>`}</article>`;
      }).join("")}</div>
    </section>
  `;
}

function visibleEvents() {
  return allEvents.filter((event) =>
    (filters.year === "All" || event.year === filters.year) &&
    (filters.division === "All" || event.division === filters.division || event.division === "All") &&
    (filters.type === "all" || event.type === filters.type)
  );
}

function moveToFilteredSeason() {
  const candidates = visibleEvents();
  if (!candidates.length) return;
  const now = new Date();
  const past = candidates.filter((event) => event.start <= now);
  const target = (past.length ? past : candidates).at(past.length ? -1 : 0);
  currentMonth = new Date(target.start.getFullYear(), target.start.getMonth(), 1);
}

function eventRows(events) {
  if (!events.length) return `<div class="empty-state">No published events for this date.</div>`;
  return `<div class="calendar-event-list">${events.map((event) => `
    <article class="calendar-event-row">
      <time datetime="${escapeHTML(event.dateKey)}"><strong>${escapeHTML(formatDate(event.dateKey))}</strong><span>${escapeHTML(event.timeLabel)}</span></time>
      <div><span class="eyebrow">${escapeHTML(event.year)} ${escapeHTML(event.division)} | ${escapeHTML(event.label)}</span><h3><a href="${escapeHTML(event.href)}">${escapeHTML(event.title)}</a></h3>${event.score ? `<span class="pill">${escapeHTML(event.score)}</span>` : ""}${event.location ? `<p class="source-note">${escapeHTML(event.location)}</p>` : ""}${event.description ? `<p>${escapeHTML(event.description)}</p>` : ""}</div>
    </article>`).join("")}</div>`;
}

function render(focusSelector = "") {
  const events = visibleEvents();
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const days = [];
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const monthEvents = events.filter((event) => event.start.getFullYear() === year && event.start.getMonth() === month);
  const eventDays = new Map();
  monthEvents.forEach((event) => eventDays.set(event.dateKey, (eventDays.get(event.dateKey) || 0) + 1));
  const totalDays = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  for (let index = 0; index < totalDays; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const count = eventDays.get(key) || 0;
    days.push(`<button type="button" class="calendar-day${date.getMonth() !== month ? " is-outside" : ""}${selectedDate === key ? " is-selected" : ""}${key === todayKey ? " is-today" : ""}${count ? " has-events" : ""}" data-calendar-day="${key}" aria-controls="calendar-selected-events" aria-label="${escapeHTML(formatDate(key))}${key === todayKey ? ", today" : ""}${count ? `, ${count} ${count === 1 ? "event" : "events"}` : ""}" aria-pressed="${selectedDate === key}"><span>${date.getDate()}</span>${count ? `<small>${count} ${count === 1 ? "event" : "events"}</small>` : ""}</button>`);
  }
  const dayEvents = selectedDate ? events.filter((event) => event.dateKey === selectedDate) : monthEvents;
  const download = renderCalendarDownloadButton(events, `lsl-calendar-${filters.year.toLowerCase()}-${filters.division.toLowerCase()}.ics`, "Download filtered calendar (.ics)");

  root.innerHTML = `
    <section class="section-panel feature-page-heading">
      <span class="eyebrow">Fixtures and League Dates</span><h1>LSL Calendar</h1>
      <p>Browse published match dates and league activities. Missing kickoff or end times are left unestimated; 2027 planning dates are clearly labeled expected.</p>
      <div class="calendar-filters">
        <label>Season<select id="calendar-year">${["All", "2024", "2025", "2026", "2027"].map((value) => `<option value="${value}"${filters.year === value ? " selected" : ""}>${value === "All" ? "All Years" : value}</option>`).join("")}</select></label>
        <label>Division<select id="calendar-division">${["All", "Seniors", "Juniors", "Inter-Madrasah"].map((value) => `<option value="${value}"${filters.division === value ? " selected" : ""}>${value === "All" ? "All Divisions" : value}</option>`).join("")}</select></label>
        <label>Event Type<select id="calendar-type">${eventOptions.map(([value, label]) => `<option value="${value}"${filters.type === value ? " selected" : ""}>${label}</option>`).join("")}</select></label>
        ${download}
      </div>
    </section>
    <section class="section-panel calendar-panel">
      <div class="calendar-month-head"><button type="button" class="button secondary" data-calendar-shift="-1" aria-label="Previous month">&#8592;</button><h2 id="calendar-month-title" tabindex="-1" aria-live="polite" aria-atomic="true">${escapeHTML(currentMonth.toLocaleDateString("en-CA", { month: "long", year: "numeric" }))}</h2><button type="button" class="button secondary" data-calendar-shift="1" aria-label="Next month">&#8594;</button></div>
      <div class="calendar-grid" role="group" aria-labelledby="calendar-month-title">
        ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<div class="calendar-weekday" aria-hidden="true">${day}</div>`).join("")}
        ${days.join("")}
      </div>
    </section>
    <section class="section-panel calendar-events-panel" id="calendar-selected-events" aria-live="polite"><div class="section-head compact-head"><div><span class="eyebrow">${selectedDate ? "Selected Day" : "This Month"}</span><h2 id="calendar-selected-day-title" tabindex="-1">${selectedDate ? escapeHTML(formatDate(selectedDate)) : "Events"}</h2><p>${dayEvents.length} published ${dayEvents.length === 1 ? "event" : "events"}</p></div>${selectedDate ? `<button type="button" class="button secondary" data-calendar-clear-day>Show Month</button>` : ""}</div>${eventRows(dayEvents)}</section>
    <p class="source-note">Downloads include dated fixtures, activities, and expected planning events. Past season ranges remain source notes, not invented calendar events. The calendar does not infer kickoff times or unpublished fixtures.</p>
    ${renderSeasonDateNotes()}
  `;

  root.querySelectorAll("[data-calendar-shift]").forEach((button) => button.addEventListener("click", () => {
    currentMonth = new Date(year, month + Number(button.dataset.calendarShift), 1);
    selectedDate = "";
    render(`[data-calendar-shift="${button.dataset.calendarShift}"]`);
  }));
  root.querySelectorAll("[data-calendar-day]").forEach((button) => button.addEventListener("click", () => {
    selectedDate = button.dataset.calendarDay || "";
    const selected = new Date(`${selectedDate}T00:00:00`);
    currentMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
    render("#calendar-selected-day-title");
  }));
  root.querySelector("[data-calendar-clear-day]")?.addEventListener("click", () => { selectedDate = ""; render("#calendar-month-title"); });
  root.querySelector("#calendar-year").addEventListener("change", (event) => { filters.year = event.target.value; selectedDate = ""; moveToFilteredSeason(); render("#calendar-year"); });
  root.querySelector("#calendar-division").addEventListener("change", (event) => { filters.division = event.target.value; selectedDate = ""; moveToFilteredSeason(); render("#calendar-division"); });
  root.querySelector("#calendar-type").addEventListener("change", (event) => { filters.type = event.target.value; selectedDate = ""; moveToFilteredSeason(); render("#calendar-type"); });

  if (focusSelector) {
    const focusTarget = root.querySelector(focusSelector);
    focusTarget?.focus({ preventScroll: true });
    focusTarget?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
}

async function init() {
  root.innerHTML = `<section class="section-panel">${statusMessage("loading", "Loading LSL calendar...")}</section>`;
  try {
    const [seasons, tournaments] = await Promise.all([
      loadAllSeasons(["2024", "2025", "2026"], ["teams", "matches"]),
      Promise.all(["2025", "2026"].map((year) => loadJSON(`./data/${year}/inter-madrasah-soccer-tournament/tournament.json`))),
    ]);
    allEvents = createCalendarEvents(seasons, tournaments.filter(Boolean));
    seasonNotes = seasons.map((season) => ({ year: String(season.year), event: season.event || {} }));
    moveToFilteredSeason();
    setDocumentTitle("LSL Calendar");
    render();
  } catch (error) {
    console.error("Could not load LSL calendar", error);
    root.innerHTML = `<section class="section-panel">${statusMessage("error", "The LSL calendar could not be loaded. Please try again.")}</section>`;
  }
}

init();
