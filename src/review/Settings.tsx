import { useState } from "react";
import { t, type Language } from "./i18n";
import Segments from "./Segments";
import { readTheme, saveTheme, showTheme, type Theme } from "./theme";

// Each in its own language, for those who can't read the current one.
const LANGUAGES: { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "uz", label: "O'zbekcha" },
];

type Props = { language: Language; onLanguage: (language: Language) => void };

export default function Settings({ language, onLanguage }: Props) {
  const [theme, setTheme] = useState(readTheme);
  return (
    <section id="settings" aria-label={t("Settings")} className="mt-4 space-y-4 rounded-2xl border border-line p-4">
      <div>
        <h2 className="pb-2 text-sm font-bold text-muted">{t("Language")}</h2>
        <Segments label={t("Language")} options={LANGUAGES} value={language} onChange={onLanguage} />
      </div>
      <div>
        <h2 className="pb-2 text-sm font-bold text-muted">{t("Theme")}</h2>
        <Segments<Theme>
          label={t("Theme")}
          options={[
            { value: "system", label: t("System") },
            { value: "light", label: t("Light") },
            { value: "dark", label: t("Dark") },
          ]}
          value={theme}
          onChange={(next) => {
            saveTheme(next);
            showTheme(next);
            setTheme(next);
          }}
        />
      </div>
    </section>
  );
}
