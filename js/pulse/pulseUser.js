import { setupLayout } from "../core/layout.js?v=202701020337";
import { emptyPage, escapeHTML, getQueryParam, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020337";
import { fetchAllPulseAccounts, fetchAllPulsePosts } from "./pulseFirebase.js?v=202701020337";
import { accountDirectory, avatarMarkup, officialPosts, renderPostCard, renderReply } from "./pulseShared.js?v=202701020337";

// One Pulse account: what it posted, commented on and liked.
setupLayout("lsl-pulse.html");

const root = document.getElementById("page-root");
const accountId = getQueryParam("id") || "";
let posts = [];
let directory = accountDirectory();
let activeTab = "posts";

const TABS = {
  posts: { label: "Posts", empty: "No posts yet.", items: () => posts.filter((post) => post.accountId === accountId).map((post) => ({ post })) },
  comments: {
    label: "Comments",
    empty: "No comments yet.",
    items: () => posts.flatMap((post) => post.replies.map((reply, index) => ({ post, reply, index })).filter(({ reply }) => reply.accountId === accountId)),
  },
  likes: { label: "Likes", empty: "No likes yet.", items: () => posts.filter((post) => post.likesBy.includes(accountId)).map((post) => ({ post })) },
};

function renderItem({ post, reply, index }) {
  if (!reply) return renderPostCard(post, { directory, readOnly: true });
  return `
    <article class="pulse-post is-comment-item">
      ${renderReply({ reply, index }, { directory, readOnly: true })}
      <blockquote class="pulse-context"><strong>On a post by ${escapeHTML(post.type === "league" ? "LSL Official" : post.author)}</strong><p class="pulse-text">${escapeHTML(post.title || post.body)}</p></blockquote>
    </article>`;
}

function drawItems() {
  const { items, empty } = TABS[activeTab];
  const list = items();
  root.querySelectorAll("[data-tab]").forEach((button) => {
    const active = button.dataset.tab === activeTab;
    button.setAttribute("aria-selected", active);
    button.tabIndex = active ? 0 : -1;
  });
  const feed = root.querySelector("#pulse-items");
  feed.setAttribute("aria-labelledby", `pulse-tab-${activeTab}`);
  feed.innerHTML = list.length ? list.map(renderItem).join("") : `<p class="pulse-empty">${empty}</p>`;
  feed.querySelectorAll(".pulse-post").forEach((post, order) => {
    post.classList.add("is-new");
    post.style.setProperty("--order", Math.min(order, 7));
  });
}

async function init() {
  setDocumentTitle("LSL Pulse Account");
  if (!accountId) {
    root.innerHTML = emptyPage("Account not found", "This link does not include a Pulse account.", { href: "./lsl-pulse.html?tab=users", label: "Back to Pulse" });
    return;
  }
  root.innerHTML = statusMessage("loading", "Loading account...");
  const [activity, accounts] = await Promise.all([fetchAllPulsePosts(), fetchAllPulseAccounts()]);
  // Newest first. Older league posts have no saved time, so they go last.
  posts = [...officialPosts(activity.officialInteractions, activity.officialPosts), ...activity.userPosts]
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  directory = accountDirectory(accounts);

  const everything = [...posts, ...posts.flatMap((post) => post.replies)];
  const account = accounts.find((item) => item.id === accountId);
  const name = account?.username || everything.find((item) => item.accountId === accountId)?.author;
  if (!name && activity.failed) {
    root.innerHTML = emptyPage("Could not load this account", "Check your internet connection, then reload the page.", { href: location.href, label: "Try again" });
    return;
  }
  if (!name) {
    root.innerHTML = emptyPage("Account not found", "We could not find that Pulse account.", { href: "./lsl-pulse.html?tab=users", label: "Back to Pulse" });
    return;
  }

  setDocumentTitle(`${name} | LSL Pulse`);
  root.innerHTML = `
    <div class="pulse-layout">
      <div class="pulse-main">
        <header class="pulse-profile-head">
          ${avatarMarkup(name, account?.avatarDataUrl, "large")}
          <div><h1>${escapeHTML(name)}</h1><p>LSL Pulse account</p></div>
          <a class="button secondary small" href="./lsl-pulse.html?tab=users">Back to Pulse</a>
        </header>
        <div class="pulse-tabs" role="tablist" aria-label="Account activity">
          ${Object.entries(TABS).map(([id, tab]) => `<button type="button" role="tab" id="pulse-tab-${id}" data-tab="${id}" aria-controls="pulse-items">${tab.label}<small>${tab.items().length}</small></button>`).join("")}
        </div>
        <section class="pulse-feed" id="pulse-items" role="tabpanel"></section>
      </div>
    </div>`;
  root.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-tab]");
    if (!tab) return;
    activeTab = tab.dataset.tab;
    drawItems();
  });
  drawItems();
}

init();
