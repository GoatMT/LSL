import { goalsBySide, renderShootout } from "../../components/matchCard.js?v=202701011559";
import { getMatchTeams, playerMap, regularSeasonGameLabel, winnerTeamId } from "../core/leagueEngine.js?v=202701011559";
import { escapeHTML, formatDate, initials } from "../core/utils.js?v=202701011559";

// The picture people download or share from a game page. Each team has its own side:
// logo, name, score and that team's scorers.
const WIDTH = 1200;
const MAX_ROWS = 6;
const ROW = 47;
const COLORS = { canvas: "#171a18", panel: "#222623", green: "#14532d", gold: "#d5b56f", ink: "#f2f3ef", muted: "#bdc3bd", line: "#3c433e" };

const goalCount = (count) => `${count} ${count === 1 ? "goal" : "goals"}`;

// Everything the picture and its caption say, worked out from the match record.
export function matchSummary(match, data, homeName, awayName) {
  const teams = getMatchTeams(data, match);
  const players = playerMap(data);
  const goals = goalsBySide(match, players);
  const scored = Number.isFinite(match.homeScore) && Number.isFinite(match.awayScore);
  const winner = winnerTeamId(match);
  const row = (event) => ({ name: event.name || players.get(event.playerId)?.name || "Name not recorded", goals: Number(event.goals) || 0 });
  const list = (events) => events.map(row).filter((item) => item.goals > 0);

  const side = (key) => {
    const score = scored ? match[`${key}Score`] : null;
    const scorers = list(goals[key]);
    const missing = scored ? score - scorers.reduce((sum, item) => sum + item.goals, 0) : 0;
    let note = "";
    if (score === 0) note = "No goals";
    else if (!scorers.length) note = goals.unknown.length ? "" : "Scorers not recorded";
    else if (missing > 0 && !goals.unknown.length) note = `+ ${goalCount(missing)}, scorer not recorded`;
    return { team: teams[key], name: key === "home" ? homeName : awayName, score, scorers, note, won: Boolean(winner) && winner === match[`${key}TeamId`] };
  };

  // How it ended, when that was not just the final whistle.
  const status = String(match.status || "");
  const ending = renderShootout(match, { home: homeName, away: awayName }).replace(/<[^>]+>/g, "")
    || (/penalt|default|extra time|early/i.test(status) ? status.match(/\((.+)\)/)?.[1] || status : "");
  const label = regularSeasonGameLabel(data.matches, match);
  return {
    heading: [data.year, match.division, label].filter(Boolean).join("  |  "),
    date: match.date ? formatDate(match.date) : "Date not recorded",
    home: side("home"),
    away: side("away"),
    unknown: list(goals.unknown),
    ending,
  };
}

// Only as tall as the longer list of scorers needs.
function panelHeight({ home, away }) {
  const rows = Math.max(...[home, away].map((side) => side.scorers.length + (side.note ? 1 : 0)));
  return 394 + Math.min(Math.max(rows, 3), MAX_ROWS) * ROW;
}

const scorerText = (scorers) => scorers.map((item) => `${item.name} (${item.goals})`).join(", ");

function captionFor({ name, score, scorers, note }) {
  return `${name}${score === null ? "" : ` ${score}`}: ${[scorerText(scorers), note].filter(Boolean).join(", ") || "Scorers not recorded"}`;
}

export function renderMatchSummarySection(match, data, homeName, awayName) {
  const summary = matchSummary(match, data, homeName, awayName);
  const scored = summary.home.score !== null;
  const caption = [captionFor(summary.home), captionFor(summary.away), summary.unknown.length ? `Team not recorded: ${scorerText(summary.unknown)}` : "", summary.ending].filter(Boolean);
  return `
    <section class="section-panel match-share-panel" aria-labelledby="match-share-title">
      <div class="section-head"><div><span class="eyebrow">Share This Result</span><h2 id="match-share-title">Match Summary Graphic</h2><p>Each team's score and scorers, side by side. Download it or share it.</p></div></div>
      <canvas class="match-summary-canvas" width="${WIDTH}" height="${panelHeight(summary) + 234}" role="img" aria-label="${escapeHTML(`${homeName} versus ${awayName}, ${summary.date}. ${caption.join(". ")}.`)}"></canvas>
      <div class="button-row match-share-actions"><button type="button" class="button primary" data-match-summary-download>Download PNG</button><button type="button" class="button secondary" data-match-summary-share>Share Image</button></div>
      <p class="match-summary-status source-note" role="status" aria-live="polite">${scored ? "" : "The score is not recorded, so the picture says so."}</p>
    </section>
  `;
}

