import { escapeHTML } from "../core/utils.js?v=202701020241";

const STORAGE_KEY = "lsl-user-collections-v1";
const MAX_RECENT = 12;

function validEntry(entry) {
  return Boolean(
    entry &&
    ["player", "team"].includes(entry.type) &&
    typeof entry.id === "string" && entry.id &&
    typeof entry.name === "string" && entry.name &&
    typeof entry.href === "string" && /^(?:\.\/)?(?:player|team)\.html\?/.test(entry.href)
  );
}

function readCollections() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      follows: Array.isArray(parsed.follows) ? parsed.follows.filter(validEntry) : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent.filter(validEntry) : [],
    };
  } catch {
    return { follows: [], recent: [] };
  }
}

function saveCollections(collections, eventName = "lsl-follow-change") {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collections));
  } catch {
    window.dispatchEvent(new CustomEvent("lsl-storage-error"));
    return false;
  }
  window.dispatchEvent(new CustomEvent(eventName));
  return true;
}

function entryKey(entry) {
  return `${entry.type}:${entry.id}`;
}

function announceActionStatus(element, message) {
  if (!element?.isConnected) return;
  let status = element.parentElement?.querySelector(":scope > .lsl-follow-feedback");
  if (!status) {
    status = document.createElement("span");
    status.className = "lsl-follow-feedback";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    element.insertAdjacentElement("afterend", status);
  }
  status.textContent = message;
}

function syncFollowButton(button) {
  const followed = isFollowed(button.dataset.followType, button.dataset.followId);
  button.classList.toggle("is-followed", followed);
  button.setAttribute("aria-pressed", String(followed));
  button.setAttribute("aria-label", `${followed ? "Unfollow" : "Follow"} ${button.dataset.followName}`);
  button.innerHTML = `<span aria-hidden="true">${followed ? "★" : "☆"}</span> ${followed ? "Following" : "Follow"}`;
}

export function getUserCollections() {
  return readCollections();
}

export function isFollowed(type, id) {
  return readCollections().follows.some((entry) => entry.type === type && entry.id === id);
}

export function toggleFollow(entry) {
  if (!validEntry(entry)) return null;
  const collections = readCollections();
  const key = entryKey(entry);
  const exists = collections.follows.some((item) => entryKey(item) === key);
  collections.follows = exists
    ? collections.follows.filter((item) => entryKey(item) !== key)
    : [...collections.follows, { ...entry, followedAt: new Date().toISOString() }];
  return saveCollections(collections) ? !exists : null;
}

export function renderFollowButton({ type, id, name, href }) {
  const followed = isFollowed(type, id);
  return `
    <button class="button secondary lsl-follow-button${followed ? " is-followed" : ""}" type="button"
      data-follow-type="${escapeHTML(type)}" data-follow-id="${escapeHTML(id)}"
      data-follow-name="${escapeHTML(name)}" data-follow-href="${escapeHTML(href)}"
      aria-pressed="${followed}" aria-label="${followed ? "Unfollow" : "Follow"} ${escapeHTML(name)}">
      <span aria-hidden="true">${followed ? "★" : "☆"}</span> ${followed ? "Following" : "Follow"}
    </button>
  `;
}

export function recordRecentlyViewed(entry) {
  if (!validEntry(entry)) return false;
  const collections = readCollections();
  const key = entryKey(entry);
  collections.recent = [
    { ...entry, viewedAt: new Date().toISOString() },
    ...collections.recent.filter((item) => entryKey(item) !== key),
  ].slice(0, MAX_RECENT);
  return saveCollections(collections, "lsl-recent-change");
}

export function bindUserCollectionControls(root = document) {
  if (root.dataset?.userCollectionsBound) return;
  root.dataset.userCollectionsBound = "true";
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-follow-type][data-follow-id]");
    if (button && root.contains(button)) {
      const entry = {
        type: button.dataset.followType,
        id: button.dataset.followId,
        name: button.dataset.followName,
        href: button.dataset.followHref,
        followedAt: new Date().toISOString(),
      };
      if (!validEntry(entry)) return;
      const nowFollowed = toggleFollow(entry);
      if (nowFollowed === null) {
        announceActionStatus(button, "Could not save this follow. Check browser storage settings.");
        return;
      }
      document.querySelectorAll("[data-follow-type][data-follow-id]").forEach((item) => {
        if (item.dataset.followType !== entry.type || item.dataset.followId !== entry.id) return;
        syncFollowButton(item);
        announceActionStatus(item, nowFollowed ? "Saved to My LSL on this device." : "Removed from My LSL.");
      });
      return;
    }

    const clearButton = event.target.closest("[data-clear-recent]");
    if (clearButton && root.contains(clearButton)) {
      const collections = readCollections();
      collections.recent = [];
      if (!saveCollections(collections, "lsl-recent-change")) {
        announceActionStatus(clearButton, "Could not clear history. Check browser storage settings.");
      }
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    root.querySelectorAll("[data-follow-type][data-follow-id]").forEach(syncFollowButton);
    window.dispatchEvent(new CustomEvent("lsl-collections-storage"));
  });
  window.addEventListener("lsl-storage-error", () => {
    const button = root.querySelector("[data-follow-type][data-follow-id]") || root.querySelector("[data-clear-recent]");
    if (button) announceActionStatus(button, "Browser storage is unavailable; your changes could not be saved.");
  });
}

export function renderCollectionLink(entry, { allowUnfollow = false } = {}) {
  return `
    <article class="lsl-collection-row">
      <a href="${escapeHTML(entry.href)}"><span class="eyebrow">${entry.type === "player" ? "Player" : "Team"}</span><strong>${escapeHTML(entry.name)}</strong></a>
      ${allowUnfollow ? renderFollowButton(entry) : `<span class="lsl-recent-time">${escapeHTML(entry.viewedAt ? new Date(entry.viewedAt).toLocaleDateString() : "Recently viewed")}</span>`}
    </article>
  `;
}
