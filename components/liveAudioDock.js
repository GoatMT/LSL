const MINI_PLAYER_URL = "https://emasjidlive.co.uk/miniplayer/flemindonmusalla?theme=light";

function ensureStylesheet() {
  const href = "./css/live-audio.css?v=20261129-imasjid1";
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.append(link);
}

function makePlayerFrame() {
  const frame = document.createElement("iframe");
  frame.title = "Flemingdon Musalla live audio player";
  frame.src = MINI_PLAYER_URL;
  frame.loading = "eager";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.allow = "encrypted-media";
  return frame;
}

export function initGlobalAudioDock() {
  ensureStylesheet();
  if (document.body.classList.contains("live-audio-page")) return;
  if (document.querySelector("[data-global-live-audio]")) return;

  const dock = document.createElement("aside");
  dock.className = "lsl-audio-dock";
  dock.dataset.globalLiveAudio = "";
  dock.setAttribute("aria-label", "Flemingdon Musalla live audio");
  dock.innerHTML = `
    <div class="lsl-audio-dock-bar">
      <div class="lsl-audio-dock-title">
        <span class="lsl-audio-live-mark" aria-hidden="true"></span>
        <span><small>LOK LIVE AUDIO</small><strong>Flemingdon Musalla</strong></span>
      </div>
      <div class="lsl-audio-dock-actions">
        <a class="lsl-audio-full-link" href="./live-audio.html" target="_blank" rel="noopener noreferrer">Full player</a>
        <button class="lsl-audio-toggle" type="button" aria-label="Hide live audio player" aria-expanded="false" aria-controls="lsl-audio-dock-panel" data-audio-toggle>Hide</button>
      </div>
    </div>
    <div class="lsl-audio-dock-panel" id="lsl-audio-dock-panel" data-audio-panel hidden>
      <div class="lsl-audio-frame-slot" data-audio-frame-slot></div>
    </div>
  `;
  document.body.append(dock);
  document.body.classList.add("has-lsl-audio-dock");

  const toggle = dock.querySelector("[data-audio-toggle]");
  const panel = dock.querySelector("[data-audio-panel]");
  const frameSlot = dock.querySelector("[data-audio-frame-slot]");

  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Hide live audio player" : "Show live audio player");
    toggle.textContent = open ? "Hide" : "Listen";
    if (open && !frameSlot.firstElementChild) frameSlot.append(makePlayerFrame());
    if (!open) frameSlot.replaceChildren();
  };

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  dock.querySelector(".lsl-audio-full-link").addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });
  setOpen(true);
}
