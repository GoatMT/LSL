import { NAV_LINKS } from "../core/config.js?v=202701020241";
import { setupLayout } from "../core/layout.js?v=202701020241";
import { escapeHTML, setDocumentTitle } from "../core/utils.js?v=202701020241";

setupLayout("404.html");
setDocumentTitle("Page Not Found");

document.getElementById("page-root").innerHTML = `
  <section class="section-panel not-found-panel" aria-labelledby="not-found-title" aria-describedby="not-found-description">
    <div class="not-found-code">404</div>
    <span class="eyebrow">Page Not Found</span>
    <h1 id="not-found-title">This LSL page is not available.</h1>
    <p id="not-found-description">The link may be old, incomplete, or moved. Return to the league home page to keep browsing.</p>
    <label for="find-page">Find a league page</label>
    <input type="search" id="find-page" placeholder="Search pages" aria-controls="page-options">
    <div id="page-options" class="button-row" aria-live="polite"></div>
    <div class="button-row not-found-actions">
      <a class="button primary" href="./index.html">Go To Home Page</a>
      <a class="button" href="./matches.html">Open Matches</a>
    </div>
  </section>
`;

document.getElementById("find-page").addEventListener("input", ({ target }) => {
  const term = target.value.trim().toLowerCase();
  const pages = NAV_LINKS.filter(page => page.label.toLowerCase().includes(term));
  document.getElementById("page-options").innerHTML = !term ? "" :
    pages.map(page => `<a class="button" href="./${escapeHTML(page.href)}">${escapeHTML(page.label)}</a>`).join("") || "No matching pages.";
});


