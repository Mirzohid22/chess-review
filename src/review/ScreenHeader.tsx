import type { ReactNode } from "react";

/** Top bar of the in-game screens: one way back, a title, optional actions. */
export default function ScreenHeader({ back, children }: { back: ReactNode; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center bg-canvas/95 px-2 py-1.5 backdrop-blur">
      <div className="flex">{back}</div>
      <h1 className="text-xl font-extrabold">Game Review</h1>
      <div className="flex justify-end">{children}</div>
    </header>
  );
}
