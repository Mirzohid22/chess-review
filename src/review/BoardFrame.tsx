import type { ReactNode } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import type { Score } from "./engine";
import EvalBar from "./EvalBar";
import { PlayerTag } from "./Player";

type Props = {
  game: Game;
  /** The position on the board, for the pieces taken so far. */
  fen: string;
  flipped: boolean;
  score: Score | null;
  /** Phones show the names always, or only where the screen is tall enough. */
  namesOnPhones?: "always" | "tall";
  className?: string;
  children: ReactNode;
};

/** The board between its two players. On desktop it gains an upright evaluation bar. */
export default function BoardFrame({ game, fen, flipped, score, namesOnPhones = "tall", className = "", children }: Props) {
  const player = (color: Color) => (
    <PlayerTag
      key={color}
      game={game}
      fen={fen}
      color={color}
      className={`h-[2.375rem] px-3 lg:flex lg:pl-9 lg:pr-0 ${namesOnPhones === "always" ? "flex" : "hidden tall:flex"}`}
    />
  );
  return (
    <div className={className}>
      {/* The same gap on every side of the board: names, evaluation bar, names. */}
      <div className="flex flex-col gap-2">
        {player(flipped ? "w" : "b")}
        <div className="flex gap-2">
          <EvalBar score={score} flipped={flipped} className="hidden lg:flex" />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
        {player(flipped ? "b" : "w")}
      </div>
    </div>
  );
}
