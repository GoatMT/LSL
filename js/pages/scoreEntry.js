import { SITE } from "../core/config.js?v=202701020314";
import { loadSeasonData } from "../core/dataLoader.js?v=202701020314";
import { playerTeamForMatch } from "../core/leagueEngine.js?v=202701020314";
import { setupLayout } from "../core/layout.js?v=202701020314";
import { escapeHTML, formatDate, initials, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020314";
import { addGame, applyBracketResult, applyResult, fileText, matchFilePath } from "../models/scoreEdits.js?v=202701020314";

// Score entry. Results are written into the league's own match files, either
// straight into the site folder on this computer or as a downloaded file.
// Nothing here can change the live site: that happens when the files are uploaded.
setupLayout("admin.html");
setDocumentTitle("Score Entry");

const root = document.getElementById("page-root");
const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const canSaveToFolder = "showDirectoryPicker" in window;
const state = { season: SITE.defaultSeason, division: "Seniors", matchId: "", data: null, file: null, draft: null, adding: false, folder: null, done: null, error: "" };

const teamOf = (id) => toList(state.data?.teams).find((team) => team.id === id);
const teamName = (id) => teamOf(id)?.name || "Team to be decided";
const matches = () => toList(state.file?.matches).filter((match) => !match.activityTitle && (match.division || state.division) === state.division);
const currentMatch = () => matches().find((match) => match.id === state.matchId);
const hasScore = (match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore);

// ---------- Loading ----------

async function fetchFile(path) {
  const response = await fetch(`./${path}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not open ${path}.`);
  return response.json();
}

async function openSeason() {
  Object.assign(state, { matchId: "", draft: null, adding: false, done: null, error: "", data: null, file: null });
  render();
  try {
    const [data, file] = await Promise.all([loadSeasonData(state.season), fetchFile(matchFilePath(state.season, state.division))]);
    Object.assign(state, { data, file });
  } catch (error) {
    state.error = error.message;
  }
  render();
}

function openMatch(id) {
  const match = matches().find((item) => item.id === id);
  state.matchId = match ? id : "";
  state.done = null;
  state.error = "";
  state.draft = match && {
    homeScore: match.homeScore ?? "",
    awayScore: match.awayScore ?? "",
    penalties: match.penalties ? { ...match.penalties } : null,
    scorers: toList(match.scorers ?? match.goalscorers).map((event) => ({ ...event })),
    assists: toList(match.assists).map((event) => ({ ...event })),
    notes: toList(match.notes ?? match.note).join("\n"),
  };
}

// ---------- Drawing ----------

function renderPicker() {
  const options = (values, chosen) => values.map((value) => `<option${value === chosen ? " selected" : ""}>${value}</option>`).join("");
  const byWeek = new Map();
  matches().forEach((match) => {
    const label = match.stage === "playoffs" ? "Playoffs" : match.stage === "exhibition" ? "Exhibition" : `Week ${match.week}`;
    byWeek.set(label, [...(byWeek.get(label) || []), match]);
  });
  const groups = [...byWeek].map(([label, list]) => `<optgroup label="${escapeHTML(label)}">${list.map((match) => `<option value="${escapeHTML(match.id)}"${match.id === state.matchId ? " selected" : ""}>${escapeHTML(`${teamName(match.homeTeamId)} vs ${teamName(match.awayTeamId)}${hasScore(match) ? ` (${match.homeScore}-${match.awayScore})` : " (no score yet)"}`)}</option>`).join("")}</optgroup>`).join("");
  return `
    <section class="section-panel score-picker">
      <label>Season<select data-season>${options(SITE.seasons, state.season)}</select></label>
      <label>Division<select data-division>${options(["Seniors", "Juniors"], state.division)}</select></label>
      <label class="is-wide">Game<select data-match${state.file ? "" : " disabled"}><option value="">${matches().length ? "Choose a game" : "No games in this season yet"}</option>${groups}</select></label>
      <button type="button" class="button secondary" data-add${state.file ? "" : " disabled"}>Add a new game</button>
    </section>`;
}

function renderAdd() {
  const teams = toList(state.data.teams).filter((team) => !team.division || team.division === state.division);
  if (teams.length < 2) return `<section class="section-panel"><h2>Add a new game</h2><p>There are no ${escapeHTML(state.division)} teams recorded for ${escapeHTML(state.season)} yet. Add the teams first, then come back here.</p></section>`;
  const options = `<option value="">Choose</option>${teams.map((team) => `<option value="${escapeHTML(team.id)}">${escapeHTML(team.name)}</option>`).join("")}`;
  return `
    <section class="section-panel">
      <h2>Add a new game</h2>
      <form class="score-add" data-new-game>
        <label>Home team<select name="home" required>${options}</select></label>
        <label>Away team<select name="away" required>${options}</select></label>
        <label>Week<input name="week" type="number" min="1" max="30" required></label>
        <label>Date<input name="date" type="date" required></label>
        <label>Time (optional)<input name="time" placeholder="9:00 AM - 9:45 AM"></label>
        <button type="submit" class="button primary">${canSaveToFolder ? "Save this game" : "Download the new file"}</button>
      </form>
    </section>`;
}

function teamHead(id) {
  const team = teamOf(id);
  return `${team?.logo ? `<img src="${escapeHTML(team.logo)}" alt="" style="background-color:${escapeHTML(team.logoBg || "#ffffff")}">` : `<span class="score-initials" aria-hidden="true">${escapeHTML(initials(teamName(id)))}</span>`}<strong>${escapeHTML(teamName(id))}</strong>`;
}

function renderSide(side, match) {
  const id = match[`${side}TeamId`];
  return `
    <div class="score-side">
      ${teamHead(id)}
      <div class="score-stepper">
        <button type="button" data-step="${side}" data-by="-1" aria-label="One goal less for ${escapeHTML(teamName(id))}">−</button>
        <input type="number" min="0" max="50" inputmode="numeric" data-score="${side}" value="${escapeHTML(state.draft[`${side}Score`])}" aria-label="${escapeHTML(teamName(id))} goals">
        <button type="button" data-step="${side}" data-by="1" aria-label="One goal more for ${escapeHTML(teamName(id))}">+</button>
      </div>
    </div>`;
}

// Which side a recorded goal or assist belongs to, when the records say.
function sideOf(event, match) {
  const player = toList(state.data.players).find((item) => item.id === event.playerId);
  const teamId = event.teamId || (player && playerTeamForMatch(player, match));
  return teamId === match.homeTeamId ? "home" : teamId === match.awayTeamId ? "away" : "";
}

function renderPeople(kind, title, unit, match) {
  const column = (side) => {
    const id = match[`${side}TeamId`];
    const roster = toList(state.data.players).filter((player) => playerTeamForMatch(player, match) === id).sort((a, b) => a.name.localeCompare(b.name));
    const rows = state.draft[kind]
      .map((event, index) => ({ event, index }))
      .filter(({ event }) => (sideOf(event, match) || "home") === side)
      .map(({ event, index }) => {
        const listed = roster.some((player) => player.id === event.playerId);
        return `
          <li>
            ${listed || (!event.playerId && !event.name)
              ? `<select data-person="${kind}" data-index="${index}" aria-label="Player"><option value="">Choose a player</option>${roster.map((player) => `<option value="${escapeHTML(player.id)}"${player.id === event.playerId ? " selected" : ""}>${escapeHTML(player.name)}</option>`).join("")}</select>`
              : `<span>${escapeHTML(event.name || event.playerId)}</span>`}
            <input type="number" min="1" max="20" inputmode="numeric" value="${Number(event[kind === "scorers" ? "goals" : "assists"]) || 1}" data-count="${kind}" data-index="${index}" aria-label="${unit}s">
            <button type="button" data-drop="${kind}" data-index="${index}" aria-label="Remove ${escapeHTML(event.name || "this player")}">×</button>
          </li>`;
      })
      .join("");
    return `<div><ul>${rows}</ul><button type="button" class="button secondary small" data-more="${kind}" data-side="${side}">Add ${unit === "goal" ? "a goal scorer" : "an assist"} for ${escapeHTML(teamName(id))}</button></div>`;
  };
  return `<fieldset class="score-people"><legend>${title}</legend>${column("home")}${column("away")}</fieldset>`;
}

// Says what is still missing, without stopping a save: many sheets have goals
// with no scorer written down.
function checks(match) {
  const notes = [];
  ["home", "away"].forEach((side) => {
    const goals = state.draft.scorers.filter((event) => sideOf(event, match) === side).reduce((sum, event) => sum + (Number(event.goals) || 1), 0);
    const score = Number(state.draft[`${side}Score`]);
    if (state.draft[`${side}Score`] === "" || goals === score) return;
    const name = teamName(match[`${side}TeamId`]);
    notes.push(goals > score ? `${name} has ${goals} goals listed but a score of ${score}.` : `${score - goals} of ${name}'s goals ${score - goals === 1 ? "has" : "have"} no scorer listed.`);
  });
  return notes;
}

function renderForm(match) {
  const level = state.draft.homeScore !== "" && state.draft.homeScore === state.draft.awayScore;
  const pens = state.draft.penalties || { homeScore: "", awayScore: "" };
  return `
    <section class="section-panel">
      <form class="score-form" data-result>
        <p class="score-when">${escapeHTML([match.label, match.date ? formatDate(match.date) : "", match.time].filter(Boolean).join(", "))}</p>
        <div class="score-board">${renderSide("home", match)}${renderSide("away", match)}</div>
        ${match.stage === "playoffs" && level ? `<fieldset class="score-pens"><legend>Penalty shootout</legend><label>${escapeHTML(teamName(match.homeTeamId))}<input type="number" min="0" max="30" data-pens="homeScore" value="${escapeHTML(pens.homeScore)}"></label><label>${escapeHTML(teamName(match.awayTeamId))}<input type="number" min="0" max="30" data-pens="awayScore" value="${escapeHTML(pens.awayScore)}"></label></fieldset>` : ""}
        ${renderPeople("scorers", "Goals", "goal", match)}
        ${renderPeople("assists", "Assists", "assist", match)}
        <label>Match notes, one per line<textarea rows="4" data-notes>${escapeHTML(state.draft.notes)}</textarea></label>
        <ul class="score-checks" data-checks>${checks(match).map((note) => `<li>${escapeHTML(note)}</li>`).join("")}</ul>
        <button type="submit" class="button primary">${canSaveToFolder ? "Save result" : "Download the updated file"}</button>
      </form>
    </section>`;
}

function renderDone() {
  if (!state.done) return "";
  const list = state.done.files.map((path) => `<li><code>${escapeHTML(path)}</code></li>`).join("");
  return `
    <section class="section-panel score-done" role="status" tabindex="-1">
      <h2>${state.done.saved ? "Saved" : "Downloaded"}</h2>
      <p>${state.done.saved ? "These files in your site folder are updated:" : "Put each file in this place in your site folder, replacing the old one:"}</p>
      <ul>${list}</ul>
      <p>To show it on the live site, upload the same ${state.done.files.length === 1 ? "file" : "files"} to GitHub the way you normally update the site.</p>
      ${state.done.note ? `<p>${escapeHTML(state.done.note)}</p>` : ""}
    </section>`;
}

function render() {
  const match = currentMatch();
  root.innerHTML = `
    <header class="admin-head"><h1>Score Entry</h1><p>${canSaveToFolder ? "Choose a game, enter the result and save. The first time, you pick the folder that holds the site." : "Choose a game, enter the result and download the updated file. In Chrome or Edge on a computer it can save straight into the site folder."}</p></header>
    ${renderPicker()}
    ${state.error ? `<p class="admin-note is-bad" role="alert">${escapeHTML(state.error)}</p>` : ""}
    ${renderDone()}
    ${!state.file && !state.error ? statusMessage("loading", "Loading games...") : state.adding ? renderAdd() : match ? renderForm(match) : ""}`;
}

// ---------- Saving ----------

async function openPath(path) {
  let folder = state.folder;
  const parts = path.split("/");
  for (const name of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(name);
  return folder.getFileHandle(parts.at(-1));
}

async function pickFolder(path) {
  if (state.folder) return;
  const folder = await window.showDirectoryPicker({ id: "lsl-site", mode: "readwrite" });
  state.folder = folder;
  try {
    await openPath(path);
    await folder.getFileHandle("index.html");
  } catch {
    state.folder = null;
    throw new Error("That is not the site folder. Choose the folder that has index.html and the data folder inside it.");
  }
}

// edits: [{ path, change(current) }]. The newest copy of each file is read right
// before it is changed, so a save never brings back old results.
async function saveFiles(edits) {
  if (canSaveToFolder) await pickFolder(edits[0].path);
  const ready = [];
  for (const { path, change } of edits) {
    const handle = canSaveToFolder ? await openPath(path) : null;
    const current = handle ? JSON.parse(await (await handle.getFile()).text()) : await fetchFile(path);
    const next = change(current);
    if (next) ready.push({ path, handle, next });
  }
  for (const { path, handle, next } of ready) {
    if (handle) {
      const writer = await handle.createWritable();
      await writer.write(fileText(next));
      await writer.close();
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([fileText(next)], { type: "application/json" }));
      link.download = path.split("/").at(-1);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }
  }
  state.file = ready[0].next;
  return { saved: canSaveToFolder, files: ready.map((item) => item.path) };
}

async function run(work) {
  state.error = "";
  state.done = null;
  root.querySelectorAll("button[type=submit]").forEach((button) => {
    button.disabled = true;
  });
  try {
    state.done = await work();
  } catch (error) {
    // Closing the folder window is not a problem worth reporting.
    if (error.name !== "AbortError") state.error = error.name === "NotAllowedError" ? "The browser was not allowed to change that folder. Press save again and choose Allow." : error.message;
  }
  render();
  (root.querySelector(".score-done") || root.querySelector("[role=alert]"))?.scrollIntoView({ block: "center" });
}

function readResult(match) {
  const { draft } = state;
  const [homeScore, awayScore] = [draft.homeScore, draft.awayScore];
  if (![homeScore, awayScore].every((value) => Number.isInteger(value) && value >= 0)) throw new Error("Enter a score for both teams.");
  const people = (kind, key) => {
    if (draft[kind].some((event) => !event.playerId && !event.name)) throw new Error("Choose a player in every row, or remove the empty row.");
    return draft[kind].map((event) => ({ ...event, [key]: Number(event[key]) || 1 }));
  };
  let penalties = null;
  if (match.stage === "playoffs" && homeScore === awayScore) {
    penalties = draft.penalties;
    if (!penalties || ![penalties.homeScore, penalties.awayScore].every(Number.isInteger) || penalties.homeScore === penalties.awayScore) throw new Error("This playoff game is level. Enter the penalty shootout score so a winner can be recorded.");
  }
  return { homeScore, awayScore, penalties, scorers: people("scorers", "goals"), assists: people("assists", "assists"), notes: draft.notes.split("\n").map((line) => line.trim()).filter(Boolean) };
}

// ---------- Events ----------

root.addEventListener("change", (event) => {
  const { target } = event;
  if (target.matches("[data-season]")) state.season = target.value;
  if (target.matches("[data-division]")) state.division = target.value;
  if (target.matches("[data-season], [data-division]")) openSeason();
  if (target.matches("[data-match]")) {
    state.adding = false;
    openMatch(target.value);
    render();
    root.querySelector("[data-match]").focus();
  }
  if (target.matches("[data-person]")) {
    const player = state.data.players.find((item) => item.id === target.value);
    const row = state.draft[target.dataset.person][target.dataset.index];
    if (player) Object.assign(row, { playerId: player.id, name: player.name });
    else {
      delete row.playerId;
      delete row.name;
    }
  }
  if (target.matches("[data-score]")) render();
});

function refreshChecks() {
  root.querySelector("[data-checks]").innerHTML = checks(currentMatch()).map((note) => `<li>${escapeHTML(note)}</li>`).join("");
}

root.addEventListener("input", ({ target }) => {
  if (!state.draft) return;
  const value = target.value === "" ? "" : Number(target.value);
  if (target.matches("[data-score]")) state.draft[`${target.dataset.score}Score`] = value;
  else if (target.matches("[data-pens]")) state.draft.penalties = { homeScore: "", awayScore: "", ...state.draft.penalties, [target.dataset.pens]: value };
  else if (target.matches("[data-count]")) state.draft[target.dataset.count][target.dataset.index][target.dataset.count === "scorers" ? "goals" : "assists"] = value;
  else if (target.matches("[data-notes]")) state.draft.notes = target.value;
  else return;
  refreshChecks();
});

root.addEventListener("click", (event) => {
  const button = event.target.closest("button[type=button]");
  if (!button) return;
  const { step, by, more, side, drop, index } = button.dataset;
  let focus = "";
  if (button.matches("[data-add]")) {
    Object.assign(state, { adding: true, matchId: "", draft: null, done: null, error: "" });
    focus = "[name=home]";
  } else if (step) {
    const key = `${step}Score`;
    state.draft[key] = Math.max(0, (Number(state.draft[key]) || 0) + Number(by));
    focus = `[data-step="${step}"][data-by="${by}"]`;
  } else if (more) {
    state.draft[more].push({ teamId: currentMatch()[`${side}TeamId`], [more === "scorers" ? "goals" : "assists"]: 1 });
    focus = `[data-person="${more}"][data-index="${state.draft[more].length - 1}"]`;
  } else if (drop) {
    state.draft[drop].splice(Number(index), 1);
    focus = `[data-more="${drop}"]`;
  } else return;
  render();
  root.querySelector(focus)?.focus({ preventScroll: true });
});

root.addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target.matches("[data-new-game]")) {
    const fields = event.target.elements;
    const game = { season: state.season, division: state.division, week: Number(fields.week.value), date: fields.date.value, time: fields.time.value.trim(), homeTeamId: fields.home.value, awayTeamId: fields.away.value };
    run(async () => {
      if (game.homeTeamId === game.awayTeamId) throw new Error("Choose two different teams.");
      let added = "";
      const done = await saveFiles([{ path: matchFilePath(state.season, state.division), change: (file) => {
        const next = addGame(file, game);
        added = next.game.id;
        return next.file;
      } }]);
      state.adding = false;
      openMatch(added);
      return done;
    });
  }
  if (event.target.matches("[data-result]")) {
    const match = currentMatch();
    run(async () => {
      const result = readResult(match);
      const edits = [{ path: matchFilePath(state.season, state.division), change: (file) => applyResult(file, match.id, result) }];
      const playoff = match.stage === "playoffs";
      if (playoff) edits.push({ path: matchFilePath(state.season, state.division, "playoffs"), change: (file) => applyBracketResult(file, match, result) });
      const done = await saveFiles(edits);
      openMatch(match.id);
      return { ...done, note: playoff ? (done.files.length > 1 ? "The champion and awards are still written by hand in playoffs.json and awards.json." : "This game is not in the playoff bracket file yet, so the bracket did not change.") : "" };
    });
  }
});

openSeason();
