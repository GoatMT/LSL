import { findOnThisWeekHighlight, renderOnThisWeekCallout } from "../models/onThisWeek.js?v=202701020314";

export function renderHomeOnThisWeek(allData = []) {
  const highlight = findOnThisWeekHighlight(allData);
  if (!highlight) return "";
  const content = renderOnThisWeekCallout(highlight);

  return `
    <section class="section-panel home-on-this-week" aria-labelledby="home-on-this-week-title">
      <div class="section-head compact-head">
        <div>
          <span class="eyebrow">League Archive</span>
          <h2 id="home-on-this-week-title">On This Week</h2>
          <p>Archived matches played during this calendar week.</p>
        </div>
        <a class="text-link" href="./lsl-timeline.html">League timeline</a>
      </div>
      ${content}
    </section>
  `;
}
