import { setupLayout } from "../core/layout.js?v=202701011652";
import { escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701011652";
import { loadSeasonData } from "../core/dataLoader.js?v=202701011652";
import { COUNTDOWN_KINDS, countdownAlert, countdownSeason } from "../models/countdownAlert.js?v=202701011652";
import { createLeagueAdminClient } from "../pulse/leagueAdmin.js?v=202701011652";

// League tools. Entering scores works for anyone running the site's files.
// The emergency alert is only for GoatMT: firestore.rules refuses everyone else.
//
// Pulse account tools need a real admin sign-in, checked again by the
// pulseAdmin Cloud Function on every action.
setupLayout("admin.html");
setDocumentTitle("LSL Admin");

const root = document.getElementById("page-root");
const state = { ready: false, isAdmin: false, isOwner: false, email: "", accounts: null, accountsOff: false, message: "", error: "", kind: "seasonStart", matches: null, request: null, requestError: "" };
let admin = null;
let stopRequests = null;

const WAIT_MS = 6 * 60 * 60 * 1000; // the sender ignores requests older than this
const RUN_PAGE = "https://github.com/GoatMT/LSL/actions/workflows/notifications.yml";

const SETUP_ERRORS = {
  "auth/invalid-credential": "That name and password do not match.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/operation-not-allowed": "Email sign-in is not switched on in Firebase yet. See docs/guides/PULSE-SETUP.md.",
  "auth/configuration-not-found": "Email sign-in is not switched on in Firebase yet. See docs/guides/PULSE-SETUP.md.",
  "permission-denied": "Firebase did not allow that. Publish the newest firestore.rules, then try again.",
};
const problem = (error) => SETUP_ERRORS[error?.code] || error?.message || "Something went wrong.";

function joined(ms) {
  return ms ? new Date(ms).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "Not recorded";
}

function renderSignIn() {
  return `
    <form class="admin-form" data-sign-in>
      <label>Pulse username or admin email<input name="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button type="submit" class="button primary">Sign in</button>
    </form>`;
}

function renderRequest() {
  const request = state.request;
  if (state.requestError) return `<p class="admin-note is-bad" role="alert">${escapeHTML(state.requestError)}</p>`;
  if (!request) return "";
  const time = (ms) => new Date(ms).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  if (request.problem) return `<p class="admin-note is-bad" role="status">${escapeHTML(request.problem)}</p>`;
  if (request.sentAtMs) return `<p class="admin-note is-good" role="status">Last alert sent ${time(request.sentAtMs)} to ${request.devices} device${request.devices === 1 ? "" : "s"}.</p>`;
  if (!isWaiting()) return `<p class="admin-note is-bad" role="status">The alert from ${time(request.createdAtMs)} was never sent. Check the runs on GitHub, then try again.</p>`;
  return `
    <div class="admin-note emergency-waiting" role="status">
      <strong>Waiting for GitHub to send it</strong>
      <p>It usually goes out within 5 to 15 minutes. To send it now, open GitHub, press <b>Run workflow</b>, untick the test box and press the green button.</p>
      <a class="button secondary small" href="${RUN_PAGE}" target="_blank" rel="noopener noreferrer">Send it now on GitHub</a>
    </div>`;
}

const isWaiting = () => Boolean(state.request && !state.request.sentAtMs && !state.request.problem && Date.now() - state.request.createdAtMs < WAIT_MS);

function renderEmergency() {
  const alerts = Object.fromEntries(Object.keys(COUNTDOWN_KINDS).map((kind) => [kind, countdownAlert(kind, state.matches)]));
  const chosen = alerts[state.kind];
  const why = { nextGame: "No upcoming game is on the schedule yet.", seasonStart: "The season has already started." };
  return `
    <section class="section-panel emergency" aria-labelledby="emergency-title">
      <div class="emergency-copy">
        <h2 id="emergency-title">Emergency alert</h2>
        <p>Sends one notification to every device that has alerts on. Only GoatMT can use this.</p>
        <form data-emergency>
          <fieldset>
            <legend>What should it say?</legend>
            ${Object.entries(COUNTDOWN_KINDS).map(([kind, label]) => `
              <label class="emergency-choice"><input type="radio" name="kind" value="${kind}"${kind === state.kind ? " checked" : ""}${alerts[kind] ? "" : " disabled"}><span>${label}${alerts[kind] ? "" : `<small>${why[kind]}</small>`}</span></label>`).join("")}
          </fieldset>
          <button type="submit" class="button emergency-send"${chosen && !isWaiting() ? "" : " disabled"}>${isWaiting() ? "Alert is on its way" : "Send emergency alert"}</button>
        </form>
      </div>
      <div class="emergency-side">
        ${chosen ? `
          <figure class="emergency-preview">
            <img src="./Logos/icons/icon-96.png" alt="" width="44" height="44">
            <div><strong>${escapeHTML(chosen.title)}</strong><p>${escapeHTML(chosen.body)}</p></div>
            <figcaption>How it will look</figcaption>
          </figure>` : ""}
        ${renderRequest()}
      </div>
    </section>`;
}

function renderAccounts() {
  if (state.accountsOff) return "<p>Account tools need Firebase's paid plan, which this site does not use. Everything else works without it.</p>";
  if (!state.accounts) return state.error ? "" : statusMessage("loading", "Loading accounts...");
  const options = state.accounts.map((account) => `<option value="${escapeHTML(account.id)}">${escapeHTML(account.username)}</option>`).join("");
  return `
    <div class="table-wrap mobile-card-table-wrap">
      <table class="data-table mobile-card-table">
        <thead><tr><th>Username</th><th>Joined</th><th class="num">Posts</th><th>Sign-in</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.accounts.map((account) => `
            <tr>
              <td data-label="Username"><strong>${escapeHTML(account.username)}</strong></td>
              <td data-label="Joined">${joined(account.createdAtMs)}</td>
              <td data-label="Posts" class="num">${account.postCount}</td>
              <td data-label="Sign-in">${account.upgraded ? "Password" : "Old PIN"}</td>
              <td data-label="Actions"><div class="admin-actions">
                <button type="button" class="button secondary small" data-reset="${escapeHTML(account.id)}">Reset password</button>
                <button type="button" class="button secondary small" data-remove="${escapeHTML(account.id)}">Remove login</button>
              </div></td>
            </tr>`).join("") || '<tr><td colspan="5">No accounts yet.</td></tr>'}
        </tbody>
      </table>
    </div>
    <details class="admin-merge">
      <summary>Merge two accounts</summary>
      <form class="admin-form" data-merge>
        <p>Moves every post, comment and reaction to one account, then removes the other login. This cannot be undone.</p>
        <label>Remove this account<select name="from" required><option value="">Choose</option>${options}</select></label>
        <label>Keep this account<select name="into" required><option value="">Choose</option>${options}</select></label>
        <button type="submit" class="button primary">Merge accounts</button>
      </form>
    </details>`;
}

function render() {
  const pulse = !state.ready
    ? statusMessage("loading", "Connecting...")
    : !admin
      ? statusMessage("error", "Could not connect to Firebase. Check your internet and reload.")
      : state.isAdmin ? renderAccounts() : state.isOwner ? "" : renderSignIn();
  const signedIn = state.isAdmin || state.isOwner;
  const showPanel = !state.isOwner || state.isAdmin;
  const notes = `<p class="admin-note is-good" role="status">${escapeHTML(state.message)}</p><p class="admin-note is-bad" role="alert">${escapeHTML(state.error)}</p>`;
  const score = `
    <section class="section-panel admin-tool">
      <div><h2>Enter a score</h2><p>Fill in a result with goals and assists, then save it into the site's match file. Standings and player totals update by themselves.</p></div>
      <a class="button primary" href="./score-entry.html">Open score entry</a>
    </section>`;
  const panel = showPanel ? `<section class="section-panel">
      <div class="section-head compact-head">
        <div><h2>${state.isAdmin ? "Pulse accounts" : "Sign in"}</h2><p>${state.isAdmin ? "Reset passwords or remove logins." : "GoatMT: use your LSL Pulse username and password to send an emergency alert. Other admins: use your admin email."}</p></div>
        ${state.isAdmin && !state.accountsOff ? '<button type="button" class="button secondary small" data-refresh>Refresh</button>' : ""}
      </div>
      ${signedIn ? "" : notes}
      ${pulse}
    </section>` : "";
  root.innerHTML = `
    <header class="admin-head"><div><h1>LSL Admin</h1><p>Tools for running the league site.</p></div>${signedIn ? `<div class="admin-who"><span>Signed in as <strong>${escapeHTML(state.email)}</strong></span><button type="button" class="button secondary small" data-sign-out>Sign out</button></div>` : ""}</header>
    ${signedIn ? notes : ""}
    ${state.isOwner ? renderEmergency() : ""}
    ${signedIn ? score + panel : panel + score}`;
}

// Runs one admin action, then shows what happened.
async function run(work) {
  state.message = "";
  state.error = "";
  root.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  try {
    state.message = (await work()) || "";
  } catch (error) {
    console.error("Admin action failed", error);
    state.error = problem(error);
  }
  render();
}

const act = (action, input = {}) => admin.call("pulseAdmin", { action, ...input });
const nameOf = (id) => state.accounts.find((account) => account.id === id)?.username || id;

async function loadAccounts() {
  try {
    state.accounts = (await act("list")).accounts;
    state.accountsOff = false;
  } catch (error) {
    // The account programs are not published, which is normal on the free plan.
    if (!["functions/not-found", "functions/internal"].includes(error?.code)) throw error;
    state.accountsOff = true;
  }
}

// Shows whether the last request has been sent, and changes by itself when it has.
function watchRequests() {
  stopRequests?.();
  stopRequests = null;
  if (!state.isOwner) return;
  const { fs, db } = admin;
  const requests = fs.collection(db, "lslPulse", "main", "alertRequests");
  stopRequests = fs.onSnapshot(fs.query(requests, fs.orderBy("createdAtMs", "desc"), fs.limit(1)), (snapshot) => {
    state.request = snapshot.docs[0]?.data() || null;
    state.requestError = "";
    render();
  }, (error) => {
    state.requestError = problem(error);
    render();
  });
}

async function sendEmergency() {
  const { fs, db } = admin;
  const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await fs.setDoc(fs.doc(db, "lslPulse", "main", "alertRequests", id), { kind: state.kind, createdAtMs: Date.now() });
  return "";
}

async function openOwnerTools() {
  watchRequests();
  try {
    state.matches = (await loadSeasonData(countdownSeason(), ["matches"])).matches;
    if (countdownAlert("nextGame", state.matches)) state.kind = "nextGame";
  } catch (error) {
    console.error("Could not read the schedule", error);
  }
  render();
}

root.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = event.target.elements;
  if (event.target.matches("[data-sign-in]")) {
    const [email, password] = [fields.email.value, fields.password.value];
    run(() => admin.signIn(email, password).then(() => ""));
  } else if (event.target.matches("[data-emergency]")) {
    const alert = countdownAlert(state.kind, state.matches);
    if (!state.isOwner || !alert || isWaiting()) return;
    if (window.confirm(`Send this to every device with alerts on?\n\n${alert.title}\n${alert.body}`)) run(sendEmergency);
  } else if (event.target.matches("[data-merge]")) {
    const [from, into] = [fields.from.value, fields.into.value];
    if (from === into) {
      state.error = "Choose two different accounts.";
      render();
    } else if (window.confirm(`Move everything from "${nameOf(from)}" to "${nameOf(into)}" and remove "${nameOf(from)}"? This cannot be undone.`)) {
      run(async () => {
        const names = [nameOf(from), nameOf(into)];
        await act("merge", { from, into });
        await loadAccounts();
        return `Merged ${names[0]} into ${names[1]}.`;
      });
    }
  }
});

