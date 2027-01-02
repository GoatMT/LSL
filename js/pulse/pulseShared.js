// Shared by the Pulse feed (lslPulse.js) and the account page (pulseUser.js):
// league posts, photo handling, and the markup for posts and comments.

import { escapeHTML } from "../core/utils.js?v=202701020314";
import { usernameKey } from "./pulseAccounts.js?v=202701020314";

export const OFFICIAL_BASE_POSTS = [
  {
    id: "lsl-2027-planning-dates", type: "league", author: "LSL Official",
    badge: "Season update", date: "January 2, 2027", source: "LSL Pulse",
    title: "2027 dates to watch",
    body: "Combine Day is planned for May 24 and the first Saturday of league play for June 5. Both dates are tentative. Sign-up details will follow.",
  },
  {
    id: "lsl-2026-season-recap", type: "league", author: "LSL Official",
    badge: "League News", date: "January 2, 2027", source: "LSL Pulse",
    title: "Two trophies, two champions",
    body: "Leeward Lions finished first on goal difference after three teams tied on 16 points. EM Haulers FC then won the Cup with a 2-1 extra-time victory against Leeward.",
  },
  {
    id: "lantern-rush-2-coming-soon",
    type: "league",
    author: "LSL Official",
    badge: "Official Announcement",
    title: "Lantern Rush 2 Is Coming Soon",
    body: "A new game based on Lantern Soccer League players is coming soon. More details will be shared soon.",
    source: "LSL Pulse",
  },
  {
    id: "league-first-official-pulse",
    type: "league",
    author: "LSL Official",
    reporter: "Reported by Arshad Petal",
    badge: "League News",
    date: "August 14, 2026",
    title: "First Official LSL Pulse Update",
    body:
      "This is the first of many official LSL Pulse news updates. League News will be used for direct league updates, important announcements, schedule notes, and quick information as soon as possible.",
    source: "LSL Pulse",
  },
];

const NO_ACTIVITY = { likesBy: [], dislikesBy: [], repostsBy: [], replies: [] };

// League posts: the ones reporters publish on the page (saved), then the older
// ones written in this file. Likes and comments for both live in Firestore.
export function officialPosts(interactions = {}, saved = []) {
  return [...saved, ...OFFICIAL_BASE_POSTS].map((post) => ({ ...post, ...NO_ACTIVITY, ...interactions[post.id], id: post.id }));
}

export function accountDirectory(accounts = []) {
  return new Map(accounts.map((account) => [usernameKey(account.username), account]));
}

export function pulseProfileHref(accountId, username) {
  const params = new URLSearchParams({ id: accountId });
  if (username) params.set("name", username);
  return `./pulse-user.html?${params.toString()}`;
}

// ---------- Photos ----------

// Draws an image file onto a canvas and returns a JPEG data URL. Photos are
// stored inside the post itself, so no file storage has to be set up.
function imageToJpeg(file, quality, layout) {
  return new Promise((resolve, reject) => {
    const unreadable = () => reject(new Error("That photo could not be read. Try a JPG or PNG."));
    if (!file?.type.startsWith("image/")) {
      unreadable();
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(url);
      unreadable();
    };
    image.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height, source } = layout(image);
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const pen = canvas.getContext("2d");
      // JPEG has no see-through parts; without this they turn black.
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, width, height);
      pen.drawImage(image, ...source, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    image.src = url;
  });
}

// firestore.rules refuses photos over this length.
const MAX_PHOTO_LENGTH = 700_000;

// Post photos: longest side 1000px, smaller again if a busy photo is still large.
export async function compressImageToDataUrl(file) {
  for (const longestSide of [1000, 800, 600]) {
    const photo = await imageToJpeg(file, 0.62, (image) => {
      const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
      return {
        width: Math.max(1, Math.round(image.width * scale)),
        height: Math.max(1, Math.round(image.height * scale)),
        source: [0, 0, image.width, image.height],
      };
    });
    if (photo.length <= MAX_PHOTO_LENGTH) return photo;
  }
  throw new Error("That photo is too large. Try a different one.");
}

