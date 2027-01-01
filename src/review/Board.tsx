import type { CSSProperties } from "react";
import type { MoveClass } from "./analysis";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";

type Props = {
  fen: string;
  flipped: boolean;
  label: string;
  lastMove: { from: string; to: string } | null;
  /** Grades the last move: tints its squares and pins a badge on the target. */
  kind: MoveClass | null;
  animate: boolean;
};

/** "rnbq…/8/…" → 64 entries such as "bR" or null, from a8 to h1. */
function readPieces(fen: string): (string | null)[] {
  const pieces: (string | null)[] = [];
  for (const char of fen.split(" ")[0].replace(/\//g, "").split("")) {
    if (/\d/.test(char)) for (let i = 0; i < Number(char); i++) pieces.push(null);
    else pieces.push((char === char.toUpperCase() ? "w" : "b") + char.toUpperCase());
  }
  return pieces;
}

const column = (square: string) => square.charCodeAt(0) - 97;
const row = (square: string) => 8 - Number(square[1]);

export default function Board({ fen, flipped, label, lastMove, kind, animate }: Props) {
  const pieces = readPieces(fen);
  const tint = kind ? CLASS_STYLE[kind].color : "#d9b71c";
  const direction = flipped ? -1 : 1;

  return (
    <div role="img" aria-label={label} className="grid grid-cols-8 w-full aspect-square rounded-lg overflow-hidden select-none">
      {Array.from({ length: 64 }, (_, cell) => {
        const index = flipped ? 63 - cell : cell;
        const file = index % 8;
        const rank = Math.floor(index / 8);
        const square = "abcdefgh"[file] + (8 - rank);
        const dark = (file + rank) % 2 === 1;
        const isTarget = lastMove?.to === square;
        const piece = pieces[index];
        const coordinate = `absolute text-[9px] sm:text-[11px] font-semibold leading-none ${
          dark ? "text-[#eef0e0]" : "text-[#64834a]"
        }`;
        return (
          <div key={square} className={`relative ${dark ? "bg-[#7a9a5c]" : "bg-[#eef0e0]"} ${isTarget ? "z-10" : ""}`}>
            {(isTarget || lastMove?.from === square) && (
              <div className="absolute inset-0 opacity-50" style={{ backgroundColor: tint }} />
            )}
            {cell % 8 === 0 && <span className={`${coordinate} top-0.5 left-0.5`}>{8 - rank}</span>}
            {cell >= 56 && <span className={`${coordinate} bottom-0.5 right-0.5`}>{"abcdefgh"[file]}</span>}
            {piece && (
              <div
                key={isTarget ? fen : piece}
                className={`absolute inset-0 bg-cover ${isTarget && animate ? "chess-slide" : ""}`}
                style={
                  {
                    backgroundImage: `url(/chess/pieces/${piece}.svg)`,
                    ...(isTarget &&
                      lastMove && {
                        "--dx": `${(column(lastMove.from) - file) * direction * 100}%`,
                        "--dy": `${(row(lastMove.from) - rank) * direction * 100}%`,
                      }),
                  } as CSSProperties
                }
              />
            )}
            {isTarget && kind && (
              <MoveBadge
                kind={kind}
                className={`absolute w-[46%] h-[46%] drop-shadow ${rank === (flipped ? 7 : 0) ? "top-0" : "-top-[18%]"} ${
                  file === (flipped ? 0 : 7) ? "right-0" : "-right-[18%]"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
