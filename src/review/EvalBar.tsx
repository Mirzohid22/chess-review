import { winPercent } from "./analysis";
import type { Score } from "./engine";
import { t } from "./i18n";

/** Short form for the bar: "4.3", "M3" or the result. The side it sits on says who is ahead. */
function barText(score: Score): string {
  if (score.kind === "over") return score.winner === null ? "½" : score.winner === "w" ? "1-0" : "0-1";
  if (score.kind === "mate") return `M${Math.abs(score.value)}`;
  return (Math.abs(score.value) / 100).toFixed(1);
}

type Props = { score: Score | null; flipped: boolean; horizontal?: boolean; className?: string };

/** White's share starts at the bottom (or left), unless the board is flipped. */
export default function EvalBar({ score, flipped, horizontal = false, className = "" }: Props) {
  const white = score ? winPercent(score) : 50;
  const whiteAhead = white >= 50;
  const text = score && barText(score);
  const atStart = whiteAhead !== flipped;

  const direction = horizontal
    ? flipped ? "flex-row-reverse" : "flex-row"
    : flipped ? "flex-col" : "flex-col-reverse";
  const place = horizontal
    ? `inset-y-0 flex items-center ${atStart ? "left-2" : "right-2"}`
    : `inset-x-0 text-center ${atStart ? "bottom-1.5" : "top-1.5"}`;

  return (
    <div
      role="img"
      aria-label={
        !text
          ? t("Not evaluated yet")
          : white === 50
            ? t("Evaluation {score}", { score: text })
            : t("Evaluation {score}, {side} is ahead", { score: text, side: whiteAhead ? t("White") : t("Black") })
      }
      className={`relative flex shrink-0 overflow-hidden rounded-md bg-[#454e58] shadow-[0_0_0_1px_var(--edge)] ${direction} ${
        horizontal ? "h-6 w-full" : "w-7"
      } ${className}`}
    >
      <div
        className={`bg-white duration-300 ${horizontal ? "transition-[width]" : "transition-[height]"}`}
        style={{ [horizontal ? "width" : "height"]: `${white}%` }}
      />
      {text && (
        <span
          className={`absolute text-xs font-extrabold leading-none tabular-nums ${place} ${
            whiteAhead ? "text-slate-900" : "text-white"
          }`}
        >
          {text}
        </span>
      )}
    </div>
  );
}
