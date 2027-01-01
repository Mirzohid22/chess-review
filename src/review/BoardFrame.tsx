import type { ReactNode } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import type { Score } from "./engine";
import EvalBar from "./EvalBar";

type Props = {
  game: Game;
  flipped: boolean;
  score: Score | null;
  className?: string;
  children: ReactNode;
};

/** The board. On desktop it gains the players' names and an upright evaluation bar. */
export default function BoardFrame({ game, flipped, score, className = "", children }: Props) {
  const player = (color: Color) => {
    const { name, rating } = color === "w" ? game.white : game.black;
    return (
      <p className="hidden h-10 items-center gap-2 pl-9 font-bold lg:flex">
        <span className={`h-3.5 w-3.5 rounded-sm border border-muted ${color === "w" ? "bg-white" : "bg-black"}`} />
        {name}
        {rating && <span className="font-semibold text-muted">({rating})</span>}
      </p>
    );
  };
  return (
    <div className={className}>
      {player(flipped ? "w" : "b")}
      <div className="flex gap-2">
        <EvalBar score={score} flipped={flipped} className="hidden lg:flex" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {player(flipped ? "b" : "w")}
    </div>
  );
}
