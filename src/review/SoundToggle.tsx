import { t } from "./i18n";
import { SoundOffIcon, SoundOnIcon } from "./icons";
import { play, saveMuted } from "./sound";

export default function SoundToggle({ muted, onChange }: { muted: boolean; onChange: (muted: boolean) => void }) {
  return (
    <button
      onClick={() => {
        saveMuted(!muted);
        onChange(!muted);
        if (muted) play("move");
      }}
      aria-label={t("Sound")}
      aria-pressed={!muted}
      className="icon-btn"
    >
      {muted ? <SoundOffIcon /> : <SoundOnIcon />}
    </button>
  );
}
