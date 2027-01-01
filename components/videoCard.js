import { cleanTitle, renderVideo } from "./mediaFrame.js?v=202701011535";
import { escapeHTML, formatDate } from "../js/core/utils.js?v=202701011535";

function detailRows(video) {
  return [
    video.uploadDate ? ["Date", formatDate(video.uploadDate)] : null,
    ["Division", video.division === "Tournament" ? "Inter-Madrasa Tournament" : video.division || "All"],
    video.matchReference && video.matchReference !== video.category ? ["Match", video.matchReference] : null,
  ].filter(Boolean);
}

export function renderVideoCard(video) {
  const media = video.videoUrl
    ? renderVideo(video.videoUrl, video.title || "LSL video")
    : video.thumbnail
      ? `<div class="media-empty"><img src="${escapeHTML(video.thumbnail)}" alt=""></div>`
      : `<div class="media-empty">${escapeHTML(video.category || "LSL Clip")}</div>`;

  return `
    <article class="card media-card video-card">
      ${media}
      <span class="pill">${escapeHTML(video.category || "Video")}</span>
      <h3>${escapeHTML(cleanTitle(video.title))}</h3>
      <p>${escapeHTML(video.description || "Video details will be posted soon.")}</p>
      <ul class="detail-list">
        ${detailRows(video).map(([label, value]) => `<li><strong>${escapeHTML(label)}</strong><span>${escapeHTML(value)}</span></li>`).join("")}
      </ul>
      ${video.externalUrl ? `<div class="button-row form-actions"><a class="button primary" href="${escapeHTML(video.externalUrl)}" target="_blank" rel="noopener">Watch clip</a></div>` : ""}
    </article>
  `;
}

