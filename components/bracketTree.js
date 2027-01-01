import { escapeHTML } from "../js/core/utils.js?v=202701011535";

// Lays out knockout rounds as a tree: every game sits halfway between the two
// games that feed it, with a line from each. Used by all playoff brackets.
// Styles: css/pages/playoff-bracket.css.

const toList = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const isThirdPlace = (match) => /^(3rd|third)\b/i.test(match.label || "");
const teamIds = (match) => [match.homeTeamId, match.awayTeamId].filter(Boolean);

// The games in the round before that send a team into this one. A game whose
// winner is not known yet still counts when one of its teams is pencilled in.
function findFeeders(match, earlier) {
  const ids = teamIds(match);
  return earlier.filter((game) => {
    const winner = game.winnerId || game.winnerTeamId;
    return winner ? ids.includes(winner) : teamIds(game).some((id) => ids.includes(id));
  });
}

function buildTree(rounds) {
  const columns = rounds.map((round) => toList(round.matches).filter((match) => !isThirdPlace(match)).map((match) => ({ match, feeders: [] })));
  columns.forEach((column, index) => {
    if (!index) return;
    const earlier = columns[index - 1];
    const used = new Set();
    column.forEach((node) => {
      const found = findFeeders(node.match, earlier.map((item) => item.match));
      node.feeders = earlier.filter((item) => found.includes(item.match) && !used.has(item)).slice(0, 2);
      node.feeders.forEach((item) => used.add(item));
    });
    // Teams still to be decided: join what is left in order.
    const open = earlier.filter((item) => !used.has(item));
    column.forEach((node) => {
      while (open.length && node.feeders.length < 2 - Math.max(0, teamIds(node.match).length - node.feeders.length)) node.feeders.push(open.shift());
    });
  });

  let rows = 0;
  const place = (node) => {
    if (node.start) return;
    if (!node.feeders.length) {
      rows += 1;
      node.start = rows;
      node.end = rows + 1;
      return;
    }
    node.feeders.forEach(place);
    node.start = Math.min(...node.feeders.map((item) => item.start));
    node.end = Math.max(...node.feeders.map((item) => item.end));
  };
  [...columns].reverse().forEach((column) => column.forEach(place));
  return { columns, rows };
}

// One curve from the middle of each feeding game to the middle of this one.
function renderLines(node, column) {
  if (!node.feeders.length) return "";
  const size = node.end - node.start;
  const paths = node.feeders.map((item) => {
    const from = (((item.start + item.end) / 2 - node.start) / size) * 100;
    return `<path d="M0 ${from} C 55 ${from} 45 50 100 50" />`;
  });
  return `<svg class="tree-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="grid-column:${column};grid-row:${node.start + 1} / ${node.end + 1}">${paths.join("")}</svg>`;
}

/**
 * @param rounds      [{ name, matches }] from first round to final
 * @param renderGame  (match, round) => HTML for one game card
 */
export function renderBracketTree(rounds, renderGame) {
  const list = toList(rounds).filter((round) => toList(round.matches).length);
  const { columns, rows } = buildTree(list);
  const extras = list.flatMap((round, index) => toList(round.matches).filter(isThirdPlace).map((match) => ({ match, round, index })));
  const slot = (html, column, row, name = "") => `<div class="tree-slot${name}" style="grid-column:${column};grid-row:${row}">${html}</div>`;

  return `
    <div class="bracket-scroll" tabindex="0" role="region" aria-label="Playoff bracket">
      <div class="bracket-tree" style="--rounds:${list.length};--rows:${rows}">
        ${list
          .map((round, index) => {
            const column = index * 2 + 1;
            const games = [...columns[index]].sort((a, b) => a.start - b.start);
            return `
              <h3 style="grid-column:${column}">${escapeHTML(round.name)}</h3>
              ${games.map((node) => `${index ? renderLines(node, column - 1) : ""}${slot(renderGame(node.match, round), column, `${node.start + 1} / ${node.end + 1}`)}`).join("")}
              ${extras.filter((item) => item.index === index).map((item, extra) => slot(renderGame(item.match, round), column, rows + 2 + extra, " is-extra")).join("")}`;
          })
          .join("")}
      </div>
    </div>`;
}
