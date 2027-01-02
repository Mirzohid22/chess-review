import type { ReactNode } from "react";
import { t } from "./i18n";
import QuickSettings from "./QuickSettings";

type Props = { title?: string; back: ReactNode; children?: ReactNode };

/**
 * Top bar of the in-game screens: one way back, a title, optional actions. Without
 * a blur on phones, which would have to redraw it on every frame of a scroll.
 */
export default function ScreenHeader({ title = t("Game Review"), back, children }: Props) {
  return (
    <header className="game-width sticky top-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center bg-canvas px-2 py-1.5 lg:bg-canvas/95 lg:backdrop-blur">
      <div className="flex">{back}</div>
      <h1 className="text-xl font-extrabold">{title}</h1>
      <div className="flex items-center justify-end">
        <QuickSettings />
        {children}
      </div>
    </header>
  );
}
