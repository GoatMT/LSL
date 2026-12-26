(() => {
  let theme = "dark";
  try {
    theme = window.localStorage.getItem("lsl-theme-v2") === "light" ? "light" : "dark";
  } catch {
    theme = "dark";
  }

  document.documentElement.dataset.lslTheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0c1218" : "#f4f6f8");
})();