// ---------- Drawing ----------

const font = (weight, size) => `${weight} ${size}px Inter, "Segoe UI", system-ui, sans-serif`;

// The biggest size that fits on one line, then an ellipsis if even the smallest does not.
function fitText(context, text, weight, size, smallest, width) {
  let current = size;
  context.font = font(weight, current);
  while (current > smallest && context.measureText(text).width > width) {
    current -= 2;
    context.font = font(weight, current);
  }
  let shown = text;
  while (shown.length > 1 && context.measureText(shown).width > width) shown = `${shown.slice(0, -2).trimEnd()}…`;
  return shown;
}

function box(context, x, y, width, height, radius) {
  context.beginPath();
  if (context.roundRect) context.roundRect(x, y, width, height, radius);
  else context.rect(x, y, width, height);
}

function drawLogo(context, side, image, center, top, size) {
  const left = center - size / 2;
  context.save();
  box(context, left, top, size, size, 14);
  context.fillStyle = image ? side.team?.logoBg || "#ffffff" : COLORS.green;
  context.fill();
  context.clip();
  if (image) {
    const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, center - width / 2, top + (size - height) / 2, width, height);
  } else {
    context.fillStyle = COLORS.ink;
    context.textAlign = "center";
    context.font = font(800, 48);
    context.fillText(initials(side.name, 3), center, top + size / 2 + 17);
  }
  context.restore();
}

function drawSide(context, side, image, left, height) {
  const top = 140;
  const width = 540;
  const center = left + width / 2;
  box(context, left, top, width, height, 16);
  context.fillStyle = COLORS.panel;
  context.fill();
  context.strokeStyle = side.won ? COLORS.gold : COLORS.line;
  context.lineWidth = side.won ? 5 : 2;
  context.stroke();

  drawLogo(context, side, image, center, top + 26, 124);
  if (side.won) {
    box(context, left + width - 150, top + 26, 124, 42, 21);
    context.fillStyle = COLORS.gold;
    context.fill();
    context.fillStyle = COLORS.canvas;
    context.textAlign = "center";
    context.font = font(800, 24);
    context.fillText("Winner", left + width - 88, top + 55);
  }
  context.textAlign = "center";
  context.fillStyle = COLORS.ink;
  context.fillText(fitText(context, side.name, 800, 46, 32, width - 56), center, top + 206);
  context.fillStyle = side.won ? COLORS.gold : COLORS.ink;
  context.font = font(800, side.score === null ? 40 : 124);
  context.fillText(side.score === null ? "No score" : String(side.score), center, top + (side.score === null ? 290 : 324));

  context.fillStyle = COLORS.line;
  context.fillRect(left + 32, top + 354, width - 64, 2);
  const shown = side.scorers.length + (side.note ? 1 : 0) > MAX_ROWS ? side.scorers.slice(0, MAX_ROWS - 1) : side.scorers;
  const hidden = side.scorers.length - shown.length;
  let y = top + 404;
  shown.forEach((item) => {
    const goals = goalCount(item.goals);
    context.textAlign = "right";
    context.fillStyle = COLORS.gold;
    context.font = font(800, 32);
    const goalsWidth = context.measureText(goals).width;
    context.fillText(goals, left + width - 32, y);
    context.textAlign = "left";
    context.fillStyle = COLORS.ink;
    context.fillText(fitText(context, item.name, 600, 34, 26, width - 88 - goalsWidth), left + 32, y);
    y += ROW;
  });
  const note = hidden ? `+ ${hidden} more ${hidden === 1 ? "scorer" : "scorers"}` : side.note;
  if (note) {
    context.textAlign = shown.length ? "left" : "center";
    context.fillStyle = COLORS.muted;
    context.fillText(fitText(context, note, 600, 28, 22, width - 64), shown.length ? left + 32 : center, y);
  }
}

