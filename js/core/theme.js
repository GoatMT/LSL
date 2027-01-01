const THEME_KEY = "lsl-theme-v2";

// The phone's browser bar matches the page; the Inter-Madrasah pages are blue and gray.
function barColor(theme) {
  if (document.body?.classList.contains("imt-blue-page")) return theme === "dark" ? "#12161d" : "#e8ecf1";
  return theme === "dark" ? "#171a18" : "#e8ebe8";
}

function selectedTheme() {
  return globalThis.document?.documentElement?.dataset?.lslTheme === "light" ? "light" : "dark";
}

function syncButtons(theme = selectedTheme()) {
  const dark = theme === "dark";
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    const label = button.querySelector("[data-theme-label]");
    const next = dark ? "Light" : "Dark";
    if (label) label.textContent = `${next} mode`;
    button.setAttribute("aria-label", `Switch to ${next.toLowerCase()} mode`);
    button.setAttribute("title", `Switch to ${next.toLowerCase()} mode`);
    button.setAttribute("aria-pressed", String(dark));
  });
}

export function renderThemeToggle() {
  const dark = selectedTheme() === "dark";
  return `<button class="theme-toggle" type="button" data-theme-toggle aria-pressed="${dark}" aria-label="Switch to ${dark ? "light" : "dark"} mode" title="Switch to ${dark ? "light" : "dark"} mode"><span data-theme-label>${dark ? "Light" : "Dark"} mode</span></button>`;
}

export function applyTheme(theme) {
  const nextTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.lslTheme = nextTheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", barColor(nextTheme));
  try {
    localStorage.setItem(THEME_KEY, nextTheme);
  } catch {
    // The selected theme still applies for this page when storage is unavailable.
  }
  syncButtons(nextTheme);
}

export function hydrateThemeToggle() {
  if (document.documentElement.dataset.themeToggleReady === "true") {
    syncButtons();
    return;
  }
  document.documentElement.dataset.themeToggleReady = "true";
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme-toggle]");
    if (!button) return;
    const next = selectedTheme() === "dark" ? "light" : "dark";
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!document.startViewTransition || still) {
      applyTheme(next);
      return;
    }
    // The new theme opens outward from the button that was pressed.
    const root = document.documentElement;
    const box = button.getBoundingClientRect();
    root.style.setProperty("--tx", `${Math.round(box.left + box.width / 2)}px`);
    root.style.setProperty("--ty", `${Math.round(box.top + box.height / 2)}px`);
    root.classList.add("lsl-theme-switch");
    const transition = document.startViewTransition(() => applyTheme(next));
    transition.finished.catch(() => {}).finally(() => root.classList.remove("lsl-theme-switch"));
  });
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute("content", barColor(selectedTheme()));
  syncButtons();
}
