import { setupLayout } from "../core/layout.js?v=202701020337";
import { escapeHTML, getQueryParam, setDocumentTitle } from "../core/utils.js?v=202701020337";
import { startFunFacts } from "../features/funFactCard.js?v=202701020337";
import { createPulseCloudStore, fetchAllPulseAccounts } from "./pulseFirebase.js?v=202701020337";
import { accountErrorMessage, passwordProblem, signUpProblem, usernameKey } from "./pulseAccounts.js?v=202701020337";
import { ALERT_KINDS, alertChoices, NOTIFICATION_TEXT, notificationState, refreshNotifications, setAlert } from "./pulseNotifications.js?v=202701020337";
import {
  accountDirectory, avatarMarkup, compressImageToDataUrl, compressImageToSquareDataUrl, icon, officialPosts, pulseProfileHref, rankedReplies, renderPostCard, renderReply,
} from "./pulseShared.js?v=202701020337";

setupLayout("lsl-pulse.html");
setDocumentTitle("LSL Pulse");

const root = document.getElementById("page-root");

// The page has two sides: "league" (Official) and "users" (Community). Wide
// screens show both; phones show one at a time with a switch.
const SIDES = {
  league: { title: "Official", about: "News straight from the league" },
  users: { title: "Community", about: "What players and fans are saying" },
};

const state = {
  side: getQueryParam("tab") === "users" ? "users" : "league",
  account: null,
  accounts: [],
  userPosts: null, // null until the first answer from Firebase
  saved: [], // league posts published by a reporter
  interactions: {},
  commentsFor: "",
  photos: { league: "", users: "" },
};
let directory = accountDirectory();
let store = null;

// ---------- Helpers ----------

