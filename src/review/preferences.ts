import { createContext, useContext } from "react";
import type { Language } from "./i18n";
import type { Theme } from "./theme";

type Preferences = {
  language: Language;
  setLanguage: (language: Language) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

/** What the visitor chose; kept by ChessReview. */
export const PreferencesContext = createContext<Preferences>({
  language: "en", setLanguage: () => {}, theme: "system", setTheme: () => {},
});

export const usePreferences = () => useContext(PreferencesContext);
