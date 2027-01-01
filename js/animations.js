// Shared motion layer: scroll reveals, pointer glow, press ripple, stat count-up,
// and the back-to-top control. Everything here is decorative; with reduced motion
// on (or without IntersectionObserver) pages render complete and still.

const REVEAL_SELECTOR = [
  ".card",
  ".match-card",
  ".team-card",
  ".person-card",
  ".award-card",
  ".record-card",
  ".rule-card",
  ".history-card",
  ".home-expected-card",
  ".home-season-date-card",
  ".home-leader-row",
  ".news-story-card",
  ".data-table tbody tr",
  ".imt-division-card",
  ".imt-media-card",
  ".imt-news-card",
  ".imt-institution-chip",
  ".imt-schedule-row",
  ".imt-standings-row",
  ".imt-bracket-match",
].join(", ");

const PANEL_SELECTOR = "#page-root > *, #page-root > .imt-page-shell > *";
const COUNT_SELECTOR = ".stat-box strong, .summary-tile strong, .players-summary-row strong";
const GLOW_SELECTOR = [
  ".button",
  ".text-link",
  ".tab-button",
  '[role="tab"]',
  ".card",
  ".match-card",
  ".team-card",
  ".person-card",
  ".award-card",
  ".record-card",
  ".history-card",
  ".champion-banner",
  ".home-expected-card",
  ".home-season-date-card",
  ".home-lantern-rush",
  ".stat-box",
  ".summary-tile",
].join(", ");

const STAGGER_MS = 45;
const MAX_STAGGER = 8;
const MAX_REVEALS_PER_BATCH = 80;
const COUNT_MS = 700;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

function countUp(element) {
  const original = element.textContent;
  const match = original.trim().match(/^\d{1,4}$/);
  // Only plain whole numbers count up. Scores, averages, "N/A" and years stay put.
  if (!match || element.childElementCount) return;
  const target = Number(match[0]);
  if (target < 3 || (target >= 1990 && target <= 2100)) return;

  let start;
  let written = original;
  const step = (now) => {
    // Stop if the page replaced the value while it was counting.
    if (!element.isConnected || element.textContent !== written) return;
    start ??= now;
    const progress = Math.min(1, (now - start) / COUNT_MS);
    written = progress === 1 ? original : String(Math.round(target * (1 - (1 - progress) ** 3)));
    element.textContent = written;
    if (progress < 1) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

function initReveals(pageRoot) {
  if (!pageRoot || pageRoot.dataset.motionObserver) return;
  if (!("IntersectionObserver" in window) || document.body.classList.contains("hall-of-fame-page")) return;
  pageRoot.dataset.motionObserver = "active";

  const seen = new WeakSet();
  const counted = new WeakSet();
  const startedAt = performance.now();

  const finish = (element) => {
    element.classList.remove("lsl-reveal", "lsl-reveal-panel", "is-in");
    element.style.removeProperty("--lsl-delay");
  };

  const viewer = new IntersectionObserver((entries) => {
    let order = 0;
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const element = entry.target;
      viewer.unobserve(element);
      const isPanel = element.classList.contains("lsl-reveal-panel");
      element.style.setProperty("--lsl-delay", `${isPanel ? 0 : Math.min(order, MAX_STAGGER) * STAGGER_MS}ms`);
      if (!isPanel) order += 1;
      element.classList.add("is-in");
      const done = (event) => {
        if (event.target !== element) return;
        element.removeEventListener("animationend", done);
        element.removeEventListener("animationcancel", done);
        finish(element);
      };
      element.addEventListener("animationend", done);
      element.addEventListener("animationcancel", done);
    });
  });

  const counter = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      counter.unobserve(entry.target);
      countUp(entry.target);
    });
  });

  const decorate = () => {
    // Filters and searches redraw lists; those updates should feel instant, so
    // only content from the first few seconds of a visit gets the entrance.
    const entrance = performance.now() - startedAt < 6000;
    if (!entrance || reducedMotion()) return;

    document.querySelectorAll(PANEL_SELECTOR).forEach((panel) => {
      if (seen.has(panel) || panel.matches(".loading-state, .imt-page-shell")) return;
      seen.add(panel);
      panel.classList.add("lsl-reveal", "lsl-reveal-panel");
      viewer.observe(panel);
    });

    let added = 0;
    pageRoot.querySelectorAll(REVEAL_SELECTOR).forEach((item) => {
      if (seen.has(item)) return;
      seen.add(item);
      added += 1;
      if (added > MAX_REVEALS_PER_BATCH || item.classList.contains("lsl-reveal")) return;
      if (item.parentElement?.closest(".lsl-reveal:not(.lsl-reveal-panel)")) return;
      item.classList.add("lsl-reveal");
      viewer.observe(item);
    });

    pageRoot.querySelectorAll(COUNT_SELECTOR).forEach((value) => {
      if (counted.has(value)) return;
      counted.add(value);
      counter.observe(value);
    });
  };

  decorate();
  // Runs before the next paint, so new content never flashes and then hides.
  new MutationObserver(decorate).observe(pageRoot, { childList: true, subtree: true });
}

function initPointerLight() {
  if (window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches) {
    let frame = 0;
    let latest = null;
    document.addEventListener("pointermove", (event) => {
      latest = event;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        // Light both the card and the button inside it.
        let element = latest.target.closest?.(GLOW_SELECTOR);
        while (element) {
          const box = element.getBoundingClientRect();
          element.style.setProperty("--lx", `${Math.round(latest.clientX - box.left)}px`);
          element.style.setProperty("--ly", `${Math.round(latest.clientY - box.top)}px`);
          element = element.parentElement?.closest(GLOW_SELECTOR);
        }
      });
    }, { passive: true });
  }

  document.addEventListener("pointerdown", (event) => {
    const button = event.target.closest?.(".button, .text-link, .tab-button, [role='tab']");
    if (!button || reducedMotion()) return;
    const box = button.getBoundingClientRect();
    button.style.setProperty("--lx", `${Math.round(event.clientX - box.left)}px`);
    button.style.setProperty("--ly", `${Math.round(event.clientY - box.top)}px`);
    button.classList.remove("lsl-pressed");
    void button.offsetWidth;
    button.classList.add("lsl-pressed");
    window.setTimeout(() => button.classList.remove("lsl-pressed"), 520);
  }, { passive: true });
}

function initBackToTop() {
  if (document.querySelector(".lsl-to-top")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lsl-to-top";
  button.setAttribute("aria-label", "Back to top");
  button.tabIndex = -1;
  button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  button.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    document.querySelector(".brand-link, .imt-lsl-home")?.focus({ preventScroll: true });
  });
  document.body.append(button);

  let ticking = false;
  const update = () => {
    ticking = false;
    const show = window.scrollY > window.innerHeight * 1.2;
    button.classList.toggle("is-visible", show);
    button.tabIndex = show ? 0 : -1;
    document.documentElement.classList.toggle("lsl-scrolled", window.scrollY > 12);
  };
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }, { passive: true });
  update();
}

export function initPageAnimations() {
  if (typeof document.querySelector !== "function" || document.documentElement.dataset.lslMotion) return;
  document.documentElement.dataset.lslMotion = "ready";
  initReveals(document.getElementById("page-root"));
  initPointerLight();
  initBackToTop();
}
