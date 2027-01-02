import { escapeHTML, initials } from "../js/core/utils.js?v=202701020337";

const FORMATIONS = {
  "2-3-1": [
    { slot: "GK", x: 50, y: 87 },
    { slot: "LB", x: 27, y: 68 },
    { slot: "RB", x: 73, y: 68 },
    { slot: "LM", x: 18, y: 45 },
    { slot: "CM", x: 50, y: 47 },
    { slot: "RM", x: 82, y: 45 },
    { slot: "ST", x: 50, y: 23 },
  ],
  "3-2-1": [
    { slot: "GK", x: 50, y: 87 },
    { slot: "LB", x: 19, y: 68 },
    { slot: "CB", x: 50, y: 70 },
    { slot: "RB", x: 81, y: 68 },
    { slot: "LM", x: 31, y: 44 },
    { slot: "RM", x: 69, y: 44 },
    { slot: "ST", x: 50, y: 23 },
  ],
  "2-2-2": [
    { slot: "GK", x: 50, y: 87 },
    { slot: "LB", x: 27, y: 68 },
    { slot: "RB", x: 73, y: 68 },
    { slot: "LM", x: 29, y: 46 },
    { slot: "RM", x: 71, y: 46 },
    { slot: "LW", x: 31, y: 23 },
    { slot: "RW", x: 69, y: 23 },
  ],
};

function confirmedLineup(match, teamId) {
  if (!Array.isArray(match?.lineups)) return null;
  const lineup = match.lineups.find((entry) => String(entry?.teamId || "") === String(teamId || ""));
  const layout = FORMATIONS[lineup?.formation];
  const entries = Array.isArray(lineup?.players) ? lineup.players : [];
  if (lineup?.status !== "confirmed" || !layout || entries.length !== 7) return null;
  if (!String(lineup.source || "").trim() || !Number.isFinite(Date.parse(lineup.confirmedAt || ""))) return null;

  const ids = entries.map((entry) => String(entry?.playerId || ""));
  const slots = entries.map((entry) => String(entry?.slot || "").toUpperCase());
  if (ids.some((id) => !id) || new Set(ids).size !== 7 || new Set(slots).size !== 7) return null;
  if (layout.some(({ slot }) => !slots.includes(slot))) return null;

  const bySlot = new Map(entries.map((entry, index) => [slots[index], entry]));
  return {
    ...lineup,
    players: layout.map((position) => {
      const entry = bySlot.get(position.slot);
      const rating = Number(entry.rating);
      return {
        ...position,
        playerId: String(entry.playerId),
        name: String(entry.name || entry.playerName || "Player"),
        jersey: entry.jersey == null ? "" : String(entry.jersey),
        rating: Number.isFinite(rating) && rating >= 0 && rating <= 10 ? rating : null,
      };
    }),
  };
}

function playerCard(player) {
  const rating = player.rating;
  const ratingText = rating == null ? "N/R" : rating.toFixed(1);
  const ratingLabel = rating == null ? "Rating not recorded" : `Match rating ${ratingText} out of 10`;
  const ratingClass = rating == null ? "unrated" : rating >= 8 ? "high" : rating >= 6 ? "mid" : "low";
  const href = `./player.html?id=${encodeURIComponent(player.playerId)}`;
  return `
    <a class="match-lineup-player" href="${escapeHTML(href)}" style="--player-x:${player.x}%;--player-y:${player.y}%" aria-label="${escapeHTML(`${player.name}, ${player.slot}, ${ratingLabel}`)}">
      <span class="match-lineup-rating ${ratingClass}" aria-hidden="true">${ratingText}</span>
      <span class="match-lineup-avatar">${escapeHTML(player.jersey || initials(player.name, 2))}</span>
      <span class="match-lineup-player-name">${escapeHTML(player.name)}</span>
      <span class="match-lineup-player-slot">${escapeHTML(player.slot)}</span>
    </a>
  `;
}

function teamBoard(team, match) {
  const lineup = confirmedLineup(match, team?.id);
  const teamName = team?.name || "Team TBA";
  if (!lineup) {
    return `
      <article class="match-lineup-team">
        <div class="match-lineup-team-head"><div><span class="eyebrow">${escapeHTML(teamName)}</span><h3>Formation not recorded</h3></div><span class="match-lineup-status">Not recorded</span></div>
        <div class="match-lineup-pitch is-empty" role="img" aria-label="No confirmed formation recorded for ${escapeHTML(teamName)}"><span>No confirmed match lineup</span></div>
        <p class="match-lineup-team-note">Player appearances and formation will show here when confirmed matchday data is added.</p>
      </article>
    `;
  }

  return `
    <article class="match-lineup-team">
      <div class="match-lineup-team-head"><div><span class="eyebrow">${escapeHTML(teamName)}</span><h3>${escapeHTML(lineup.formation)}</h3></div><span class="match-lineup-status confirmed">Confirmed</span></div>
      <div class="match-lineup-pitch" role="group" aria-label="${escapeHTML(`${teamName} confirmed ${lineup.formation} formation`)}">
        <span class="match-lineup-pitch-mark center-circle" aria-hidden="true"></span>
        <span class="match-lineup-pitch-mark halfway-line" aria-hidden="true"></span>
        <span class="match-lineup-pitch-mark penalty-area top" aria-hidden="true"></span>
        <span class="match-lineup-pitch-mark penalty-area bottom" aria-hidden="true"></span>
        ${lineup.players.map(playerCard).join("")}
      </div>
      <p class="match-lineup-team-note">Confirmed ${escapeHTML(String(lineup.confirmedAt).slice(0, 10))} · Source: ${escapeHTML(lineup.source)}</p>
    </article>
  `;
}

export function renderMatchLineupsAndRatings(match, home, away) {
  return `
    <section class="section-panel game-lineups-panel" aria-labelledby="game-lineups-title">
      <div class="section-head">
        <div><span class="eyebrow">Matchday</span><h2 id="game-lineups-title">Formations &amp; Player Ratings</h2><p>Confirmed seven-player formations and recorded match ratings out of 10.</p></div>
        <span class="match-rating-legend"><span aria-hidden="true">7.0</span> Match rating / 10</span>
      </div>
      <div class="match-lineup-grid">${teamBoard(home, match)}${teamBoard(away, match)}</div>
      <p class="match-lineup-integrity-note">“N/R” means a player rating was not recorded. Lineups and ratings are shown only when confirmed match data is available.</p>
    </section>
  `;
}

export { confirmedLineup };