root.addEventListener("change", (event) => {
  if (!event.target.matches("[data-emergency] [name=kind]")) return;
  state.kind = event.target.value;
  render();
  root.querySelector(`[data-emergency] [value="${state.kind}"]`)?.focus();
});

root.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.matches("[data-refresh]")) run(loadAccounts);
  if (button.matches("[data-sign-out]")) run(() => admin.signOut().then(() => ""));
  const { reset, remove } = button.dataset;
  if (reset && window.confirm(`Give "${nameOf(reset)}" a new temporary password? Their old one stops working.`)) {
    run(async () => {
      const name = nameOf(reset);
      const { password } = await act("resetPassword", { accountId: reset });
      await loadAccounts();
      return `New password for ${name}: ${password} (shown once, so send it to them now)`;
    });
  }
  if (remove && window.confirm(`Remove the login for "${nameOf(remove)}"? Their posts stay, but nobody can use this account again.`)) {
    run(async () => {
      const name = nameOf(remove);
      await act("remove", { accountId: remove });
      await loadAccounts();
      return `Removed the login for ${name}.`;
    });
  }
});

async function init() {
  render();
  try {
    admin = await createLeagueAdminClient({
      ownerMayEnter: true,
      onAuthChange({ user, isAdmin, isOwner = false, unauthorized, error }) {
        state.ready = true;
        state.isAdmin = isAdmin;
        state.isOwner = isOwner;
        state.request = null;
        state.email = user?.email || "";
        state.accounts = null;
        state.error = unauthorized ? "That login cannot use this page. Only GoatMT and league admins can." : error || "";
        render();
        if (isOwner) openOwnerTools();
        else watchRequests();
        if (isAdmin) run(loadAccounts);
      },
    });
  } catch (error) {
    console.error("Could not connect to Firebase", error);
  }
  state.ready = true;
  render();
}

init();
