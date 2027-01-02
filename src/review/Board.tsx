import { useRef, type CSSProperties, type PointerEvent } from "react";
import type { Color } from "chess.js";
import type { MoveClass } from "./analysis";
import { t, type Text } from "./i18n";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";

type Props = {
  fen: string;
  flipped: boolean;
  label: string;
  lastMove?: { from: string; to: string } | null;
  /** Grades the last move: tints its squares and pins a badge on the target. */
  kind?: MoveClass | null;
  animate?: boolean;
  /** Lets this side's pieces be moved, by tapping or dragging. */
  turn?: Color;
  onSquare?: (square: string) => void;
  /** A piece was lifted off its square. */
  onPick?: (square: string) => void;
  onDrop?: (from: string, to: string) => void;
  selected?: string | null;
  /** Squares the selected piece can reach. */
  targets?: string[];
};

const PIECE_NAMES: Record<string, Text> = {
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
  fen, flipped, label, lastMove, kind, animate = false, turn, onSquare, onPick, onDrop, selected, targets = [],
}: Props) {
  const drag = useRef<{ from: string; x: number; y: number; cell: HTMLElement; moving: boolean } | null>(null);
  const dragged = useRef(false);
  const pieces = readPieces(fen);
  const tint = kind ? CLASS_STYLE[kind].color : "#e3c53a";
  const direction = flipped ? -1 : 1;

  const squareAt = (e: PointerEvent<HTMLElement>): string | null => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * 8);
    const y = Math.floor(((e.clientY - box.top) / box.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return "abcdefgh"[flipped ? 7 - x : x] + (flipped ? y + 1 : 8 - y);
  };
  const movable = (piece: string | null) => turn !== undefined && piece?.[0] === turn;

  // The piece follows the finger directly, without rendering on every move.
  const lift = (e: PointerEvent<HTMLElement>) => {
    dragged.current = false;
    const from = squareAt(e);
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-movable]");
    drag.current =
      onDrop && from && cell && e.isPrimary && e.button === 0
        ? { from, x: e.clientX, y: e.clientY, cell, moving: false }
        : null;
  };
  const carry = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moving) {
      if (Math.hypot(dx, dy) < 6) return;
      d.moving = true;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      onPick?.(d.from);
    }
    const piece = d.cell.querySelector<HTMLElement>("[data-piece]");
    d.cell.style.zIndex = "30";
    if (piece) piece.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`;
  };
  const release = (e: PointerEvent<HTMLElement>, cancelled = false) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    drag.current = null;
    d.cell.style.zIndex = "";
    d.cell.querySelector<HTMLElement>("[data-piece]")?.style.removeProperty("transform");
    const to = cancelled ? null : squareAt(e);
    if (d.moving && to && to !== d.from) onDrop?.(d.from, to);
  };

  return (
    <div
      // Clicked squares take no focus, or the arrow keys would leave an outline behind.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={lift}
      onPointerMove={carry}
      onPointerUp={release}
      onPointerCancel={(e) => release(e, true)}
      onClickCapture={(e) => {
        // The click that ends a drag is not a tap on the square below it.
        if (dragged.current) e.stopPropagation();
        dragged.current = false;
      }}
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
              "aria-label": piece
                ? t(piece[0] === "w" ? "{square}, white {piece}" : "{square}, black {piece}", { square, piece: t(PIECE_NAMES[piece[1]]) })
                : square,
              "aria-pressed": selected === square,
              tabIndex: movable(piece) || targets.includes(square) ? 0 : -1,
              "data-movable": movable(piece) || undefined,
            })}
            className={`relative ${dark ? "bg-[#6a9174]" : "bg-[#e9ecdf]"} ${isTarget ? "z-10" : ""} ${
              movable(piece) ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-default"
            }`}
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
                data-piece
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