function drawSummary(context, summary, logos) {
  const panel = panelHeight(summary);
  const bottom = 140 + panel;
  context.fillStyle = COLORS.canvas;
  context.fillRect(0, 0, WIDTH, bottom + 94);
  context.fillStyle = COLORS.green;
  context.fillRect(0, 0, WIDTH, 14);
  context.fillStyle = COLORS.gold;
  context.fillRect(0, 14, WIDTH, 5);

  context.textAlign = "center";
  context.fillText(fitText(context, summary.heading, 800, 34, 24, WIDTH - 80), WIDTH / 2, 72);
  context.fillStyle = COLORS.muted;
  context.font = font(600, 28);
  context.fillText(summary.date, WIDTH / 2, 112);

  drawSide(context, summary.home, logos.home, 40, panel);
  drawSide(context, summary.away, logos.away, 620, panel);

  const extra = [summary.ending, summary.unknown.length ? `Team not recorded: ${scorerText(summary.unknown)}` : ""].filter(Boolean).join("  |  ");
  context.textAlign = "center";
  if (extra) {
    context.fillStyle = COLORS.ink;
    context.fillText(fitText(context, extra, 700, 28, 20, WIDTH - 80), WIDTH / 2, bottom + 38);
  }
  context.fillStyle = COLORS.muted;
  context.font = font(700, 22);
  context.fillText("LANTERN SOCCER LEAGUE", WIDTH / 2, bottom + (extra ? 74 : 54));
}

function loadLogo(team) {
  if (!team?.logo) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = team.logo;
  });
}

export function initializeMatchSummaryImage(root, match, data, homeName, awayName) {
  const canvas = root.querySelector(".match-summary-canvas");
  const download = root.querySelector("[data-match-summary-download]");
  const share = root.querySelector("[data-match-summary-share]");
  const status = root.querySelector(".match-summary-status");
  const context = canvas?.getContext("2d");
  if (!canvas || !context || !download || !share) return;

  const supportsImageShare = (() => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof File !== "function") return false;
    if (typeof navigator.canShare !== "function") return true;
    try {
      return navigator.canShare({ files: [new File([""], "lsl-share-check.png", { type: "image/png" })] });
    } catch {
      return false;
    }
  })();
  share.hidden = !supportsImageShare;
  if (typeof canvas.toBlob !== "function") {
    download.disabled = true;
    share.hidden = true;
    status.textContent = "PNG export is not supported in this browser.";
    return;
  }
  const summary = matchSummary(match, data, homeName, awayName);
  drawSummary(context, summary, {});
  const ready = Promise.all([loadLogo(summary.home.team), loadLogo(summary.away.team)]).then(([home, away]) => drawSummary(context, summary, { home, away }));

  const slug = (value) => String(value || "team").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "team";
  const fileName = `${slug(homeName)}-vs-${slug(awayName)}-${slug(match.id || "match")}.png`;
  const createBlob = () => ready.then(() => new Promise((resolve) => {
    try { canvas.toBlob((blob) => resolve(blob || null), "image/png"); }
    catch { resolve(null); }
  }));
  const toFile = async () => {
    const blob = await createBlob();
    try { return blob ? new File([blob], fileName, { type: "image/png" }) : null; }
    catch { return null; }
  };
  download.addEventListener("click", () => {
    createBlob().then((blob) => {
      if (!blob) { status.textContent = "The image could not be created in this browser."; return; }
      try {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1_000);
        status.textContent = "Match summary image downloaded.";
      } catch {
        status.textContent = "The image could not be downloaded in this browser.";
      }
    });
  });
  share.addEventListener("click", async () => {
    const file = await toFile();
    if (!file) { status.textContent = "The image could not be created in this browser."; return; }
    if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [file] })) {
      status.textContent = "This browser cannot share image files. Use Download PNG instead.";
      return;
    }
    try {
      await navigator.share({ files: [file], title: `${homeName} vs ${awayName}`, text: `LSL match summary - ${formatDate(match.date)}` });
      status.textContent = "Match summary shared.";
    } catch (error) {
      if (error?.name !== "AbortError") status.textContent = "The share sheet could not open. Use Download PNG instead.";
    }
  });
}
