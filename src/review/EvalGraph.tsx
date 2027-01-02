import { formatScore, winPercent, type Review } from "./analysis";
import { t } from "./i18n";
import { CLASS_STYLE } from "./MoveBadge";

const MARKED = ["brilliant", "great", "mistake", "miss", "blunder"];

type Props = {
  review: Review;
  /** Current position; leave out for a still picture of the whole game. */
  ply?: number;
  onSelect: (ply: number) => void;
  describe: (ply: number) => string;
  className?: string;
};

/** White's winning chances over the game; the light area is White's share. */
export default function EvalGraph({ review, ply, onSelect, describe, className = "h-20" }: Props) {
  const wins = review.scores.map(winPercent);
  const last = wins.length - 1;
  const area = `M0,100 ${wins.map((w, i) => `L${i},${100 - w}`).join(" ")} L${last},100 Z`;
  const left = (i: number) => `${(i / last) * 100}%`;
  const value = ply ?? 0;
  // A slider jumps as soon as it is touched, also by a swipe meant to scroll the
  // page. On the still picture only a real tap counts.
  const still = ply === undefined;

  return (
    <div
      onClick={
        still
          ? (e) => {
              const box = e.currentTarget.getBoundingClientRect();
              onSelect(Math.round(((e.clientX - box.left) / box.width) * last));
            }
          : undefined
      }
      className={`relative cursor-pointer rounded-xl bg-[#454e58] shadow-[0_0_0_1px_var(--edge)] focus-within:ring-2 focus-within:ring-accent-soft ${className}`}
    >
      <svg
        viewBox={`0 0 ${last} 100`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full rounded-xl"
        aria-hidden
      >
        <path d={area} fill="#fff" />
        <line x1="0" x2={last} y1="50" y2="50" stroke="#8a97a6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {ply !== undefined && (
        <div className="absolute inset-y-0 -ml-px w-0.5 bg-accent" style={{ left: left(ply) }} />
      )}
      {review.moves.map(
        (move, i) =>
          MARKED.includes(move.classification) && (
            <span
              key={i}
              className="absolute -ml-[5px] -mt-[5px] h-2.5 w-2.5 rounded-full"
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
        value={value}
        onChange={(e) => onSelect(Number(e.target.value))}
        aria-label={t("Go to a position in the game")}
        aria-valuetext={t("{move}, evaluation {score}", { move: describe(value), score: formatScore(review.scores[value]) })}
        className={`absolute inset-0 h-full w-full cursor-pointer opacity-0 ${still ? "pointer-events-none" : ""}`}
      />
    </div>
  );
}
