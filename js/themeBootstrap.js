(() => {
  let theme = "light";
  try {
    theme = window.localStorage.getItem("lsl-theme") === "dark" ? "dark" : "light";
  } catch {
    theme = "light";
  }

  document.documentElement.dataset.lslTheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#171a18" : "#e7edf3");
})();
