import { escapeHTML } from "../js/core/utils.js?v=202701020314";
import { ROLES } from "../js/models/overallRating.js?v=202701020314";

const PART_NAMES = { scoring: "Scoring", defending: "Team defending", results: "Win percentage", championships: "Championships" };
const PART_NOTES = {
  scoring: "Goals scored in each game",
  defending: "Few goals let in while playing",
  results: "Wins divided by games played",
  championships: "Verified team titles in seasons played",
};

export const ratingText = (rating) => (Number.isFinite(rating) ? String(rating) : "N/A");

// The parts behind one player's rating, for the player page.
export function renderRatingParts(details) {
  if (!details) return "";
  return `
    <section class="section-panel rating-parts">
      <h2>What is behind the ${details.overall} overall</h2>
      <p>Compared with all LSL players across positions and divisions. 75 is the comparison baseline; ratings range from 0 to 99.</p>
      <dl>
        ${details.parts.map(({ part, weight, rating }) => `
          <div>
            <dt>${PART_NAMES[part]}<small>${PART_NOTES[part]}</small></dt>
            <dd><strong>${rating}</strong><span class="rating-bar" aria-hidden="true"><i style="width:${Math.round((rating / 99) * 100)}%"></i></span><small>Counts for ${weight}%</small></dd>
          </div>`).join("")}
      </dl>
      <p><a href="./player-tiers.html#how-overalls-work">How overalls work</a></p>
    </section>`;
}

// The full explanation, for the Player Tiers page.
export function renderRatingGuide(open = false) {
  const weights = ROLES.all.weights;
  return `
    <details class="section-panel rating-guide" id="how-overalls-work"${open ? " open" : ""}>
      <summary><h2>How overalls work</h2><span>What the number means and how it stays fair</span></summary>
      <p>An overall is a 0–99 rating based on a player's recorded performance per game. 75 is the comparison baseline. Every position and division uses the same league-wide comparison pool and formula. A player needs at least 10 recorded games and more than 0.75 goals per game to reach 90 or higher.</p>
      <dl class="rating-weights">
        ${Object.entries(weights).map(([part, weight]) => `
          <div><dt>${PART_NAMES[part]}</dt><dd>${weight}%</dd></div>`).join("")}
      </dl>
      <h3>How it stays fair</h3>
      <ul>
        <li><strong>Everyone uses the same comparison pool.</strong> Position and division do not alter the formula or weights.</li>
        <li><strong>Win percentage counts directly.</strong> Wins are divided by completed games; ties and losses remain in the denominator.</li>
        <li><strong>More seasons do not add points.</strong> Everything is counted per game.</li>
        <li><strong>A short run is pulled toward 75.</strong> Someone with 8 games gets half of their gap from average, and the pull gets weaker with every game.</li>
        <li><strong>90+ requires at least 10 games and more than 0.75 goals per game.</strong> Players who do not meet both thresholds are capped at 89.</li>
        <li><strong>Missing scorers do not hurt anyone.</strong> If only half of a team's goals have a name, that game counts as half a game for scoring.</li>
        <li><strong>A verified championship adds a small bonus.</strong> Credit requires recorded games for the champion team in that season.</li>
        <li><strong>Names and individual awards are never used.</strong> Nobody can set a rating by hand.</li>
      </ul>
      <h3>What it cannot see</h3>
      <p>The league records goals and scores, not tackles, passes or saves for every game. Team goals allowed are used as the same defending proxy for everyone. Players with the same recorded inputs receive the same rating regardless of position or division.</p>
    </details>`;
}