const $ = (selector) => root.querySelector(selector);
const newId = () => `pulse-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const nowLabel = () => new Date().toLocaleString("en-CA", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const postsOn = (side) => (side === "league" ? officialPosts(state.interactions, state.saved) : state.userPosts || []);
const findPost = (id) => [...postsOn("league"), ...postsOn("users")].find((post) => post.id === id);
const composer = (side) => $(`[data-composer="${side}"]`);

let toastTimer = 0;
function toast(message) {
  const box = $("[data-toast]");
  box.textContent = message;
  // A popover shows above an open comments or account window.
  box.hidePopover();
  box.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.hidePopover(), 4500);
}

// Runs one change and reports a failure in plain words.
async function attempt(work, fallback, { online = true } = {}) {
  // Without this, Firebase waits silently until the internet is back.
  if (online && navigator.onLine === false) {
    toast("You are offline. Connect to the internet and try again.");
    return false;
  }
  try {
    await work();
    return true;
  } catch (error) {
    console.error(fallback, error);
    toast(accountErrorMessage(error, fallback));
    return false;
  }
}

// The signed-in account, or null after opening the log-in window.
function requireAccount() {
  if (state.account) return state.account;
  openAccount("Log in or sign up to join in.");
  return null;
}

// Older versions of Pulse kept the PIN in this browser. Keep only the name, so
// the log-in form can offer it, and remove the rest.
function takeOldUsername() {
  try {
    const old = JSON.parse(localStorage.getItem("lsl-pulse-active-account-v1") || "null");
    ["lsl-pulse-active-account-v1", "lsl-pulse-accounts-v1"].forEach((key) => localStorage.removeItem(key));
    if (old?.username) localStorage.setItem("lsl-pulse-old-username", old.username);
    return localStorage.getItem("lsl-pulse-old-username") || "";
  } catch {
    return "";
  }
}

// ---------- Page frame (drawn once, so typing is never interrupted) ----------

function renderComposer(side) {
  const official = side === "league";
  const id = `pulse-${side}-text`;
  return `
    <form class="pulse-composer" data-composer="${side}" hidden>
      <span data-composer-avatar></span>
      <div class="pulse-composer-main">
        ${official ? '<label class="sr-only" for="pulse-league-title">Headline</label><input id="pulse-league-title" name="title" type="text" maxlength="90" autocomplete="off" placeholder="Headline">' : ""}
        <div class="pulse-mention-wrap">
          <label class="sr-only" for="${id}">${official ? "Write an official post" : "Write a post"}</label>
          <textarea id="${id}" name="body" maxlength="${official ? 1000 : 300}" rows="2" placeholder="${official ? "What should everyone know?" : "What's happening in LSL?"}"></textarea>
          <div class="pulse-mention-menu" hidden></div>
        </div>
        <div class="pulse-photo-preview" data-photo-preview hidden>
          <img alt="Photo you attached">
          <button type="button" data-photo-remove aria-label="Remove photo">${icon("close")}</button>
        </div>
        ${official ? '<label class="pulse-alert-choice"><input type="checkbox" name="alert" checked> Send an alert to everyone who turned alerts on</label>' : ""}
        <div class="pulse-composer-tools">
          <label class="pulse-action">${icon("photo")}<span>Photo</span><input class="sr-only" type="file" accept="image/*" data-photo-input></label>
          <span class="pulse-count" data-count></span>
          <button type="submit" class="button primary small">${official ? "Publish" : "Post"}</button>
        </div>
      </div>
    </form>`;
}

function renderSide(side) {
  const { title, about } = SIDES[side];
  return `
    <section class="pulse-column is-${side}" id="pulse-side-${side}" aria-labelledby="pulse-title-${side}">
      <header class="pulse-column-head"><h2 id="pulse-title-${side}">${title}</h2><p>${about}</p></header>
      ${side === "league" ? '<div data-fun-fact hidden></div>' : ""}
      ${renderComposer(side)}
      ${side === "users" ? '<div class="pulse-join" data-join><p>Want to join in?</p><button type="button" class="button primary small" data-open-account data-mode="signup">Sign up</button><button type="button" class="button secondary small" data-open-account data-mode="login">Log in</button></div>' : ""}
      <div class="pulse-feed" data-feed="${side}"></div>
    </section>`;
}

function renderFrame() {
  root.innerHTML = `
    <header class="pulse-top">
      <h1>LSL Pulse
        <svg class="pulse-beat" data-beat viewBox="0 0 240 48" aria-hidden="true" focusable="false"><path pathLength="1" d="M2 28h62l8-12 9 12h17l7 10 13-34 14 40 9-16h22l7-8 8 8h60"/></svg>
      </h1>
      <div class="pulse-top-actions">
        <button type="button" class="pulse-top-button" data-open-alerts aria-haspopup="dialog"></button>
        <button type="button" class="pulse-top-button" data-account-button data-open-account aria-haspopup="dialog"></button>
      </div>
    </header>

    <div class="pulse-switch" role="group" aria-label="Choose a side">
      ${Object.entries(SIDES).map(([side, { title }]) => `<button type="button" data-side="${side}" aria-controls="pulse-side-${side}">${title}</button>`).join("")}
    </div>
    <p class="pulse-sync" data-sync role="status" hidden></p>
    <div class="pulse-sides" data-sides>${renderSide("league")}${renderSide("users")}</div>

    <dialog class="pulse-dialog pulse-comments" data-comments aria-labelledby="pulse-comments-title">
      <header><h2 id="pulse-comments-title">Comments</h2><button type="button" class="pulse-close" data-close aria-label="Close comments">${icon("close")}</button></header>
      <div class="pulse-comments-list" data-comments-list></div>
      <form class="pulse-comment-form" data-comment-form>
        <div class="pulse-mention-wrap">
          <label class="sr-only" for="pulse-comment-text">Write a comment</label>
          <input id="pulse-comment-text" type="text" maxlength="180" autocomplete="off" placeholder="Add a comment">
          <div class="pulse-mention-menu" hidden></div>
        </div>
        <button type="submit" class="button primary small">Send</button>
      </form>
    </dialog>

    <dialog class="pulse-dialog pulse-alerts" data-alerts aria-labelledby="pulse-alerts-title">
      <header><h2 id="pulse-alerts-title">Alerts</h2><button type="button" class="pulse-close" data-close aria-label="Close alerts">${icon("close")}</button></header>
      <div class="pulse-alerts-body">
        <p data-notify-text role="status"></p>
        ${Object.entries(ALERT_KINDS).map(([kind, { label, about }]) => `<label class="pulse-alert-row"><span><strong>${label}</strong><small>${about}</small></span><input type="checkbox" role="switch" data-alert-kind="${kind}"></label>`).join("")}
      </div>
    </dialog>

    <dialog class="pulse-dialog pulse-account" data-account aria-labelledby="pulse-account-title"></dialog>
    <div class="pulse-toast" data-toast role="status" popover="manual"></div>
  `;
}

// ---------- Feed ----------

const drawnPosts = { league: new Map(), users: new Map() }; // post id -> { element, html }

// The heartbeat line next to the title runs again whenever a post arrives.
function beat() {
  const line = $("[data-beat]");
  line.classList.remove("is-beating");
  line.getBoundingClientRect();
  line.classList.add("is-beating");
}

function drawFeeds() {
  drawFeed("league");
  drawFeed("users");
}

// Redraws only the posts that changed, so the page never jumps or flickers.
function drawFeed(side) {
  const feed = $(`[data-feed="${side}"]`);
  const drawnOnSide = drawnPosts[side];
  const posts = postsOn(side);

  if (!posts.length) {
    drawnOnSide.clear();
    if (store === null) feed.innerHTML = '<p class="pulse-empty">Community posts need an internet connection.</p>';
    else if (state.userPosts === null) feed.innerHTML = `<p class="sr-only">Loading posts</p>${'<div class="pulse-ghost" aria-hidden="true"><i></i><b></b><b></b></div>'.repeat(3)}`;
    else feed.innerHTML = '<p class="pulse-empty">No posts yet. Be the first!</p>';
    return;
  }

  feed.querySelectorAll(":scope > :not(.pulse-post)").forEach((item) => item.remove());
  const firstDraw = !drawnOnSide.size;
  const ids = new Set(posts.map((post) => post.id));
  for (const [id, drawn] of drawnOnSide) {
    if (ids.has(id)) continue;
    drawn.element.remove();
    drawnOnSide.delete(id);
  }

  let order = 0;
  let previous = null;
  for (const post of posts) {
    const html = renderPostCard(post, { directory, accountId: state.account?.id, canReport: Boolean(state.account?.reporter) });
    const drawn = drawnOnSide.get(post.id);
    let element = drawn?.element;
    if (!drawn || drawn.html !== html) {
      const template = document.createElement("template");
      template.innerHTML = html.trim();
      const next = template.content.firstElementChild;
      if (drawn) {
        markReactionChange(element, next);
        const focused = element.contains(document.activeElement) ? [...element.querySelectorAll("button")].indexOf(document.activeElement) : -1;
        element.replaceWith(next);
        if (focused >= 0) next.querySelectorAll("button")[focused]?.focus({ preventScroll: true });
      } else {
        next.classList.add("is-new");
        next.style.setProperty("--order", firstDraw ? Math.min(order, 7) : 0);
        if (!firstDraw) {
          next.classList.add("is-live");
          beat();
        }
      }
      element = next;
      drawnOnSide.set(post.id, { element, html });
    }
    const spot = previous ? previous.nextSibling : feed.firstChild;
    if (spot !== element) feed.insertBefore(element, spot);
    previous = element;
    order += 1;
  }
}

// Plays the pop on a reaction the moment it turns on.
function markReactionChange(before, after) {
  after.querySelectorAll("[data-react][aria-pressed='true']").forEach((button) => {
    const old = before.querySelector(`[data-react="${button.dataset.react}"]`);
    if (old?.getAttribute("aria-pressed") === "false") button.classList.add("just-pressed");
  });
}

function drawSwitch() {
  $("[data-sides]").dataset.sides = state.side;
  root.querySelectorAll("[data-side]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.side === state.side));
}

// ---------- Account areas ----------

function drawAccount() {
  const account = state.account;
  $("[data-account-button]").innerHTML = account
    ? `${avatarMarkup(account.username, account.avatarDataUrl, "small")}<span>${escapeHTML(account.username)}</span>`
    : "<span>Log in</span>";
  composer("users").querySelector("[data-composer-avatar]").innerHTML = avatarMarkup(account?.username || "?", account?.avatarDataUrl);
  composer("league").querySelector("[data-composer-avatar]").innerHTML = '<span class="pulse-avatar is-official" aria-hidden="true"><img src="./Logos/lsl-mark.webp" alt=""></span>';
  composer("users").hidden = !account;
  composer("league").hidden = !account?.reporter;
  $("[data-join]").hidden = Boolean(account);
}

const FORMS = {
  login: { title: "Log in", button: "Log in", password: "Password", autocomplete: "current-password" },
  signup: { title: "Create your account", button: "Sign up", password: "Password (8 or more characters)", autocomplete: "new-password" },
  pin: { title: "Switch your PIN to a password", button: "Save password", password: "New password (8 or more characters)", autocomplete: "new-password" },
};

function accountForm(mode, note = "") {
  const form = FORMS[mode];
  const other = (id, text) => (mode === id ? "" : `<button type="button" class="text-link" data-mode="${id}">${text}</button>`);
  return `
    <header><h2 id="pulse-account-title">${form.title}</h2><button type="button" class="pulse-close" data-close aria-label="Close">${icon("close")}</button></header>
    <form class="pulse-account-form" data-account-form="${mode}">
      ${mode === "pin" ? "<p>Pulse now uses passwords because a 4-digit PIN is easy to guess. Your posts and name stay the same.</p>" : ""}
      <label>Username<input name="username" type="text" maxlength="40" autocomplete="username" autocapitalize="none" required></label>
      ${mode === "signup" ? "<small>Everyone can see your username. Use a nickname, not your full name.</small>" : ""}
      ${mode === "pin" ? '<label>Your 4-digit PIN<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required></label>' : ""}
      <label>${form.password}<input name="password" type="password" autocomplete="${form.autocomplete}" required></label>
      <p class="pulse-form-note" data-form-note role="status">${escapeHTML(note)}</p>
      <button type="submit" class="button primary">${form.button}</button>
      <div class="pulse-form-links">
        ${other("login", "Log in")}
        ${other("signup", "Create an account")}
        ${other("pin", "I have a PIN")}
      </div>
      ${mode === "login" ? "<small>Forgot your password? Ask a league admin to reset it.</small>" : ""}
    </form>`;
}

function accountSettings() {
  const { id, username, avatarDataUrl } = state.account;
  return `
    <header><h2 id="pulse-account-title">Your account</h2><button type="button" class="pulse-close" data-close aria-label="Close">${icon("close")}</button></header>
    <div class="pulse-account-settings">
      <div class="pulse-me-head">${avatarMarkup(username, avatarDataUrl, "large")}<div><strong>${escapeHTML(username)}</strong><p>Your photo is visible to everyone.</p></div></div>
      <label class="button secondary">${icon("photo")} Change photo<input class="sr-only" type="file" accept="image/*" data-avatar-input></label>
      <a class="button secondary" href="${escapeHTML(pulseProfileHref(id, username))}">See my posts</a>
      <button type="button" class="button secondary" data-logout>Log out</button>
    </div>`;
}

function openAccount(note = "", mode = "") {
  const dialog = $("[data-account]");
  const oldName = state.account ? "" : takeOldUsername();
  const start = mode || (oldName ? "pin" : "login");
  dialog.innerHTML = state.account ? accountSettings() : accountForm(start, note);
  if (oldName && start !== "signup") dialog.querySelector("[name=username]").value = oldName;
  if ($("[data-comments]").open) $("[data-comments]").close();
  if (!dialog.open) dialog.showModal();
  if (!state.account) dialog.querySelector(oldName && start === "pin" ? "[name=pin]" : "[name=username]").focus();
}

function switchForm(mode) {
  const dialog = $("[data-account]");
  const username = dialog.querySelector("[name=username]").value;
  dialog.innerHTML = accountForm(mode);
  dialog.querySelector("[name=username]").value = username;
  dialog.querySelector("[name=username]").focus();
}

async function submitAccount(form) {
  const mode = form.dataset.accountForm;
  const note = form.querySelector("[data-form-note]");
  const button = form.querySelector("[type=submit]");
  const username = form.elements.username.value.trim();
  const password = form.elements.password.value;
  const problem = mode === "signup" ? signUpProblem(username, password) : mode === "pin" ? passwordProblem(password) : "";
  if (problem || !store) {
    note.textContent = problem || "Pulse is not connected yet. Check your internet and try again.";
    return;
  }

  button.disabled = true;
  note.textContent = "One moment...";
  try {
    if (mode === "signup") await store.signUp(username, password);
    else if (mode === "pin") await store.upgradePin(username, form.elements.pin.value, password);
    else await store.signIn(username, password);
    localStorage.removeItem("lsl-pulse-old-username");
    $("[data-account]").close();
    toast(mode === "login" ? `Welcome back, ${state.account.username}!` : `You're in, ${state.account.username}!`);
    await refreshDirectory();
  } catch (error) {
    note.textContent = accountErrorMessage(error, "Could not sign you in. Please try again.");
  } finally {
    button.disabled = false;
  }
}

