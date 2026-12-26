const THEME_KEY = "lsl-theme-v2";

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
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", nextTheme === "dark" ? "#0c1218" : "#f4f6f8");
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
    if (!event.target.closest("[data-theme-toggle]")) return;
    applyTheme(selectedTheme() === "dark" ? "light" : "dark");
  });
  syncButtons();
}
