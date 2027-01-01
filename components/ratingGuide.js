import { escapeHTML } from "../js/core/utils.js?v=202701011652";
import { ROLES } from "../js/models/overallRating.js?v=202701011652";

const PART_NAMES = { scoring: "Scoring", defending: "Team defending", results: "Results" };
const PART_NOTES = {
  scoring: "Goals scored in each game",
  defending: "Few goals let in while playing",
  results: "Wins and ties in each game",
};

export const ratingText = (rating) => (Number.isFinite(rating) ? String(rating) : "N/A");

// The parts behind one player's rating, for the player page.
export function renderRatingParts(details) {
  if (!details) return "";
  const roles = details.roles.map((role) => ROLES[role].label.toLowerCase()).join(" and ");
  return `
    <section class="section-panel rating-parts">
      <h2>What is behind the ${details.overall} overall</h2>
      <p>Compared with other ${escapeHTML(roles)} in the same division. 70 is average.</p>
      <dl>
        ${details.parts.map(({ part, weight, rating }) => `
          <div>
            <dt>${PART_NAMES[part]}<small>${PART_NOTES[part]}</small></dt>
            <dd><strong>${rating}</strong><span class="rating-bar" aria-hidden="true"><i style="width:${Math.round(((rating - 45) / 54) * 100)}%"></i></span><small>Counts for ${weight}%</small></dd>
          </div>`).join("")}
      </dl>
      <p><a href="./player-tiers.html#how-overalls-work">How overalls work</a></p>
    </section>`;
}

// The full explanation, for the Player Tiers page.
export function renderRatingGuide(open = false) {
  const row = ({ label, weights }) => `<tr><th scope="row">${label}</th>${["scoring", "defending", "results"].map((part) => `<td class="num">${weights[part] ? `${weights[part]}%` : "Not used"}</td>`).join("")}</tr>`;
  return `
    <details class="section-panel rating-guide" id="how-overalls-work"${open ? " open" : ""}>
      <summary><h2>How overalls work</h2><span>What the number means and how it stays fair</span></summary>
      <p>An overall shows how well someone has done in each game they played, compared with players in the same position and division. 70 is average. The lowest possible is 45 and the highest is 99.</p>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th scope="col">Position</th><th scope="col" class="num">Scoring</th><th scope="col" class="num">Team defending</th><th scope="col" class="num">Results</th></tr></thead>
          <tbody>${Object.values(ROLES).map(row).join("")}</tbody>
        </table>
      </div>
      <h3>How it stays fair</h3>
      <ul>
        <li><strong>Every position can reach the top.</strong> Defenders are compared with defenders and goalkeepers with goalkeepers.</li>
        <li><strong>Juniors and Seniors are on the same scale.</strong> Nobody loses points for their division.</li>
        <li><strong>More seasons do not add points.</strong> Everything is counted per game.</li>
        <li><strong>A short run is pulled toward 70.</strong> Someone with 8 games gets half of their gap from average, and the pull gets weaker with every game.</li>
        <li><strong>Missing scorers do not hurt anyone.</strong> If only half of a team's goals have a name, that game counts as half a game for scoring.</li>
        <li><strong>Names, teams and awards are never used.</strong> Nobody can set a rating by hand.</li>
      </ul>
      <h3>What it cannot see</h3>
      <p>The league records goals and scores, not tackles, passes or saves for every game. So teammates in the same position who played the same games and scored the same get the same rating. Where a position was never recorded, the player is compared with others who have none.</p>
    </details>`;
}
