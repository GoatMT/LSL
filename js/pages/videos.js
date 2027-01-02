import { initMedia } from "../../components/mediaFrame.js?v=202701020314";
import { renderPhotoCard } from "../../components/photoCard.js?v=202701020314";
import { renderVideoCard } from "../../components/videoCard.js?v=202701020314";
import { SITE } from "../core/config.js?v=202701020314";
import { loadSeasonData } from "../core/dataLoader.js?v=202701020314";
import { setupLayout } from "../core/layout.js?v=202701020314";
import { controlSelect, setDocumentTitle, statusMessage } from "../core/utils.js?v=202701020314";

setupLayout("videos.html");
setDocumentTitle("Photos and Videos");

const root = document.getElementById("page-root");
let state = {
  photoSeason: "2026",
  photoDivision: "all",
  videoDivision: "all",
};

const MEDIA_DIVISIONS = [
  { value: "all", label: "All media" },
  { value: "Seniors", label: "Seniors" },
  { value: "Juniors", label: "Juniors" },
  { value: "Tournament", label: "Inter-Madrasa Tournament" },
];

function byDivision(items = [], division = "all") {
  return items.filter((item) => division === "all" || item.division === division);
}

function divisionLabel(division) {
  if (division === "Tournament") return "Inter-Madrasa Tournament";
  if (division === "All") return "General";
  return division || "General";
}

function groupedPhotos(photos = []) {
  return photos.reduce((groups, photo) => {
    const key = photo.division || "All";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(photo);
    return groups;
  }, new Map());
}

function renderPhotoGroups(photos = []) {
  if (!photos.length) return statusMessage("empty", "No photos are published for this selection yet.");
  return [...groupedPhotos(photos).entries()]
    .map(
      ([division, items]) => `
        <details class="clean-details media-details">
          <summary>${divisionLabel(division)} photos (${items.length})</summary>
          <div class="grid two media-grid photo-grid">
            ${items.map(renderPhotoCard).join("")}
          </div>
        </details>
      `
    )
    .join("");
}

let latestRender = 0;

function renderVideoGroups(videos) {
  if (!videos.length) return statusMessage("empty", "No video clips are published for this selection yet.");
  const groups = new Map();
  for (const clip of videos) {
    const reference = clip.matchReference || clip.title || "";
    const week = /week\s*(\d+)/i.exec(reference);
    const label = week ? "Week " + week[1] : /final|playoff/i.test(reference) ? "Playoffs" : "Other highlights";
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(clip);
  }
  return [...groups].map(([label, clips]) => `<details class="clean-details media-details">
    <summary>${label} (${clips.length})</summary><div class="grid two media-video-grid">${clips.map(renderVideoCard).join("")}</div>
  </details>`).join("");
}

async function render() {
  const thisRender = (latestRender += 1);
  const photoData = await loadSeasonData(state.photoSeason);
  // A newer choice was made while this one was loading.
  if (thisRender !== latestRender) return;
  const photos = byDivision(photoData.photos || [], state.photoDivision);
  const videos = byDivision(photoData.videos || [], state.videoDivision);

  root.innerHTML = `
    <section class="section-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Photos and Videos</span>
          <h1>LSL Media Gallery</h1>
          <p>Photos and video cards are organized by year so the gallery stays clean and easy to update.</p>
        </div>
        ${controlSelect("photoSeason", "Season", SITE.seasons, state.photoSeason)}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Photos</span>
          <h2>Photo Gallery</h2>
          <p>Choose a season and division to view posted league photos and event pictures.</p>
        </div>
      </div>
      <div class="controls">
        ${controlSelect("photoDivision", "Photo division", MEDIA_DIVISIONS, state.photoDivision)}
      </div>
      <div class="media-groups">
        ${renderPhotoGroups(photos)}
      </div>
    </section>

    <section class="section-panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Videos</span>
          <h2>Video Clips</h2>
          <p>Choose a season and division to watch posted league clips and tournament videos.</p>
        </div>
      </div>
      <div class="controls">
        ${controlSelect("videoDivision", "Video division", MEDIA_DIVISIONS, state.videoDivision)}
      </div>
      ${renderVideoGroups(videos)}
    </section>
  `;
}

root.addEventListener("change", (event) => {
  if (!["photoSeason", "photoDivision", "videoDivision"].includes(event.target.id)) return;
  state[event.target.id] = event.target.value;
  render();
});

async function init() {
  initMedia();
  root.innerHTML = statusMessage("loading", "Loading photos and videos...");
  render();
}

init();