async function changePhoto(file) {
  const done = await attempt(async () => {
    const avatarDataUrl = await compressImageToSquareDataUrl(file);
    await store.updateAvatar(state.account.id, avatarDataUrl);
    state.account = { ...state.account, avatarDataUrl };
  }, "Could not change your photo.");
  if (!done) return;
  await refreshDirectory();
  drawAccount();
  openAccount();
  toast("Photo updated.");
}

async function refreshDirectory() {
  state.accounts = await fetchAllPulseAccounts();
  directory = accountDirectory(state.accounts);
  drawFeeds();
}

// ---------- Comments ----------

let drawnComments = "";

function drawComments() {
  if (!state.commentsFor) return;
  const post = findPost(state.commentsFor);
  if (!post) {
    $("[data-comments]").close();
    return;
  }
  const count = post.replies.length;
  $("#pulse-comments-title").textContent = count ? `${count} ${count === 1 ? "comment" : "comments"}` : "Comments";
  const html = count
    ? rankedReplies(post).map((entry) => renderReply(entry, { directory, accountId: state.account?.id })).join("")
    : '<p class="pulse-empty">No comments yet. Start the conversation.</p>';
  if (html === drawnComments) return;
  drawnComments = html;
  const list = $("[data-comments-list]");
  const scroll = list.scrollTop;
  const focused = list.contains(document.activeElement) && Object.entries(document.activeElement.dataset)[0];
  list.innerHTML = html;
  list.scrollTop = scroll;
  if (focused) list.querySelector(`[data-${focused[0].replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}="${focused[1]}"]`)?.focus({ preventScroll: true });
}

