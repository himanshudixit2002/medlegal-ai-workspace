/** Applies the saved theme, or the device's, and follows the device until someone chooses. */
export const THEME_SCRIPT = `(() => {
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let saved = null;
    try { saved = localStorage.getItem("theme"); } catch {}
    document.documentElement.dataset.theme = saved || (dark.matches ? "dark" : "light");
  };
  apply();
  dark.addEventListener("change", apply);
})()`;
