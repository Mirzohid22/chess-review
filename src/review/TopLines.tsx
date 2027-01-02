import { useMemo, useState } from "react";
import type { Move } from "chess.js";
import { formatScore, lineMoves, winPercent } from "./analysis";
import { LINE_COUNT, type EngineLine } from "./engine";
import { t } from "./i18n";
import { DownIcon } from "./icons";

const SHOWN_MOVES = 12;

type Props = {
  fen: string;
  /** Missing until the engine has looked at the position. */
  lines: EngineLine[] | undefined;
  /** Shown in place of the lines. */
  note: string | null;
  /** How many moves ahead these lines look. */
  depth: number;
  /** The live search: whether it is on, and whether it has got as far as it goes. */
  live: { on: boolean; done: boolean; failed: boolean };
  onLive: (on: boolean) => void;
  /** Plays the moves of a line up to the one picked. */
  onPlay: (moves: Move[]) => void;
  className?: string;
};

/** The engine's best continuations from the position on the board. */
export default function TopLines({ fen, lines, note, depth, live, onLive, onPlay, className = "" }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(
    () => lines?.map((line) => ({ score: line.score, moves: lineMoves(fen, line.pv, SHOWN_MOVES) })) ?? [],
    [fen, lines]
  );

  return (
    <section
      aria-label={t("Best lines")}
      className={`min-h-[9rem] rounded-2xl bg-surface p-1.5 short:min-h-[7rem] short:p-0.5 lg:min-h-[8rem] lg:rounded-xl ${
        live.on ? "ring-1 ring-inset ring-deep" : ""
      } ${className}`}
    >
      {!note && (
        <div className="flex h-8 items-center gap-2 pl-2.5 pr-1 text-xs font-bold text-muted short:h-7">
          <span className={`flex-1 tabular-nums ${live.on ? "text-deep-soft" : ""}`}>
            {rows.length > 0 && t("Depth {depth}", { depth })}
            {live.failed ? ` · ${t("the engine stopped")}` : live.on && ` · ${t(live.done ? "finished" : "looking deeper…")}`}
          </span>
          <button
            onClick={() => onLive(!live.on)}
            aria-pressed={live.on}
            className={`h-7 rounded-md px-2.5 transition short:h-6 ${
              live.on ? "bg-deep text-white hover:bg-deep-hover" : "bg-deep/25 text-deep-soft hover:bg-deep/40"
            }`}
          >
            {t(live.on ? "Stop" : "Go deeper")}
          </button>
        </div>
      )}
      {note || rows.length === 0 ? (
        <p className="px-2.5 py-2 text-sm font-semibold text-muted">{note ?? t("Looking for the best lines…")}</p>
      ) : (
        rows.slice(0, LINE_COUNT).map(({ score, moves }, i) => (
          <div key={i} className="flex items-start">
            <span
              className={`m-1 w-14 shrink-0 rounded-md py-0.5 text-center text-xs font-extrabold tabular-nums lg:my-0.5 ${
                winPercent(score) >= 50 ? "paper" : "bg-[#454e58] text-white"
              }`}
            >
              {formatScore(score)}
            </span>
            <div className={`flex min-w-0 flex-1 ${open === i ? "flex-wrap" : "no-scrollbar overflow-x-auto overscroll-x-contain"}`}>
              {moves.map((move, j) => (
                <button
                  key={j}
                  onClick={() => onPlay(moves.slice(0, j + 1))}
                  className={`h-8 shrink-0 whitespace-nowrap rounded px-1 text-sm font-semibold hover:bg-raised hover:text-ink short:h-[1.625rem] lg:h-7 ${
                    j === 0 ? "text-ink" : "text-muted"
                  }`}
                >
                  {(move.color === "w" || j === 0) && (
                    <span className="pr-1 text-xs tabular-nums text-muted">
                      {move.before.split(" ")[5]}
                      {move.color === "w" ? "." : "…"}
                    </span>
                  )}
                  {move.san}
                </button>
              ))}
            </div>
            <button
              onClick={() => setOpen(open === i ? null : i)}
              aria-expanded={open === i}
              aria-label={t("Show all of line {number}", { number: i + 1 })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:bg-raised hover:text-ink short:h-[1.625rem] lg:h-7"
            >
              <DownIcon className={`h-3.5 w-3.5 transition-transform ${open === i ? "rotate-180" : ""}`} />
            </button>
          </div>
        ))
      )}
    </section>
  );
}
