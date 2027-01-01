import type { CSSProperties } from "react";
import type { MoveClass } from "./analysis";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";

type Props = {
  fen: string;
  flipped: boolean;
  label: string;
  lastMove?: { from: string; to: string } | null;
  /** Grades the last move: tints its squares and pins a badge on the target. */
  kind?: MoveClass | null;
  animate?: boolean;
  /** Makes the squares tappable, for trying out a move. */
  onSquare?: (square: string) => void;
  selected?: string | null;
  /** Squares the selected piece can reach. */
  targets?: string[];
};

const PIECE_NAMES: Record<string, string> = {
  P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king",
};

/** "rnbq…/8/…" → 64 entries such as "bR" or null, from a8 to h1. */
function readPieces(fen: string): (string | null)[] {
  const pieces: (string | null)[] = [];
  for (const char of fen.split(" ")[0].replace(/\//g, "")) {
    if (/\d/.test(char)) for (let i = 0; i < Number(char); i++) pieces.push(null);
    else pieces.push((char === char.toUpperCase() ? "w" : "b") + char.toUpperCase());
  }
  return pieces;
}

const column = (square: string) => square.charCodeAt(0) - 97;
const row = (square: string) => 8 - Number(square[1]);

export default function Board({
  fen, flipped, label, lastMove, kind, animate = false, onSquare, selected, targets = [],
}: Props) {
  const pieces = readPieces(fen);
  const tint = kind ? CLASS_STYLE[kind].color : "#e3c53a";
  const direction = flipped ? -1 : 1;

  return (
    <div
      role={onSquare ? "group" : "img"}
      aria-label={label}
      className="grid aspect-square w-full select-none grid-cols-8 overflow-hidden lg:rounded-lg"
    >
      {Array.from({ length: 64 }, (_, cell) => {
        const index = flipped ? 63 - cell : cell;
        const file = index % 8;
        const rank = Math.floor(index / 8);
        const square = "abcdefgh"[file] + (8 - rank);
        const dark = (file + rank) % 2 === 1;
        const isTarget = lastMove?.to === square;
        const piece = pieces[index];
        const coordinate = `absolute text-[10px] font-extrabold leading-none sm:text-xs ${
          dark ? "text-[#e9ecdf]" : "text-[#56795f]"
        }`;
        const Square = onSquare ? "button" : "div";
        return (
          <Square
            key={square}
            {...(onSquare && {
              type: "button" as const,
              onClick: () => onSquare(square),
              "aria-label": `${square}${piece ? `, ${piece[0] === "w" ? "white" : "black"} ${PIECE_NAMES[piece[1]]}` : ""}`,
              "aria-pressed": selected === square,
            })}
            className={`relative ${dark ? "bg-[#6a9174]" : "bg-[#e9ecdf]"} ${isTarget ? "z-10" : ""}`}
          >
            {(isTarget || lastMove?.from === square) && (
              <span className="absolute inset-0 opacity-55" style={{ backgroundColor: tint }} />
            )}
            {selected === square && <span className="absolute inset-0 bg-yellow-300/60" />}
            {cell % 8 === 0 && <span className={`${coordinate} left-0.5 top-0.5`}>{8 - rank}</span>}
            {cell >= 56 && <span className={`${coordinate} bottom-0.5 right-0.5`}>{"abcdefgh"[file]}</span>}
            {piece && (
              <span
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
            {targets.includes(square) && (
              <span
                className={`absolute rounded-full ${piece ? "inset-[6%] border-4 border-black/30" : "inset-[35%] bg-black/30"}`}
              />
            )}
            {isTarget && kind && (
              <MoveBadge
                kind={kind}
                className={`absolute h-[48%] w-[48%] drop-shadow ${rank === (flipped ? 7 : 0) ? "top-0" : "-top-[20%]"} ${
                  file === (flipped ? 0 : 7) ? "right-0" : "-right-[20%]"
                }`}
              />
            )}
          </Square>
        );
      })}
    </div>
  );
}
