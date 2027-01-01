import { cleanTitle, renderPhoto } from "./mediaFrame.js?v=202701011559";
import { escapeHTML, formatDate } from "../js/core/utils.js?v=202701011559";

function detailRows(photo) {
  return [
    photo.uploadDate ? ["Date", formatDate(photo.uploadDate)] : null,
    ["Division", photo.division === "Tournament" ? "Inter-Madrasa Tournament" : photo.division || "All"],
  ].filter(Boolean);
}

export function renderPhotoCard(photo) {
  const rows = detailRows(photo);

  return `
    <article class="card media-card">
      ${photo.imageUrl ? renderPhoto(photo.imageUrl, photo.title || "LSL photo") : `<div class="media-empty">${escapeHTML(photo.category || "Photo")}</div>`}
      <span class="pill">${escapeHTML(photo.category || "Photo")}</span>
      <h3>${escapeHTML(cleanTitle(photo.title) || "Photo")}</h3>
      <p>${escapeHTML(photo.description || "Photo details will be posted soon.")}</p>
      <ul class="detail-list">
        ${rows.map(([label, value]) => `<li><strong>${escapeHTML(label)}</strong><span>${escapeHTML(value)}</span></li>`).join("")}
      </ul>
    </article>
  `;
}

