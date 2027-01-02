const SEEN_KEY = "lsl-quick-tour-seen";

const steps = [
  {
    title: "Welcome to LSL",
    photo: "./media/2026/2026-asset-067.jpg",
    copy: 'Open <a href="./matches.html">Matches</a> for fixtures, scores and game details. See who leads the league in <a href="./standings.html">Standings</a>.',
  },
  {
    title: "Find your favorites",
    photo: "./media/2025/2025-asset-056.jpg",
    copy: 'Search for a player or team. Tap the star on their profile to save them on this device under More &rsaquo; <a href="./my-lsl.html">My LSL</a>.',
  },
  {
    title: "Stay in the loop",
    photo: "./media/hof/hof-asset-107.jpg",
    copy: 'Visit <a href="./lsl-pulse.html">LSL Pulse</a> for official league news, community posts and a new fun fact each day.',
  },
];

function showTour() {
  const dialog = document.createElement("dialog");
  dialog.className = "lsl-tour";
  dialog.setAttribute("aria-labelledby", "tour-heading");
  dialog.setAttribute("aria-describedby", "tour-copy");
  dialog.innerHTML = `
    <div class="tour-body">
      <div class="tour-cover">
        <img class="tour-photo" alt="">
        <img class="tour-crest" src="./Logos/lsl-mark.webp" alt="Lantern Soccer League">
        <button type="button" id="tour-skip">Skip tour</button>
      </div>
      <div class="tour-content">
        <div class="tour-progress">
          <span></span>
          <div aria-hidden="true"></div>
        </div>
        <div class="tour-step" aria-live="polite" aria-atomic="true">
          <h2 id="tour-heading"></h2>
          <p id="tour-copy"></p>
        </div>
        <div class="tour-actions">
          <button type="button" class="tour-back">Back</button>
          <button type="button" class="tour-next button primary" autofocus>Next</button>
        </div>
      </div>
    </div>`;

  let index = 0;
  const photo = dialog.querySelector(".tour-photo");
  const back = dialog.querySelector(".tour-back");
  const next = dialog.querySelector(".tour-next");
  const text = dialog.querySelector(".tour-step");
  photo.addEventListener("error", () => { photo.hidden = true; });

  function renderStep(number) {
    const step = steps[number];
    const reverse = number < index;
    index = number;
    photo.hidden = false;
    photo.src = step.photo;
    dialog.dataset.step = String(index);
    dialog.querySelector(".tour-progress span").textContent = `Quick tour  ${index + 1} / ${steps.length}`;
    dialog.style.setProperty("--progress", `${(index + 1) / steps.length * 100}%`);
    text.querySelector("h2").textContent = step.title;
    text.querySelector("p").innerHTML = step.copy;
    next.textContent = index === steps.length - 1 ? "Done" : "Next";
    if (!index && document.activeElement === back) next.focus();
    back.hidden = !index;
    if (dialog.open && text.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      text.animate([{ opacity: 0, transform: `translateX(${reverse ? -12 : 12}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
      photo.animate([{ opacity: 0.5, transform: "scale(1.05)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: "ease-out" });
    }
  }

  renderStep(0);
  back.addEventListener("click", () => renderStep(index - 1));
  next.addEventListener("click", () => index === steps.length - 1 ? dialog.close() : renderStep(index + 1));
  dialog.querySelector("#tour-skip").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest("a")) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

export function initQuickTour(page) {
  if (["admin.html", "404.html"].includes(page) || !globalThis.HTMLDialogElement?.prototype.showModal) return;
  const shortcuts = document.querySelector(".footer-shortcuts");
  if (!shortcuts || shortcuts.querySelector(".tour-replay")) return;

  const replay = document.createElement("button");
  replay.type = "button";
  replay.className = "tour-replay";
  replay.textContent = "Quick tour";
  replay.addEventListener("click", showTour);
  shortcuts.append(replay);

  // Remember the first display, including skips and visits that follow a tour link.
  // Use the tab's storage if persistent storage is blocked. Never nag on every page.
  for (const key of ["localStorage", "sessionStorage"]) {
    try {
      const storage = window[key];
      if (storage.getItem(SEEN_KEY)) return;
      storage.setItem(SEEN_KEY, "1");
    } catch {
      continue;
    }
    showTour();
    break;
  }
}
