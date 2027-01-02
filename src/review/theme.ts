export type Theme = "system" | "light" | "dark";

const THEME_KEY = "chess-review:theme";
/** The page's background in each theme, for the browser's own bars. Same as in globals.css. */
export const CANVAS = { light: "#eef1f4", dark: "#1b1f23" };
export const PREFERS_LIGHT = "(prefers-color-scheme: light)";

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function saveTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
}

/** Lets buttons and cards fade again; see "data-still" in globals.css. */
export const allowFades = () => setTimeout(() => delete document.documentElement.dataset.still, 50);

export function showTheme(theme: Theme) {
  // Everything changes at once, rather than some things fading behind the rest.
  document.documentElement.dataset.still = "";
  allowFades();
  const shown = theme !== "system" ? theme : matchMedia(PREFERS_LIGHT).matches ? "light" : "dark";
  document.documentElement.dataset.theme = shown;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", CANVAS[shown]);
}

/**
 * Runs in the page before anything is drawn, so that it never starts in the wrong
 * theme. The page is built in English; for another language it stays hidden until
 * the app has translated it ("data-waiting", see globals.css).
 */
export const FIRST_PAINT = `(function () {
  var root = document.documentElement, theme, lang;
  try {
    theme = localStorage.getItem("${THEME_KEY}");
    lang = localStorage.getItem("chess-review:language");
  } catch (e) {}
  if (theme !== "light" && theme !== "dark") theme = matchMedia("${PREFERS_LIGHT}").matches ? "light" : "dark";
  root.dataset.theme = theme;
  root.dataset.still = "";
  var bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = theme === "light" ? "${CANVAS.light}" : "${CANVAS.dark}";
  if (lang === "uz") { root.lang = "uz"; root.dataset.waiting = ""; }
})()`;
