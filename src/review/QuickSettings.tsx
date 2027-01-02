import type { ReactNode } from "react";
import { t, type Language } from "./i18n";
import { DeviceIcon, MoonIcon, SunIcon } from "./icons";
import { usePreferences } from "./preferences";
import type { Theme } from "./theme";

type Option<T> = { value: T; name: string; show: ReactNode };

function Switch<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-surface p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          aria-label={option.name}
          title={option.name}
          className={`flex h-8 w-9 items-center justify-center rounded-md text-xs font-extrabold transition ${
            value === option.value ? "bg-raised text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {option.show}
        </button>
      ))}
    </div>
  );
}

const LANGUAGES: Option<Language>[] = [
  { value: "en", name: "English", show: "EN" },
  { value: "uz", name: "O'zbekcha", show: "UZ" },
];

/** Language and theme in the top bar, where the screen is wide enough; phones have Settings. */
export default function QuickSettings() {
  const { language, setLanguage, theme, setTheme } = usePreferences();
  const themes: Option<Theme>[] = [
    { value: "system", name: t("System"), show: <DeviceIcon className="h-4 w-4" /> },
    { value: "light", name: t("Light"), show: <SunIcon className="h-4 w-4" /> },
    { value: "dark", name: t("Dark"), show: <MoonIcon className="h-4 w-4" /> },
  ];
  return (
    <div className="hidden items-center gap-2 lg:flex">
      <Switch label={t("Language")} options={LANGUAGES} value={language} onChange={setLanguage} />
      <Switch label={t("Theme")} options={themes} value={theme} onChange={setTheme} />
    </div>
  );
}