let draftFor = "";

function openComments(postId) {
  // A half-written comment stays with its own post.
  if (draftFor !== postId) $("#pulse-comment-text").value = "";
  draftFor = postId;
  state.commentsFor = postId;
  drawnComments = "";
  drawComments();
  $("[data-comments]").showModal();
  if (state.account) $("#pulse-comment-text").focus();
}

async function sendComment() {
  const input = $("#pulse-comment-text");
  const body = input.value.trim();
  if (!body) return;
  const account = requireAccount();
  const post = findPost(state.commentsFor);
  if (!account || !post) return;
  const reply = { id: newId(), author: account.username, accountId: account.id, body, date: nowLabel(), createdAtMs: Date.now(), likesBy: [] };
  input.value = "";
  const sent = await attempt(() => store.addReply(post, reply), "Your comment was not sent.");
  if (!sent && !input.value) input.value = body;
}

// ---------- @mentions ----------

// An unfinished "@name" right before the cursor. The @ must start a word, so an
// email address never opens the list.
function mentionAt(value, caret) {
  const match = value.slice(0, caret).match(/(?:^|\s)@([\w-]*)$/);
  return match ? { start: caret - match[1].length - 1, query: match[1].toLowerCase() } : null;
}

function bindMentions(field) {
  const menu = field.parentElement.querySelector(".pulse-mention-menu");
  const hide = () => {
    menu.hidden = true;
  };

  const choose = (username) => {
    const caret = field.selectionStart;
    const mention = mentionAt(field.value, caret);
    if (!mention) return;
    field.setRangeText(`@${username.replace(/\s+/g, "-")} `, mention.start, caret, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
    hide();
  };

  field.addEventListener("input", () => {
    const mention = mentionAt(field.value, field.selectionStart);
    const matches = mention ? state.accounts.filter((account) => usernameKey(account.username).includes(mention.query)).slice(0, 5) : [];
    menu.hidden = !matches.length;
    menu.innerHTML = matches
      .map((account) => `<button type="button" data-mention="${escapeHTML(account.username)}">${avatarMarkup(account.username, account.avatarDataUrl, "small")}<span>${escapeHTML(account.username)}</span></button>`)
      .join("");
  });
  menu.addEventListener("click", (event) => {
    const option = event.target.closest("[data-mention]");
    if (option) choose(option.dataset.mention);
  });
  field.addEventListener("keydown", (event) => {
    if (menu.hidden) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      menu.querySelector("button").focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide();
    }
  });
  menu.addEventListener("keydown", (event) => {
    const step = { ArrowDown: "nextElementSibling", ArrowUp: "previousElementSibling" }[event.key];
    if (step) {
      event.preventDefault();
      (document.activeElement[step] || field).focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide();
      field.focus();
    }
  });
  field.parentElement.addEventListener("focusout", (event) => {
    if (!field.parentElement.contains(event.relatedTarget)) hide();
  });
}

