import type { Color } from "chess.js";

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
type Piece = keyof typeof VALUES;
const PIECES = Object.keys(VALUES) as Piece[];

function count(fen: string, color: Color): Record<Piece, number> {
  const counts = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const char of fen.split(" ")[0]) {
    const piece = char.toLowerCase();
    if (piece in counts && (char === piece) === (color === "b")) counts[piece as Piece]++;
  }
  return counts;
}

export type Material = {
  /** The opponent's pieces this player has taken, pawns first. */
  taken: { piece: Piece; count: number }[];
  /** Points ahead, or 0 when level or behind. */
  lead: number;
};

/** What `color` has won between the start of the game and this position. */
export function materialFor(color: Color, start: string, fen: string): Material {
  const other = color === "w" ? "b" : "w";
  const before = count(start, other);
  const now = count(fen, other);
  const mine = count(fen, color);
  const taken = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const piece of PIECES) taken[piece] = Math.max(0, before[piece] - now[piece]);
  // A pawn that became another piece is gone from the board but was not taken.
  for (const piece of PIECES) if (piece !== "p") taken.p -= Math.max(0, now[piece] - before[piece]);
  const points = (counts: Record<Piece, number>) => PIECES.reduce((sum, p) => sum + VALUES[p] * counts[p], 0);
  return {
    taken: PIECES.filter((piece) => taken[piece] > 0).map((piece) => ({ piece, count: taken[piece] })),
    lead: Math.max(0, points(mine) - points(now)),
  };
}
