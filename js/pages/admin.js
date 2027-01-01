import { setupLayout } from "../core/layout.js?v=202701011535";
import { escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701011535";
import { createLeagueAdminClient } from "../pulse/leagueAdmin.js?v=202701011535";

// League tools. Entering scores works for anyone running the site's files;
// Pulse account tools need a real admin sign-in, checked again by the
// pulseAdmin Cloud Function on every action.
setupLayout("admin.html");
setDocumentTitle("LSL Admin");

const root = document.getElementById("page-root");
const state = { ready: false, isAdmin: false, email: "", accounts: null, message: "", error: "" };
let admin = null;

const SETUP_ERRORS = {
  "auth/invalid-credential": "That email and password do not match.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/operation-not-allowed": "Email sign-in is not switched on in Firebase yet. See docs/guides/PULSE-SETUP.md.",
  "auth/configuration-not-found": "Email sign-in is not switched on in Firebase yet. See docs/guides/PULSE-SETUP.md.",
  "functions/not-found": "The Pulse server functions are not published yet. See docs/guides/PULSE-SETUP.md.",
  "functions/internal": "The Pulse server functions did not answer. Check that they are published.",
};
const problem = (error) => SETUP_ERRORS[error?.code] || error?.message || "Something went wrong.";

function joined(ms) {
  return ms ? new Date(ms).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "Not recorded";
}

function renderSignIn() {
  return `
    <form class="admin-form" data-sign-in>
      <label>Admin email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button type="submit" class="button primary">Sign in</button>
    </form>`;
}

function renderAccounts() {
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
      : state.isAdmin ? renderAccounts() : renderSignIn();
  root.innerHTML = `
    <header class="admin-head"><h1>LSL Admin</h1><p>Tools for running the league site.</p></header>
    <section class="section-panel admin-tool">
      <div><h2>Enter a score</h2><p>Fill in a result with goals and assists, then save it into the site's match file. Standings and player totals update by themselves.</p></div>
      <a class="button primary" href="./score-entry.html">Open score entry</a>
    </section>
    <section class="section-panel">
      <div class="section-head compact-head">
        <div><h2>Pulse accounts</h2><p>${state.isAdmin ? `Signed in as ${escapeHTML(state.email)}` : "Sign in to reset passwords or remove logins."}</p></div>
        ${state.isAdmin ? '<div class="admin-actions"><button type="button" class="button secondary small" data-refresh>Refresh</button><button type="button" class="button secondary small" data-sign-out>Sign out</button></div>' : ""}
      </div>
      <p class="admin-note is-good" role="status">${escapeHTML(state.message)}</p>
      <p class="admin-note is-bad" role="alert">${escapeHTML(state.error)}</p>
      ${pulse}
    </section>`;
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
  state.accounts = (await act("list")).accounts;
}

root.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = event.target.elements;
  if (event.target.matches("[data-sign-in]")) {
    const [email, password] = [fields.email.value, fields.password.value];
    run(() => admin.signIn(email, password).then(() => ""));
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
      onAuthChange({ user, isAdmin, unauthorized, error }) {
        state.ready = true;
        state.isAdmin = isAdmin;
        state.email = user?.email || "";
        state.accounts = null;
        state.error = unauthorized ? "That login is not a league admin. See docs/guides/PULSE-SETUP.md." : error || "";
        render();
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