// Account photos: a 240px square cut from the middle.
export function compressImageToSquareDataUrl(file) {
  return imageToJpeg(file, 0.82, (image) => {
    const side = Math.min(image.width, image.height);
    return { width: 240, height: 240, source: [(image.width - side) / 2, (image.height - side) / 2, side, side] };
  });
}

// ---------- Text ----------

const MENTION_PATTERN = /@([A-Za-z0-9_-]{2,24})/g;

// Renders post/reply body text as safe HTML: plain text stays escaped,
// but any @word that matches a known account (case-insensitive, spaces
// folded to dashes, same as usernameKey) becomes a clickable, underlined
// link to that account's Pulse profile. Unknown @words are left as plain
// escaped text, so a stray "@" in normal writing never turns into a dead
// link.
export function renderPostBody(text = "", accountsByKey = new Map()) {
  const raw = String(text || "");
  let result = "";
  let lastIndex = 0;
  let match;

  MENTION_PATTERN.lastIndex = 0;
  while ((match = MENTION_PATTERN.exec(raw))) {
    const [full, handle] = match;
    const key = usernameKey(handle);
    const account = accountsByKey.get(key);

    result += escapeHTML(raw.slice(lastIndex, match.index));

    if (account) {
      result += `<a class="pulse-mention" href="${escapeHTML(pulseProfileHref(account.id, account.username))}">@${escapeHTML(account.username)}</a>`;
    } else {
      result += escapeHTML(full);
    }

    lastIndex = match.index + full.length;
  }

  result += escapeHTML(raw.slice(lastIndex));
  return result;
}

// "5 min ago" for recent items, otherwise the saved date text.
export function timeLabel(item, now = Date.now()) {
  const minutes = Math.floor((now - Number(item.createdAtMs)) / 60_000);
  if (!item.createdAtMs || minutes < 0 || minutes >= 7 * 24 * 60) return item.date || "";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / (24 * 60));
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

// ---------- Markup ----------

const ICONS = {
  like: '<path d="M12 20.3 4.6 13a5 5 0 0 1 7.1-7.1l.3.3.3-.3a5 5 0 0 1 7.1 7.1Z"/>',
  comment: '<path d="M20.5 11.6a8 8 0 0 1-8.5 7.9 9 9 0 0 1-3.5-.7L3.5 20.5l1.6-4.4a7.6 7.6 0 0 1-1.6-4.500A8 8 0 0 1 12 3.700a8 8 0 0 1 8.5 7.900Z"/>',
  photo: '<path d="M4 7h3l1.5-2.500h7L17 7h3a1.5 1.5 0 0 1 1.5 1.500v9A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.500v-9A1.5 1.5 0 0 1 4 7Z"/><circle cx="12" cy="12.8" r="3.4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 2h-15ZM10 21h4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.500h5V7M6.5 7l.8 12.500h9.400L17.5 7"/>',
};

