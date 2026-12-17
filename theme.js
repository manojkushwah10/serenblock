// Theme (dark | light | auto). <head> me chalta hai taaki galat rang ek pal bhi na dikhe.
(() => {
  const light = matchMedia("(prefers-color-scheme: light)");
  const apply = () => {
    const t = localStorage.getItem("theme") || "dark";
    document.documentElement.dataset.theme = t === "light" || (t === "auto" && light.matches) ? "light" : "dark";
  };
  apply();
  light.addEventListener("change", apply);
  addEventListener("storage", apply);
  globalThis.__skSetTheme = (t) => { localStorage.setItem("theme", t); apply(); };
})();
