const NEW_FOR_MS = 3 * 24 * 60 * 60 * 1000;

// Articles dated within the last three days, newest first. Older articles are
// never announced, so publishing this for the first time sends no backlog.
function newArticles(data = {}, now = Date.now()) {
  const list = Array.isArray(data.articles) ? data.articles : data.articles ? [data.articles] : [];
  return list
    .map((article) => ({ id: String(article?.id || ""), headline: String(article?.headline || "New LSL News"), time: Date.parse(`${article?.date || ""} 12:00:00`) }))
    .filter((article) => /^[\w-]{1,200}$/.test(article.id) && article.time >= now - NEW_FOR_MS && article.time <= now + NEW_FOR_MS / 3)
    .sort((a, b) => b.time - a.time);
}

module.exports = { newArticles };
