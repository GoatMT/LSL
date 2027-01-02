import { initMedia, renderVideo } from "../../components/mediaFrame.js?v=202701020241";
import { loadAllSeasons, loadJSON } from "../core/dataLoader.js?v=202701020241";
import { setupLayout } from "../core/layout.js?v=202701020241";
import { initShareButtons, renderShareButtons } from "../features/shareLinks.js?v=202701020241";
import { emptyPage, escapeHTML, getQueryParam, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020241";

// news.html shows the front page; news.html?id=<article> shows one story.
setupLayout("news.html");
setDocumentTitle("News");

const root = document.getElementById("page-root");
const PAGE_SIZE = 12;
const LOGO = "./Logos/lsl-mark-large.webp";

let articles = [];
let onThisDay = [];
const view = { topic: "All", query: "", shown: PAGE_SIZE, scroll: 0 };

// Some older articles store a single item where newer ones store a list.
const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const articleHref = (article) => `./news.html?id=${encodeURIComponent(article.id)}`;
const playerHref = (id) => `./player.html?id=${encodeURIComponent(id)}`;

const TOPICS = [
  ["Tournament", ["inter-madrasah", "tournament"]],
  ["Trades", ["trade"]],
  ["Postgame", ["postgame"]],
  ["Recaps", ["recap", "results", "final", "review", "preview"]],
  ["Players", ["record", "retirement", "spotlight"]],
];

function topicOf(article) {
  const category = String(article.category || "").toLowerCase();
  return TOPICS.find(([, words]) => words.some((word) => category.includes(word)))?.[0] || "League";
}

function dateValue(article) {
  return Date.parse(`${article.date || ""} 12:00:00`) || 0;
}

function readingTime(article) {
  const words = toList(article.body).join(" ").split(/\s+/).length;
  return `${Math.max(1, Math.round(words / 220))} min read`;
}

// ---------- Pictures ----------

function picture(article, { lead = false } = {}) {
  const name = article.heroName || article.thumbnailName;
  if (name) return `<div class="story-picture is-name"><strong>${escapeHTML(name)}</strong></div>`;
  const original = (lead && article.heroImage) || article.thumbnail || article.heroImage || LOGO;
  const year = String(article.date || "").slice(-4);
  const matchPhoto = { "2024": "./media/2024/2024-asset-001.jpg", "2025": "./media/2025/2025-asset-064.jpg", "2026": "./media/2026/2026-asset-067.jpg" }[year];
  const src = matchPhoto && /\/Logos\//i.test(original) ? matchPhoto : original;
  return `
    <div class="story-picture">
      <img src="${escapeHTML(src)}" alt="" ${lead ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
    </div>`;
}

// ---------- Front page ----------

function storyCard(article, { lead = false } = {}) {
  const heading = lead ? "h2" : "h3";
  return `
    <a class="story-card${lead ? " is-lead" : ""}" href="${escapeHTML(articleHref(article))}" data-story="${escapeHTML(article.id)}">
      ${picture(article, { lead })}
      <div class="story-copy">
        <p class="story-meta"><strong>${escapeHTML(topicOf(article))}</strong><time>${escapeHTML(article.date || "Date not recorded")}</time></p>
        <${heading}><span>${escapeHTML(article.headline)}</span></${heading}>
        ${article.subtitle ? `<p class="story-summary">${escapeHTML(article.subtitle)}</p>` : ""}
      </div>
    </a>`;
}

function matchesView(article) {
  if (view.topic !== "All" && topicOf(article) !== view.topic) return false;
  const words = view.query.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [article.headline, article.subtitle, article.category, ...toList(article.tags)].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}

function renderOnThisDay() {
  if (!onThisDay.length) return "";
  return `
    <section class="news-today" aria-labelledby="news-today-title">
      <h2 id="news-today-title">On this day</h2>
      ${onThisDay.map(({ match, year, home, away }) => `
        <a href="./game.html?id=${encodeURIComponent(match.id)}&season=${encodeURIComponent(year)}">
          <span>${escapeHTML(year)}</span>
          <strong>${escapeHTML(home?.name || "Home")} ${match.homeScore}-${match.awayScore} ${escapeHTML(away?.name || "Away")}</strong>
        </a>`).join("")}
    </section>`;
}

// Redraws the stories only, so the search box keeps its focus while typing.
function drawStories() {
  const found = articles.filter(matchesView);
  const plain = view.topic === "All" && !view.query;
  const visible = found.slice(0, view.shown);
  const [lead, ...rest] = visible;
  root.querySelectorAll("[data-topic]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.topic === view.topic));
  root.querySelector("[data-story-count]").textContent = plain ? "" : `${found.length} ${found.length === 1 ? "story" : "stories"} found`;
  root.querySelector("[data-stories]").innerHTML = !found.length
    ? statusMessage("empty", "No stories match. Try another word or topic.")
    : plain
      ? `<div class="story-top">${storyCard(lead, { lead: true })}<div class="story-side">${rest.slice(0, 3).map((article) => storyCard(article)).join("")}</div></div>
         <div class="story-grid">${rest.slice(3).map((article) => storyCard(article)).join("")}</div>`
      : `<div class="story-grid">${visible.map((article) => storyCard(article)).join("")}</div>`;
  root.querySelector("[data-more-stories]").hidden = visible.length >= found.length;
}

function drawFront() {
  setDocumentTitle("News");
  const counts = Map.groupBy ? Map.groupBy(articles, topicOf) : null;
  const topics = ["All", "League", ...TOPICS.map(([name]) => name)].filter((name) => name === "All" || articles.some((article) => topicOf(article) === name));
  root.innerHTML = `
    <div class="news-front">
      <header class="news-head">
        <div><h1>LSL News</h1><p>Match stories, trades, milestones and league updates.</p></div>
        <label class="news-search"><span class="sr-only">Search news</span><input type="search" placeholder="Search news" value="${escapeHTML(view.query)}" data-news-search></label>
      </header>
      <div class="news-topics" role="group" aria-label="Filter stories by topic">
        ${topics.map((name) => `<button type="button" data-topic="${name}" aria-pressed="false">${name}${counts && name !== "All" ? `<small>${counts.get(name).length}</small>` : ""}</button>`).join("")}
      </div>
      ${renderOnThisDay()}
      <p class="news-count" data-story-count role="status"></p>
      <div data-stories></div>
      <button type="button" class="button secondary news-more" data-more-stories>Show more stories</button>
    </div>`;
  drawStories();
}

// ---------- One story ----------

// Short all-capital lines in the article text are section headings.
function renderBody(article) {
  const lines = toList(article.body);
  if (!lines.length) return "<p>The full story has not been added yet.</p>";
  return lines.map((line) => {
    const isHeading = line.length < 90 && /[A-Z]{2}/.test(line) && line === line.toUpperCase();
    return isHeading ? `<h2>${escapeHTML(line.charAt(0) + line.slice(1).toLowerCase())}</h2>` : `<p>${escapeHTML(line)}</p>`;
  }).join("");
}

function renderPlayers(article) {
  const profiles = toList(article.playerProfiles);
  if (!profiles.length && article.playerProfileId) profiles.push({ id: article.playerProfileId, label: article.playerProfileLabel });
  if (!profiles.length) return "";
  return `<div class="article-players">${profiles.map((profile) => `<a class="button secondary small" href="${escapeHTML(playerHref(profile.id))}">${escapeHTML(profile.label || "View player profile")}</a>`).join("")}</div>`;
}

function renderTradeStats(article) {
  const rows = toList(article.tradeStats);
  if (!rows.length) return "";
  return `
    <section class="article-trade" aria-label="Traded players">
      ${rows.map((row) => `
        <a href="${escapeHTML(playerHref(row.id))}">
          <span>${escapeHTML(row.team)}</span>
          <strong>${escapeHTML(row.name)}</strong>
          <dl><div><dt>2026</dt><dd>${escapeHTML(row.season)}</dd></div><div><dt>Career</dt><dd>${escapeHTML(row.career)}</dd></div></dl>
        </a>`).join("")}
    </section>`;
}

// Same developing story first, then shared tags, then the same topic.
function relatedStories(article) {
  const tags = new Set(toList(article.tags));
  const score = (other) =>
    (article.storyline && other.storyline === article.storyline ? 100 : 0)
    + toList(other.tags).filter((tag) => tags.has(tag)).length * 3
    + (topicOf(other) === topicOf(article) ? 1 : 0);
  return articles
    .filter((other) => other !== article)
    .map((other) => ({ other, score: score(other) }))
    .sort((a, b) => b.score - a.score || dateValue(b.other) - dateValue(a.other))
    .slice(0, 3)
    .map(({ other }) => other);
}

function renderHero(article) {
  if (article.heroVideo) {
    return renderVideo(article.heroVideo, article.headline, article.heroImage || article.thumbnail || "");
  }
  return picture(article, { lead: true });
}

function drawArticle(article) {
  initMedia();
  setDocumentTitle(`${article.headline} | News`);
  const when = [article.date, article.time].filter(Boolean).join(", ");
  root.innerHTML = `
    <div class="article-page">
      <a class="article-back" href="./news.html" data-front>&larr; All news</a>
      <article class="article">
        <header>
          <p class="story-meta"><strong>${escapeHTML(topicOf(article))}</strong>${article.isDeveloping ? "<strong>Developing story</strong>" : ""}</p>
          <h1>${escapeHTML(article.headline)}</h1>
          ${article.subtitle ? `<p class="article-subtitle">${escapeHTML(article.subtitle)}</p>` : ""}
          <p class="article-byline"><strong>${escapeHTML(article.author || "LSL News Desk")}</strong><span>${escapeHTML(when || "Date not recorded")}</span><span>${readingTime(article)}</span></p>
        </header>
        <figure>${renderHero(article)}${article.caption ? `<figcaption>${escapeHTML(article.caption)}</figcaption>` : ""}</figure>
        ${renderTradeStats(article)}
        <div class="article-body">${renderBody(article)}</div>
        <footer>${renderPlayers(article)}${renderShareButtons(articleHref(article), article.headline, { label: "Share this story" })}</footer>
      </article>
      <section class="article-related" aria-labelledby="related-title">
        <h2 id="related-title">Keep reading</h2>
        <div class="story-grid">${relatedStories(article).map((item) => storyCard(item)).join("")}</div>
      </section>
    </div>`;
  initShareButtons(root);
}

// ---------- Moving between the two ----------

function draw() {
  const id = getQueryParam("id");
  const article = articles.find((item) => item.id === id);
  if (article) {
    drawArticle(article);
  } else {
    drawFront();
    if (id) root.querySelector("[data-story-count]").textContent = "That story was not found. Here is the latest news.";
  }
  return article;
}

// The clicked picture grows into the story page where the browser supports it.
async function navigate(update, pictureBefore) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || calm) {
    update();
    return;
  }
  if (pictureBefore) pictureBefore.style.viewTransitionName = "story-picture";
  const transition = document.startViewTransition(() => {
    update();
    const hero = root.querySelector(".article .story-picture");
    if (hero && pictureBefore) hero.style.viewTransitionName = "story-picture";
  });
  await transition.finished.catch(() => {});
  root.querySelector(".article .story-picture")?.style.removeProperty("view-transition-name");
}

