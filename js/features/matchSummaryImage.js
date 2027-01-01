import { escapeHTML, formatDate } from "../core/utils.js?v=202701011440";

const WIDTH = 1200;
const HEIGHT = 630;

function wrapText(context, value, maxWidth, maxLines = 2) {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawWrapped(context, text, x, y, width, lineHeight, maxLines = 2) {
  wrapText(context, text, width, maxLines).forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
}

function scorerLines(match) {
  const scorers = Array.isArray(match.scorers) ? match.scorers : match.scorers ? [match.scorers] : [];
  return scorers
    .filter((event) => (event.name || event.playerName) && Number.isFinite(Number(event.goals)) && Number(event.goals) > 0)
    .map((event) => `${event.name || event.playerName}  |  ${event.goals} ${Number(event.goals) === 1 ? "goal" : "goals"}`);
}

export function renderMatchSummarySection(match, data, homeName, awayName) {
  const scoreRecorded = match.homeScore != null && match.awayScore != null && match.homeScore !== "" && match.awayScore !== "" && Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore));
  const scorers = scorerLines(match);
  return `
    <section class="section-panel match-share-panel" aria-labelledby="match-share-title">
      <div class="section-head"><div><span class="eyebrow">Share This Result</span><h2 id="match-share-title">Match Summary Graphic</h2><p>Download or share a clean image with the recorded score, scorers, and date.</p></div></div>
      <canvas class="match-summary-canvas" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Match summary: ${escapeHTML(homeName)} versus ${escapeHTML(awayName)}, score ${escapeHTML(scoreRecorded ? `${match.homeScore} to ${match.awayScore}` : "not recorded")}, ${escapeHTML(formatDate(match.date))}."></canvas>
      <p class="match-summary-alt">${escapeHTML(homeName)} ${escapeHTML(scoreRecorded ? `${match.homeScore} - ${match.awayScore}` : "(score not recorded)")} ${escapeHTML(awayName)} | ${escapeHTML(formatDate(match.date))} | ${escapeHTML(scorers.length ? scorers.join("; ") : "Scorers not recorded")}</p>
      <div class="button-row match-share-actions"><button type="button" class="button primary" data-match-summary-download>Download PNG</button><button type="button" class="button secondary" data-match-summary-share>Share Image</button></div>
      <p class="match-summary-status source-note" role="status" aria-live="polite">${scoreRecorded ? "Image ready. Values shown come from this match record." : "Score is not recorded; the graphic will say so rather than estimate it."}</p>
    </section>
  `;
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

  const colors = { canvas: "#171a18", panel: "#222623", green: "#14532d", gold: "#d5b56f", ink: "#f2f3ef", muted: "#bdc3bd", line: "#3c433e" };
  context.fillStyle = colors.canvas;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = colors.green;
  context.fillRect(0, 0, WIDTH, 14);
  context.fillStyle = colors.gold;
  context.fillRect(0, 14, WIDTH, 5);
  context.fillStyle = colors.panel;
  context.fillRect(42, 50, WIDTH - 84, HEIGHT - 94);
  context.strokeStyle = colors.line;
  context.lineWidth = 2;
  context.strokeRect(42, 50, WIDTH - 84, HEIGHT - 94);

  context.fillStyle = colors.gold;
  context.font = "700 22px system-ui, sans-serif";
  context.fillText(`${data.year || "LSL"}  |  ${match.division || "League"}  |  ${match.stage === "playoffs" ? "Playoffs" : match.stage === "regular" ? "Regular Season" : "Match"}`, 80, 100);
  context.fillStyle = colors.ink;
  context.font = "800 46px system-ui, sans-serif";
  drawWrapped(context, homeName, 80, 175, 370, 54, 2);
  drawWrapped(context, awayName, 750, 175, 370, 54, 2);
  context.textAlign = "center";
  context.fillStyle = colors.muted;
  context.font = "700 22px system-ui, sans-serif";
  context.fillText("FINAL SCORE", WIDTH / 2, 145);
  context.fillStyle = colors.ink;
  context.font = "800 76px system-ui, sans-serif";
  const hasScore = match.homeScore != null && match.awayScore != null && match.homeScore !== "" && match.awayScore !== "" && Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore));
  context.fillText(hasScore ? `${match.homeScore}  -  ${match.awayScore}` : "Not recorded", WIDTH / 2, 240);
  context.textAlign = "left";

  context.strokeStyle = colors.gold;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(80, 285);
  context.lineTo(WIDTH - 80, 285);
  context.stroke();
  context.fillStyle = colors.gold;
  context.font = "700 20px system-ui, sans-serif";
  context.fillText("GOAL SCORERS", 80, 330);
  context.fillStyle = colors.ink;
  context.font = "600 23px system-ui, sans-serif";
  const scorers = scorerLines(match);
  if (scorers.length) {
    scorers.slice(0, 5).forEach((line, index) => context.fillText(line, 80, 372 + index * 30));
    if (scorers.length > 5) {
      context.fillStyle = colors.muted;
      context.font = "600 17px system-ui, sans-serif";
      context.fillText(`+ ${scorers.length - 5} more scorer entries`, 80, 532);
    }
  }
  else {
    context.fillStyle = colors.muted;
    context.fillText("Scorers not recorded", 80, 375);
  }
  context.fillStyle = colors.gold;
  context.font = "700 20px system-ui, sans-serif";
  context.textAlign = "right";
  context.fillText(formatDate(match.date), WIDTH - 80, HEIGHT - 78);
  context.fillStyle = colors.muted;
  context.font = "600 16px system-ui, sans-serif";
  context.fillText("LANTERN SOCCER LEAGUE", WIDTH - 80, HEIGHT - 52);
  context.textAlign = "left";

  const slug = (value) => String(value || "team").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "team";
  const fileName = `${slug(homeName)}-vs-${slug(awayName)}-${slug(match.id || "match")}.png`;
  const createBlob = () => new Promise((resolve) => {
    try { canvas.toBlob((blob) => resolve(blob || null), "image/png"); }
    catch { resolve(null); }
  });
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