// ---------- Composers ----------

function setPhoto(form, photo) {
  state.photos[form.dataset.composer] = photo;
  const preview = form.querySelector("[data-photo-preview]");
  preview.hidden = !photo;
  preview.querySelector("img").src = photo || "data:,";
  if (!photo) form.querySelector("[data-photo-input]").value = "";
}

function drawCount(form) {
  const field = form.elements.body;
  const left = field.maxLength - field.value.length;
  const count = form.querySelector("[data-count]");
  count.textContent = left <= 60 ? `${left} left` : "";
  count.classList.toggle("is-low", left <= 15);
}

async function publishPost(form) {
  const account = requireAccount();
  if (!account) return;
  const official = form.dataset.composer === "league";
  const { title, body: field, alert } = form.elements;
  const body = field.value.trim();
  if (official && !title.value.trim()) {
    title.focus();
    toast("Add a headline first.");
    return;
  }
  if (!body) {
    field.focus();
    toast(state.photos[form.dataset.composer] ? "Add a few words to go with your photo." : "Write something first.");
    return;
  }

  const shared = { id: newId(), accountId: account.id, date: nowLabel(), body, imageDataUrl: state.photos[form.dataset.composer], createdAtMs: Date.now() };
  if (official) shared.alert = alert.checked;
  const button = form.querySelector("[type=submit]");
  button.disabled = true;
  const sent = await attempt(
    () => (official
      ? store.createOfficialPost({ ...shared, title: title.value.trim(), reporter: `Reported by ${account.reporter}` })
      : store.createPost({ ...shared, type: "user", author: account.username, badge: "User Pulse", title: "", likesBy: [], dislikesBy: [], repostsBy: [], replies: [] })),
    "Your post was not sent."
  );
  button.disabled = false;
  if (!sent) return;
  form.reset();
  setPhoto(form, "");
  drawCount(form);
  toast(!official ? "Posted." : shared.alert ? "Published. The alert goes out in about 5 to 10 minutes." : "Published to Official.");
}