root.addEventListener("click", (event) => {
  const plainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0;
  const story = event.target.closest("[data-story]");
  const front = event.target.closest("[data-front]");
  if (plainClick && (story || front)) {
    event.preventDefault();
    if (root.querySelector(".news-front")) view.scroll = window.scrollY;
    history.pushState(null, "", story ? articleHref({ id: story.dataset.story }) : "./news.html");
    navigate(() => {
      draw();
      window.scrollTo({ top: story ? 0 : view.scroll, behavior: "instant" });
      const heading = root.querySelector("h1");
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }, story?.querySelector(".story-picture"));
    return;
  }
  const topic = event.target.closest("[data-topic]");
  if (topic) {
    view.topic = topic.dataset.topic;
    view.shown = PAGE_SIZE;
    navigate(drawStories);
  } else if (event.target.closest("[data-more-stories]")) {
    const before = view.shown;
    view.shown += PAGE_SIZE;
    drawStories();
    root.querySelectorAll(".story-card")[before]?.focus({ preventScroll: true });
  }
});

root.addEventListener("input", (event) => {
  if (!event.target.matches("[data-news-search]")) return;
  view.query = event.target.value.trim();
  view.shown = PAGE_SIZE;
  drawStories();
});

// ---------- On this day ----------

function findOnThisDay(seasons) {
  const today = new Date();
  const todayKey = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return seasons
    .flatMap((data) => {
      const teams = new Map((data.teams || []).map((team) => [team.id, team]));
      return (data.matches || [])
        .filter((match) => Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore) && String(match.date || "").slice(5) === todayKey)
        .map((match) => ({ match, year: data.year, home: teams.get(match.homeTeamId), away: teams.get(match.awayTeamId) }));
    })
    .sort((a, b) => Number(b.year) - Number(a.year))
    .slice(0, 2);
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading news...");
  const [data, seasons] = await Promise.all([
    loadJSON("./data/shared/news-articles.json", { articles: [] }),
    loadAllSeasons().catch(() => []),
  ]);
  articles = toList(data.articles).sort((a, b) => dateValue(b) - dateValue(a) || Number(b.isLatest === true) - Number(a.isLatest === true));
  onThisDay = findOnThisDay(seasons);
  if (!articles.length) {
    root.innerHTML = emptyPage("LSL News", "The news could not be loaded. Check your internet and reload the page.");
    return;
  }
  draw();
  window.addEventListener("popstate", () => navigate(draw));
}

init();
