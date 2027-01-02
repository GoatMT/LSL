import { setupLayout } from "../core/layout.js?v=202701020314";
import { SITE } from "../core/config.js?v=202701020314";
import { loadJSON } from "../core/dataLoader.js?v=202701020314";
import { COMBINE_DAY, EXPECTED_LEAGUE_DATES } from "../core/seasonDates.js?v=202701020314";
import { escapeHTML, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020314";
import { matchToCalendarEvent, renderCalendarButtons } from "../features/calendarLinks.js?v=202701020314";
import { renderCombineCountdown, startCountdown } from "../features/combineCountdown.js?v=202701020314";

// Sign-up opens by itself when the 2027 form in data/shared/forms.json gets
// status "Open" and a link.
setupLayout("signup.html");
setDocumentTitle(`${SITE.upcomingSeason} Sign-Up`);

const root = document.getElementById("page-root");
const NOT_SET = "To be announced";
const known = (value) => (value && !/coming soon|tba/i.test(value) ? value : NOT_SET);

function signUpAction(form) {
  const status = String(form?.status || "").toLowerCase();
  if (status === "open" && /^https:\/\//.test(form.url || "")) {
    return `<a class="button primary" href="${escapeHTML(form.url)}" target="_blank" rel="noopener">Sign up now</a><p>The form opens in a new tab.</p>`;
  }
  if (status === "closed") return "<strong>Sign-up is closed</strong><p>Ask a league organizer about open spots.</p>";
  return "<strong>Sign-up opens soon</strong><p>The form will appear here as soon as the league opens it.</p>";
}

function render(form, event, forms) {
  const calendar = matchToCalendarEvent({ id: "combine-day", date: COMBINE_DAY, activityTitle: "LSL Combine Day (expected)", label: "Combine Day" }, { year: SITE.upcomingSeason, event });
  const details = [
    ["Field", known(event.venue)],
    ["Address", known(event.address)],
    ["Ages", known(event.eligibleAges)],
    ["Cost", known(event.cost)],
    ["Sign-up deadline", known(event.registrationDeadline)],
  ];
  root.innerHTML = `
    <section class="signup-hero">
      <h1>Play in the ${escapeHTML(SITE.upcomingSeason)} LSL season</h1>
      <p>Combine Day is expected on Monday, May 24. It is the first step before teams are made.</p>
      ${renderCombineCountdown()}
      <div class="signup-action">${signUpAction(form)}</div>
      ${renderCalendarButtons(calendar)}
    </section>

    <div class="signup-columns">
      <section class="signup-panel" aria-labelledby="signup-dates">
        <h2 id="signup-dates">Expected dates</h2>
        <ol class="signup-dates">
          ${EXPECTED_LEAGUE_DATES.map((item) => `<li><strong>${escapeHTML(item.label.replace(/ Expected$/, ""))}</strong><span>${escapeHTML(item.date)}</span></li>`).join("")}
        </ol>
        <p>These are planning dates and may change.</p>
      </section>
      <section class="signup-panel" aria-labelledby="signup-details">
        <h2 id="signup-details">Season details</h2>
        <dl class="signup-details">${details.map(([label, value]) => `<div><dt>${label}</dt><dd${value === NOT_SET ? ' class="is-unset"' : ""}>${escapeHTML(value)}</dd></div>`).join("")}</dl>
        <div class="signup-links"><a class="button secondary small" href="./rules.html">Read the rules</a><a class="button secondary small" href="./owners.html">League contacts</a></div>
      </section>
    </div>
    <details class="signup-panel" id="forms-list"><summary>Previous forms</summary>
      ${forms.filter((entry) => entry !== form).map((entry) => `<p>${escapeHTML(entry.title)}: ${escapeHTML(entry.status)}</p>`).join("")}
    </details>`;
  if (location.hash === "#forms-list") root.querySelector("#forms-list").open = true;
  startCountdown(root);
}

async function init() {
  root.innerHTML = statusMessage("loading", "Loading sign-up...");
  const [forms, season] = await Promise.all([
    loadJSON("./data/shared/forms.json", { forms: [] }),
    loadJSON(`./data/${SITE.upcomingSeason}/teams.json`, { event: {} }),
  ]);
  const form = (forms.forms || []).find((item) => item.season === SITE.upcomingSeason && item.category === "League Registration");
  render(form, season.event || {}, forms.forms || []);
}

init();
