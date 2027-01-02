import { uz } from "./uz";

export type Language = "en" | "uz";
/** Any text of the app, in English. One without a translation doesn't compile. */
export type Text = keyof typeof uz;

// theme.ts reads this key too, before the app starts.
const LANGUAGE_KEY = "chess-review:language";

/** Set by ChessReview, which renders everything again when it changes. */
let current: Language = "en";

export function readLanguage(): Language {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "uz" ? "uz" : "en";
  } catch {
    return "en";
  }
}

export function saveLanguage(language: Language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
}

export function applyLanguage(language: Language) {
  current = language;
  document.documentElement.lang = language;
}

/** The text in the chosen language, with each "{name}" filled in from `values`. */
export function t(text: Text, values: Record<string, string | number> = {}): string {
  const words: string = current === "uz" ? uz[text] : text;
  return words.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
}

/** For the kinds of game the sites name themselves; others stay as they are. */
export const timeClassName = (timeClass: string) => (timeClass in uz ? t(timeClass as Text) : timeClass);

// Written out because not every browser knows Uzbek.
const UZ_MONTHS = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

/** "Nov 26" */
export function shortDate(date: Date): string {
  if (current === "en") return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const month = UZ_MONTHS[date.getMonth()];
  return `${date.getDate()}-${month.length > 4 ? month.slice(0, 3) : month}`;
}

/** "November 2026" */
export function monthAndYear(date: Date): string {
  if (current === "en") return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return `${date.getFullYear()}-yil ${UZ_MONTHS[date.getMonth()]}`;
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([current, "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
