export type Theme = "light" | "dark" | "system";
export const themeKey = "theme";
export const themeEvent = "themechange";

export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(themeKey);
    if (v === "light" || v === "dark") return v;
  } catch {}
  return "system";
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.classList.toggle("dark", dark);
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(themeKey, theme);
  } catch {}
  applyTheme(theme);
  dispatchEvent(new Event(themeEvent));
}

/** Runs before first paint so the page never flashes the wrong theme. */
export const themeScript = `(function(){var t;try{t=localStorage.getItem("${themeKey}")}catch(e){}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";document.documentElement.classList.toggle("dark",d)})()`;
