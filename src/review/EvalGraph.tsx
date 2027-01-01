import { formatScore, winPercent, type Review } from "./analysis";
import { CLASS_STYLE } from "./MoveBadge";

const MARKED = ["brilliant", "great", "mistake", "miss", "blunder"];

type Props = { review: Review; ply: number; onSelect: (ply: number) => void; describe: (ply: number) => string };

/** White's winning chances over the game; light area is White's share. */
export default function EvalGraph({ review, ply, onSelect, describe }: Props) {
  const wins = review.scores.map(winPercent);
  const last = wins.length - 1;
  const area = `M0,100 ${wins.map((w, i) => `L${i},${100 - w}`).join(" ")} L${last},100 Z`;
  const left = (i: number) => `${(i / last) * 100}%`;

  return (
    <div className="relative h-20 rounded-lg bg-slate-700 focus-within:ring-2 focus-within:ring-indigo-400">
      <svg
        viewBox={`0 0 ${last} 100`}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full rounded-lg"
        aria-hidden
      >
        <path d={area} fill="#f1f5f9" />
        <line x1="0" x2={last} y1="50" y2="50" stroke="#94a3b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-y-0 w-0.5 -ml-px bg-indigo-500" style={{ left: left(ply) }} />
      {review.moves.map(
        (move, i) =>
          MARKED.includes(move.classification) && (
            <span
              key={i}
              className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full ring-1 ring-white"
              style={{
                left: left(i + 1),
                top: `${100 - wins[i + 1]}%`,
                backgroundColor: CLASS_STYLE[move.classification].color,
              }}
            />
          )
      )}
      {/* An invisible slider gives click, drag and keyboard control for free. */}
      <input
        type="range"
        min={0}
        max={last}
        value={ply}
        onChange={(e) => onSelect(Number(e.target.value))}
        aria-label="Position in the game"
        aria-valuetext={`${describe(ply)}, evaluation ${formatScore(review.scores[ply])}`}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
}
