import { escapeHTML } from "../js/core/utils.js?v=202701011535";

export function renderCoachCareerTable(rows = []) {
  if (!rows.length) return `<div class="empty-state">No career rows found for this coach.</div>`;
  return `
    <div class="table-wrap mobile-card-table-wrap">
      <table class="data-table mobile-card-table">
        <thead>
          <tr>
            <th>Year</th><th>Team</th><th class="num">Points</th><th class="num">Games Played</th>
            <th class="num">Wins</th><th class="num">Ties</th><th class="num">Losses</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (row) => `
                <tr>
                  <td data-label="Year">${escapeHTML(row.year)}</td>
                  <td data-label="Team">${escapeHTML(row.team)}</td>
                  <td class="num" data-label="Points">${row.points}</td>
                  <td class="num" data-label="Games Played">${row.gamesPlayed}</td>
                  <td class="num" data-label="Wins">${row.wins}</td>
                  <td class="num" data-label="Ties">${row.ties}</td>
                  <td class="num" data-label="Losses">${row.losses}</td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