// ---------- Notifications ----------

function drawNotifications() {
  const status = notificationState();
  const on = status === "on";
  $("[data-open-alerts]").innerHTML = `${icon("bell")}<span>${on ? "Alerts on" : "Get alerts"}</span>`;
  $("[data-open-alerts]").classList.toggle("is-on", on);
  $("[data-notify-text]").textContent = NOTIFICATION_TEXT[status];
  const choices = alertChoices();
  root.querySelectorAll("[data-alert-kind]").forEach((input) => {
    input.checked = choices[input.dataset.alertKind];
    input.closest("label").hidden = !["on", "off"].includes(status);
  });
}

async function toggleNotifications(input) {
  const { alertKind: kind } = input.dataset;
  const on = input.checked;
  const switches = [...root.querySelectorAll("[data-alert-kind]")];
  switches.forEach((item) => { item.disabled = true; });
  const saved = await attempt(() => setAlert(kind, on), "Alerts could not be changed. Please try again later.");
  switches.forEach((item) => { item.disabled = false; });
  input.focus();
  drawNotifications();
  if (saved && alertChoices()[kind] === on) toast(`${ALERT_KINDS[kind].label}: alerts ${on ? "on" : "off"}.`);
}

// ---------- Events ----------

function showSide(side) {
  state.side = side;
  history.replaceState(null, "", side === "users" ? "./lsl-pulse.html?tab=users" : "./lsl-pulse.html");
  drawSwitch();
}

