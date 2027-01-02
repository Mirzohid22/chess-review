import { useEffect, useRef } from "react";
import type { Move } from "chess.js";
import type { ReviewedMove } from "./analysis";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";

type Props = {
  line: Move[];
  /** Null while the engine is still deciding. */
  grades: (ReviewedMove | null)[];
  /** How many of the moves are on the board. */
  step: number;
  onStep: (step: number) => void;
};

/** The player's own moves: a strip on phones, a wrapping box on desktop. */
export default function LineMoves({ line, grades, step, onStep }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const item = box.current?.querySelector<HTMLElement>("[aria-current]");
    if (box.current && item) {
      box.current.scrollTo({
        left: item.offsetLeft - box.current.clientWidth / 2 + item.clientWidth / 2,
        top: item.offsetTop - box.current.clientHeight / 2 + item.clientHeight / 2,
      });
    }
  }, [step, line]);

  return (
    <div
      ref={box}
      role="group"
      aria-label="Your line"
      className="no-scrollbar relative flex min-w-0 flex-1 items-center overflow-x-auto lg:max-h-28 lg:flex-none lg:flex-wrap lg:overflow-y-auto lg:rounded-xl lg:bg-surface lg:p-2"
    >
      <span className="shrink-0 px-2 text-xs font-bold text-accent-soft">Your line</span>
      {line.map((move, i) => {
        const grade = grades[i];
        const current = step === i + 1;
        return (
          <span key={i} className="flex shrink-0 items-center">
            {(move.color === "w" || i === 0) && (
              <span className="pl-1 text-sm font-bold tabular-nums text-muted">
                {move.before.split(" ")[5]}
                {move.color === "w" ? "." : "…"}
              </span>
            )}
            <button
              onClick={() => onStep(i + 1)}
              aria-current={current ? "step" : undefined}
              aria-label={`${move.san}${grade ? `, ${CLASS_STYLE[grade.classification].label}` : ""}`}
              className={`flex min-h-[2.75rem] items-center gap-1.5 rounded-lg px-2 font-bold lg:min-h-[2rem] ${
                current ? "bg-raised text-white" : "text-muted hover:bg-raised/60"
              }`}
            >
              {grade ? (
                <MoveBadge kind={grade.classification} className="h-4 w-4" />
              ) : (
                <span className="h-4 w-4 animate-pulse rounded-full bg-line" />
              )}
              {move.san}
            </button>
          </span>
        );
      })}
    </div>
  );
}
