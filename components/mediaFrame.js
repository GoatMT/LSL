import { bindModalDialog } from "./dialog.js?v=202701020337";
import { escapeHTML } from "../js/core/utils.js?v=202701020337";

// Photos and videos shown whole, never cropped. Used by the gallery, game pages, news
// and the Inter-Madrasah gallery. Styles: css/pages/media-frame.css.
// Call initMedia() once on any page that uses these.

const ICONS = `
  <svg class="is-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
  <svg class="is-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>`;

// Some titles are still the file's name.
export const cleanTitle = (title) => String(title || "").replace(/\.(mp4|mov|webm|jpe?g|png|webp)$/i, "");

export function renderVideo(src, title = "LSL video", poster = "") {
  const name = escapeHTML(cleanTitle(title));
  return `
    <div class="media-player" data-media-player>
      <div class="media-screen media-frame">
        <video controls playsinline preload="metadata" src="${escapeHTML(src)}#t=0.1" aria-label="${name}"${poster ? ` poster="${escapeHTML(poster)}"` : ""}></video>
        <button class="media-big-play" type="button" data-media-toggle aria-label="Play ${name}">${ICONS}</button>
      </div>
      <div class="media-bar">
        <button class="media-button is-main" type="button" data-media-toggle aria-label="Play ${name}">${ICONS}<span>Play</span></button>
        <button class="media-button" type="button" data-media-full aria-label="Full screen: ${name}">Full screen</button>
      </div>
    </div>`;
}

export function renderPhoto(src, title = "LSL photo") {
  const name = escapeHTML(cleanTitle(title));
  return `
    <button class="media-photo media-frame" type="button" data-media-photo aria-label="Open full photo: ${name}">
      <img src="${escapeHTML(src)}" alt="${name}" loading="lazy" decoding="async">
    </button>`;
}

function showState(player) {
  const video = player.querySelector("video");
  const playing = !video.paused && !video.ended;
  const label = `${playing ? "Pause" : "Play"} ${video.getAttribute("aria-label")}`;
  player.classList.toggle("is-playing", playing);
  player.querySelectorAll("[data-media-toggle]").forEach((button) => button.setAttribute("aria-label", label));
  player.querySelector(".media-bar [data-media-toggle] span").textContent = playing ? "Pause" : "Play";
}

function openFullScreen(video) {
  if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen(); // iPhone
}

let viewer = null;

function openPhoto(button) {
  const image = button.querySelector("img");
  if (!viewer) {
    const dialog = document.createElement("div");
    dialog.className = "media-viewer";
    dialog.hidden = true;
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Full photo");
    dialog.innerHTML = `<img alt=""><button class="media-button" type="button">Close</button>`;
    document.body.appendChild(dialog);
    const controls = bindModalDialog(dialog);
    dialog.addEventListener("dialogclose", () => document.body.classList.remove("media-viewer-open"));
    viewer = { image: dialog.querySelector("img"), open: controls.open };
  }
  viewer.image.src = image.currentSrc || image.src;
  viewer.image.alt = image.alt;
  document.body.classList.add("media-viewer-open");
  viewer.open(button);
}

export function initMedia() {
  if (document.documentElement.dataset.mediaReady) return;
  document.documentElement.dataset.mediaReady = "true";

  document.addEventListener("click", (event) => {
    const photo = event.target.closest("[data-media-photo]");
    if (photo) return openPhoto(photo);
    const video = event.target.closest("[data-media-player]")?.querySelector("video");
    if (!video) return undefined;
    if (event.target.closest("[data-media-full]")) openFullScreen(video);
    if (event.target.closest("[data-media-toggle]")) {
      if (video.paused || video.ended) video.play().catch(() => showState(video.closest("[data-media-player]")));
      else video.pause();
    }
    return undefined;
  });

  // Media events do not bubble, so these listen on the way down.
  ["play", "pause", "ended"].forEach((type) => document.addEventListener(type, (event) => {
    const player = event.target.closest?.("[data-media-player]");
    if (!player) return;
    showState(player);
    if (type === "play") document.querySelectorAll("[data-media-player] video").forEach((video) => { if (video !== event.target) video.pause(); });
  }, true));

  // The frame takes the video's own shape, so nothing is cut off.
  document.addEventListener("loadedmetadata", (event) => {
    const { videoWidth, videoHeight } = event.target;
    const screen = event.target.closest?.(".media-screen");
    if (!screen || !videoWidth || !videoHeight) return;
    screen.style.setProperty("--shape", `${videoWidth} / ${videoHeight}`);
    screen.classList.toggle("is-upright", videoHeight > videoWidth);
  }, true);
}
