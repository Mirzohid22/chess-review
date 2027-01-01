import { winPercent } from "./analysis";
import type { Score } from "./engine";

/** Short form for the bar: "4.3", "M3" or the result. The side it sits on says who is ahead. */
function barText(score: Score): string {
  if (score.kind === "over") return score.winner === null ? "½" : score.winner === "w" ? "1-0" : "0-1";
  if (score.kind === "mate") return `M${Math.abs(score.value)}`;
  return (Math.abs(score.value) / 100).toFixed(1);
}

export default function EvalBar({ score, flipped }: { score: Score | null; flipped: boolean }) {
  const white = score ? winPercent(score) : 50;
  const whiteAhead = white >= 50;
  const text = score && barText(score);
  const leader = whiteAhead ? "White" : "Black";

  return (
    <div
      role="img"
      aria-label={text ? `Evaluation ${text}${white === 50 ? "" : `, ${leader} is ahead`}` : "Not evaluated yet"}
      className={`relative w-7 shrink-0 rounded overflow-hidden flex bg-slate-700 ${flipped ? "flex-col" : "flex-col-reverse"}`}
    >
      <div
        className="bg-white border border-slate-200 transition-[height] duration-300"
        style={{ height: `${white}%` }}
      />
      {text && (
        <span
          className={`absolute inset-x-0 text-center text-[11px] font-bold tabular-nums leading-none ${
            whiteAhead === flipped ? "top-1.5" : "bottom-1.5"
          } ${whiteAhead ? "text-slate-800" : "text-white"}`}
        >
          {text}
        </span>
      )}
    </div>
  );
}