const clicks = {
  "[data-side]": (button) => showSide(button.dataset.side),
  "[data-open-alerts]": () => $("[data-alerts]").showModal(),
  "[data-open-account]": (button) => openAccount("", button.dataset.mode),
  "[data-mode]": (button) => switchForm(button.dataset.mode),
  "[data-close]": (button) => button.closest("dialog").close(),
  "[data-photo-remove]": (button) => setPhoto(button.closest("form"), ""),
  "[data-open-comments]": (button) => openComments(button.closest("[data-post-id]").dataset.postId),
  "[data-logout]": () => {
    $("[data-account]").close();
    attempt(() => store.signOut(), "Could not log out.", { online: false });
  },
  "[data-react]": (button) => {
    const account = requireAccount();
    const post = findPost(button.closest("[data-post-id]").dataset.postId);
    if (account && post) attempt(() => store.toggleReaction(post, button.dataset.react, account.id), "That did not go through.");
  },
  "[data-post-delete]": (button) => {
    const post = findPost(button.closest("[data-post-id]").dataset.postId);
    if (post && window.confirm("Delete this post and its comments?")) attempt(() => (post.type === "league" ? store.deleteOfficialPost(post) : store.deletePost(post)), "Your post was not deleted.");
  },
  "[data-reply-like]": (button) => {
    const account = requireAccount();
    const post = findPost(state.commentsFor);
    if (account && post) attempt(() => store.toggleReplyLike(post, Number(button.dataset.replyLike), account.id), "That did not go through.");
  },
  "[data-reply-delete]": (button) => {
    const post = findPost(state.commentsFor);
    const reply = post?.replies[Number(button.dataset.replyDelete)];
    if (reply && window.confirm("Delete this comment?")) attempt(() => store.deleteReply(post, reply), "Your comment was not deleted.");
  },
};

function bindEvents() {
  // A window closes on a press outside it, not when a text selection ends there.
  let pressed = null;
  root.addEventListener("pointerdown", (event) => {
    pressed = event.target;
  });
  root.addEventListener("click", (event) => {
    if (event.target.matches("dialog")) {
      if (pressed !== event.target) return;
      event.target.close();
      return;
    }
    for (const [selector, run] of Object.entries(clicks)) {
      const button = event.target.closest(selector);
      if (button) {
        run(button);
        return;
      }
    }
  });
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.matches("[data-composer]")) publishPost(event.target);
    else if (event.target.matches("[data-comment-form]")) sendComment();
    else if (event.target.matches("[data-account-form]")) submitAccount(event.target);
  });
  root.addEventListener("change", (event) => {
    if (event.target.matches("[data-alert-kind]")) toggleNotifications(event.target);
    const file = event.target.files?.[0];
    if (!file) return;
    if (event.target.matches("[data-avatar-input]")) changePhoto(file);
    if (event.target.matches("[data-photo-input]")) {
      const form = event.target.closest("form");
      attempt(async () => setPhoto(form, await compressImageToDataUrl(file)), "That photo could not be added.", { online: false });
    }
  });
  // Enter in the headline moves on to the text instead of publishing.
  composer("league").elements.title.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    composer("league").elements.body.focus();
  });
  Object.keys(SIDES).forEach((side) => {
    const form = composer(side);
    form.elements.body.addEventListener("input", () => drawCount(form));
    bindMentions(form.elements.body);
  });
  $("[data-comments]").addEventListener("close", () => {
    state.commentsFor = "";
  });
  bindMentions($("#pulse-comment-text"));
}

async function init() {
  store = undefined; // connecting; null means it failed
  renderFrame();
  bindEvents();
  drawSwitch();
  drawAccount();
  drawNotifications();
  drawFeeds();
  beat();
  startFunFacts($("[data-fun-fact]"), { onNew: beat });
  refreshNotifications();
  // Keeps "5 min ago" true while the page stays open.
  setInterval(() => {
    if (document.hidden) return;
    drawFeeds();
    drawComments();
  }, 60_000);

  store = await createPulseCloudStore({
    onStatus(message) {
      const sync = $("[data-sync]");
      sync.textContent = message;
      sync.hidden = !message;
    },
    onUserPosts(posts) {
      state.userPosts = posts;
      drawFeed("users");
      drawComments();
    },
    onOfficialPosts(posts) {
      state.saved = posts;
      drawFeed("league");
      drawComments();
    },
    onOfficialInteractions(interactions) {
      state.interactions = interactions;
      drawFeed("league");
      drawComments();
    },
    onAccount(account) {
      state.account = account;
      drawAccount();
      drawFeeds();
      drawComments();
    },
  });
  drawFeeds();
  if (store) await refreshDirectory();
}

init();