export function icon(name) {
  return `<svg class="pulse-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
}

// An account photo, or the first two letters of the name.
export function avatarMarkup(name, avatarDataUrl, size = "") {
  const initials = escapeHTML(String(name || "?").trim().slice(0, 2).toUpperCase());
  return `<span class="pulse-avatar${size ? ` is-${size}` : ""}" aria-hidden="true">${avatarDataUrl ? `<img src="${escapeHTML(avatarDataUrl)}" alt="">` : initials}</span>`;
}

function authorMarkup(name, accountId) {
  return accountId
    ? `<a class="pulse-author" href="${escapeHTML(pulseProfileHref(accountId, name))}">${escapeHTML(name)}</a>`
    : `<span class="pulse-author">${escapeHTML(name)}</span>`;
}

// Most liked first, then oldest first. `index` is the position in the saved list.
export function rankedReplies(post) {
  return post.replies
    .map((reply, index) => ({ reply, index }))
    .sort((a, b) => (b.reply.likesBy?.length || 0) - (a.reply.likesBy?.length || 0) || a.index - b.index);
}

export function renderReply({ reply, index }, { directory, accountId = "", readOnly = false }) {
  const likes = reply.likesBy || [];
  const liked = Boolean(accountId) && likes.includes(accountId);
  const mine = Boolean(accountId) && reply.accountId === accountId;
  const name = reply.author || "LSL User";
  return `
    <article class="pulse-reply">
      ${avatarMarkup(name, directory.get(reply.accountId)?.avatarDataUrl, "small")}
      <div class="pulse-reply-copy">
        <p class="pulse-byline">${authorMarkup(name, reply.accountId)} <span>${escapeHTML(timeLabel(reply))}</span></p>
        <p class="pulse-text">${renderPostBody(reply.body, directory)}</p>
      </div>
      ${readOnly ? "" : `
        <div class="pulse-reply-tools">
          <button type="button" class="pulse-action is-like" data-reply-like="${index}" aria-pressed="${liked}" aria-label="Like this comment, ${likes.length} ${likes.length === 1 ? "like" : "likes"}">${icon("like")}<span>${likes.length || ""}</span></button>
          ${mine ? `<button type="button" class="pulse-action is-delete" data-reply-delete="${index}" aria-label="Delete your comment">${icon("trash")}</button>` : ""}
        </div>`}
    </article>`;
}

// Delete shows on your own posts only; firestore.rules checks it again.
export function renderPostCard(post, { directory, accountId = "", canReport = false, readOnly = false }) {
  const official = post.type === "league";
  const name = official ? "LSL Official" : post.author;
  const mine = Boolean(accountId) && post.accountId === accountId && (!official || canReport);
  const topReply = readOnly ? null : rankedReplies(post)[0];
  const liked = Boolean(accountId) && post.likesBy.includes(accountId);
  const likes = post.likesBy.length;
  const comments = post.replies.length;
  const details = [timeLabel(post), post.reporter].filter(Boolean).join(" · ");

  return `
    <article class="pulse-post${official ? " is-official" : ""}" data-post-id="${escapeHTML(post.id)}">
      ${official ? '<span class="pulse-avatar is-official" aria-hidden="true"><img src="./Logos/lsl-mark.webp" alt=""></span>' : avatarMarkup(name, directory.get(post.accountId)?.avatarDataUrl)}
      <div class="pulse-post-body">
        <p class="pulse-byline">${authorMarkup(name, official ? "" : post.accountId)} <span>${escapeHTML(details)}</span></p>
        ${post.title ? `<h3>${escapeHTML(post.title)}</h3>` : ""}
        <p class="pulse-text">${renderPostBody(post.body, directory)}</p>
        ${post.imageDataUrl ? `<img class="pulse-photo" src="${escapeHTML(post.imageDataUrl)}" alt="Photo posted by ${escapeHTML(name)}">` : ""}
        <footer class="pulse-actions">
          ${readOnly
            ? `<span class="pulse-action is-like">${icon("like")}<span>${likes}</span><span class="sr-only"> likes</span></span>
               <span class="pulse-action">${icon("comment")}<span>${comments}</span><span class="sr-only"> comments</span></span>`
            : `<button type="button" class="pulse-action is-like" data-react="likesBy" aria-pressed="${liked}" aria-label="Like, ${likes}">${icon("like")}<span>${likes || "Like"}</span></button>
               <button type="button" class="pulse-action is-comment" data-open-comments aria-haspopup="dialog">${icon("comment")}<span>${comments ? `${comments} ${comments === 1 ? "comment" : "comments"}` : "Comment"}</span></button>
               ${mine ? `<button type="button" class="pulse-action is-delete" data-post-delete aria-label="Delete your post">${icon("trash")}</button>` : ""}`}
        </footer>
        ${topReply ? `<div class="pulse-top-reply">${renderReply(topReply, { directory, accountId, readOnly: true })}</div>` : ""}
      </div>
    </article>`;
}
