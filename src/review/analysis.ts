import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import type { EngineLine, Score } from "./engine";
import { t, type Text } from "./i18n";
import { playerId, type PlayerId, type Site } from "./players";

// ─── Types ────────────────────────────────────────────────────────────────────

export type MoveClass =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "forced"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";

export type Player = {
  name: string;
  rating: string | null;
  /** Null unless the game is known to be from a site where this name is an account. */
  account: PlayerId | null;
};

export type Game = {
  white: Player;
  black: Player;
  result: string;
  date: string | null;
  link: string | null;
  site: Site | null;
  moves: Move[];
  /** positions[i] is the board before moves[i]; the last one is the final board. */
  positions: string[];
  /** Set where the game has ended by rule, so the engine has nothing to say. */
  overs: (Score | null)[];
};

/** Position key → "ECO Name", or "" for an unnamed step on the way to one. */
export type OpeningBook = Record<string, string>;

export type ReviewedMove = {
  classification: MoveClass;
  /** How close it came to the best move, 0–1. */
  quality: number;
  /** Win chance given away, in percentage points (0–100). */
  loss: number;
  bestSan: string | null;
  /** A function, so that it can be asked for in another language later. */
  comment: () => string;
};

export const PHASES = ["opening", "middlegame", "endgame"] as const;
export type Phase = (typeof PHASES)[number];

export type Review = {
  moves: ReviewedMove[];
  scores: Score[];
  accuracy: Record<Color, number | null>;
  /** Estimated Elo each side played at, or null when there is too little to go on. */
  performance: Record<Color, number | null>;
  /** Accuracy by phase; null for a side that made no move in it. */
  phases: Record<Phase, Record<Color, number | null>>;
  opening: string | null;
};

// ─── Reading a game ───────────────────────────────────────────────────────────

const known = (value: string | null | undefined) =>
  value && !/^[?.\-*]+$/.test(value) ? value : null;

/** The result where the rules end the game at this position, else null. */
export function endOf(fen: string): Score | null {
  const position = new Chess(fen);
  if (position.isCheckmate()) return { kind: "over", winner: position.turn() === "w" ? "b" : "w" };
  return position.isStalemate() || position.isInsufficientMaterial() ? { kind: "over", winner: null } : null;
}

/** The site a game was played on, from what each writes in its PGNs. */
function source(headers: Record<string, string | null>): { site: Site | null; link: string | null } {
  if (headers.Link?.startsWith("https://www.chess.com/")) return { site: "chesscom", link: headers.Link };
  const lichess = headers.Site?.match(/^https:\/\/lichess\.org\/(?:game\/)?(\w{8})$/);
  return lichess ? { site: "lichess", link: `https://lichess.org/${lichess[1]}` } : { site: null, link: null };
}

/** Throws an Error with a readable message when the PGN is unusable. */
export function parseGame(pgn: string): Game {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn.trim());
  } catch {
    throw new Error(t("That PGN could not be read. Check that it is one complete, standard chess game."));
  }
  const moves = chess.history({ verbose: true });
  if (moves.length === 0) throw new Error(t("That game has no moves to review."));

  const headers = chess.getHeaders();
  const positions = [moves[0].before, ...moves.map((m) => m.after)];
  const overs = positions.map(endOf);
  // Repetition needs the history, which a lone FEN does not carry.
  if (chess.isThreefoldRepetition()) overs[overs.length - 1] = { kind: "over", winner: null };

  const { site, link } = source(headers);
  const player = (name: string | null, rating: string | null, color: string): Player => ({
    name: name ?? color,
    rating,
    // Names in a game from elsewhere could belong to anyone.
    account: site && name && /^[\w-]{2,30}$/.test(name) && name !== "Anonymous" ? playerId(site, name) : null,
  });
  return {
    white: player(known(headers.White), known(headers.WhiteElo), t("White")),
    black: player(known(headers.Black), known(headers.BlackElo), t("Black")),
    result: headers.Result ?? "*",
    date: known(headers.Date),
    link,
    site,
    moves,
    positions,
    overs,
  };
}

// ─── Scores ───────────────────────────────────────────────────────────────────

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * White's winning chances, 0–100. The curve is Lichess's fit to real games:
 * https://lichess.org/page/accuracy
 */
export function winPercent(score: Score): number {
  if (score.kind === "over") return score.winner === null ? 50 : score.winner === "w" ? 100 : 0;
  if (score.kind === "mate") return score.value > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * score.value));
}

const winFor = (color: Color, score: Score) =>
  color === "w" ? winPercent(score) : 100 - winPercent(score);

export function formatScore(score: Score): string {
  if (score.kind === "over") {
    return score.winner === null ? "½–½" : score.winner === "w" ? "1–0" : "0–1";
  }
  if (score.kind === "mate") return `${score.value < 0 ? "-" : ""}M${Math.abs(score.value)}`;
  const pawns = (score.value / 100).toFixed(2);
  return score.value > 0 ? `+${pawns}` : pawns;
}

/** Moves until the given side mates, or null if it has no forced mate. */
function mateIn(color: Color, score: Score): number | null {
  if (score.kind !== "mate") return null;
  const n = color === "w" ? score.value : -score.value;
  return n > 0 ? n : null;
}

// ─── Material ─────────────────────────────────────────────────────────────────

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<PieceSymbol, Text> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};

/** Material the side to move wins by starting a capture sequence on `square`. */
export function exchangeGain(fen: string, square: Square): number {
  const captures = new Chess(fen)
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  if (captures.length === 0) return 0;
  return Math.max(0, VALUE[captures[0].captured!] - exchangeGain(captures[0].after, square));
}

/** What `move` wins once any recapture on its square is accounted for. */
const netCapture = (move: Move) =>
  move.captured ? VALUE[move.captured] - exchangeGain(move.after, move.to) : 0;

/** The most costly piece (not pawn) that `move` leaves for the opponent to take. */
function pieceLeftEnPrise(move: Move) {
  let worst: { square: Square; piece: PieceSymbol; gain: number } | null = null;
  for (const row of new Chess(move.after).board()) {
    for (const cell of row) {
      if (!cell || cell.color !== move.color || cell.type === "p" || cell.type === "k") continue;
      const gain = exchangeGain(move.after, cell.square);
      if (gain > (worst?.gain ?? 0)) worst = { square: cell.square, piece: cell.type, gain };
    }
  }
  return worst;
}

// ─── Notation ─────────────────────────────────────────────────────────────────

const parseUci = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

export function playUci(fen: string, uci: string | undefined): Move | null {
  if (!uci) return null;
  try {
    return new Chess(fen).move(parseUci(uci));
  } catch {
    return null;
  }
}

/** The moves of a UCI line, as far as they can be played. */
export function lineMoves(fen: string, pv: string[], limit: number): Move[] {
  const moves: Move[] = [];
  for (const uci of pv.slice(0, limit)) {
    const move = playUci(moves.at(-1)?.after ?? fen, uci);
    if (!move) break;
    moves.push(move);
  }
  return moves;
}

/** Renders a UCI line as numbered SAN, e.g. "12… Nf6 13. Bg5". */
export function lineToSan(fen: string, pv: string[], limit = 8): string {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const uci of pv.slice(0, limit)) {
    const prefix =
      chess.turn() === "w" ? `${chess.moveNumber()}. ` : out.length === 0 ? `${chess.moveNumber()}… ` : "";
    try {
      out.push(prefix + chess.move(parseUci(uci)).san);
    } catch {
      break;
    }
  }
  return out.join(" ");
}

/** "14. Bxe5" or "14… Qxe5" for the move that led to position `ply`. */
export function moveLabel(game: Game, ply: number): string {
  if (ply === 0) return t("Starting position");
  const move = game.moves[ply - 1];
  return `${move.before.split(" ")[5]}${move.color === "w" ? "." : "…"} ${move.san}`;
}

export const positionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

// ─── Classification ───────────────────────────────────────────────────────────

// Win-chance loss limits, in percentage points. These follow the expected-points
// bands Chess.com publishes for its own move classifications.
const EXCELLENT = 2;
const GOOD = 5;
const INACCURACY = 10;
const MISTAKE = 20;

/** An "only move": the runner-up must be at least this much worse. */
const ONLY_MOVE_GAP = 15;
/** Giving up the exchange (rook for minor piece) is the smallest sacrifice. */
const SACRIFICE = 2;

type Context = {
  move: Move;
  before: EngineLine[];
  after: Score;
  loss: number;
  isBest: boolean;
  legalMoves: number;
  inBook: boolean;
  opponentLoss: number;
};

function classify(c: Context): MoveClass {
  if (c.inBook) return "book";
  if (c.legalMoves === 1) return "forced";
  if (c.after.kind === "over" && c.after.winner) return "best";

  const { color } = c.move;
  const winAfter = winFor(color, c.after);
  const runnerUp = c.before[1] ? winFor(color, c.before[1].score) : null;

  if (c.isBest || c.loss < EXCELLENT) {
    // A sacrifice only impresses if it works and the game wasn't already won.
    if (winAfter >= 50 && runnerUp !== null && runnerUp < 97) {
      const given = pieceLeftEnPrise(c.move);
      const taken = c.move.captured ? VALUE[c.move.captured] : 0;
      if (given && given.gain - taken >= SACRIFICE) return "brilliant";
    }
    // Taking free material or recapturing is an only move too, but an obvious one.
    if (
      c.isBest &&
      runnerUp !== null &&
      winFor(color, c.before[0].score) - runnerUp >= ONLY_MOVE_GAP &&
      netCapture(c.move) <= 0
    ) {
      return "great";
    }
    return c.isBest ? "best" : "excellent";
  }

  // Letting the opponent off the hook is a miss rather than a self-made problem.
  if (c.loss >= INACCURACY && c.opponentLoss >= INACCURACY && winAfter >= 45) return "miss";
  const mate = mateIn(color, c.before[0].score);
  if (mate !== null && mate <= 3 && mateIn(color, c.after) === null && winAfter >= 45) return "miss";

  if (c.loss < GOOD) return "good";
  if (c.loss < INACCURACY) return "inaccuracy";
  return c.loss < MISTAKE ? "mistake" : "blunder";
}

// ─── Comments ─────────────────────────────────────────────────────────────────

function standing(color: Color, score: Score): Text {
  const win = winFor(color, score);
  if (win >= 90) return "winning";
  if (win >= 65) return "better";
  if (win > 35) return "roughly equal";
  return win > 10 ? "worse" : "losing";
}

function explainError(c: Context, reply: EngineLine | undefined, best: Move | null): string {
  const { move } = c;
  const side = move.color === "w" ? t("White") : t("Black");
  const before = c.before[0].score;

  if (c.after.kind === "over") return t("This ends the game in a draw.");
  const ownMate = mateIn(move.color, before);
  if (ownMate !== null && mateIn(move.color, c.after) === null) {
    return t("This misses a forced mate in {count}.", { count: ownMate });
  }
  const theirMate = mateIn(move.color === "w" ? "b" : "w", c.after);
  if (theirMate !== null) return t("This allows a forced mate in {count}.", { count: theirMate });

  // Only blame a loose piece if taking it really is the engine's reply.
  const loose = pieceLeftEnPrise(move);
  const taken = move.captured ? VALUE[move.captured] : 0;
  if (loose && loose.gain - taken >= SACRIFICE && reply?.pv[0]?.slice(2, 4) === loose.square) {
    return t("This leaves the {piece} on {square} to be taken.", { piece: t(NAME[loose.piece]), square: loose.square });
  }
  if (best?.captured && netCapture(best) >= SACRIFICE) {
    return t("This passes up winning the {piece} on {square}.", { piece: t(NAME[best.captured]), square: best.to });
  }

  const from = standing(move.color, before);
  const to = standing(move.color, c.after);
  if (from !== to) return t("{side} goes from {from} to {to}.", { side, from: t(from), to: t(to) });
  return to === "worse" || to === "losing"
    ? t("{side} was already {to}, and this makes it harder.", { side, to: t(to) })
    : t("{side} is still {to}, but gives up some ground.", { side, to: t(to) });
}

function comment(
  kind: MoveClass,
  c: Context,
  reply: EngineLine | undefined,
  best: Move | null,
  opening: string | null
): string {
  const mate = mateIn(c.move.color, c.after);
  switch (kind) {
    case "book":
      return opening ? t("Opening theory: {name}.", { name: opening }) : t("A known opening move.");
    case "forced":
      return t("The only legal move.");
    case "brilliant":
      return t("A sacrifice that works. The material matters less than what it gets.");
    case "great":
      return t("The only strong move here. Every alternative was clearly worse.");
    case "best":
      if (c.after.kind === "over" && c.after.winner) return t("Checkmate.");
      return mate !== null ? t("The engine's top choice, with mate in {count}.", { count: mate }) : t("The engine's top choice.");
    case "excellent":
      return t("Practically as strong as the top choice.");
    case "good":
      return t("A reasonable move.");
    default:
      return explainError(c, reply, best);
  }
}

// ─── Accuracy ─────────────────────────────────────────────────────────────────

// Chess.com doesn't publish its accuracy formula, so this one is fitted to its
// results: 352 accuracies it gave in 176 rated games, 22 from each of eight
// rating groups from under 500 to over 2400. On games left out of the fit the two
// differ by 3.8 points on average, with no group favoured.

/** Win chances for accuracy only: a little steeper, and slower to call a game decided. */
function accuracyWin(color: Color, score: Score): number {
  const white =
    score.kind === "cp" ? score.value
    : score.kind === "mate" ? (score.value > 0 ? Infinity : -Infinity)
    : score.winner === null ? 0
    : score.winner === "w" ? Infinity : -Infinity;
  const mine = clamp(color === "w" ? white : -white, -2000, 2000);
  return 100 / (1 + Math.exp(-0.0045 * mine));
}

/** How close a move came to the best one: 1 for equal, towards 0 for a disaster. */
const moveQuality = (lost: number) => Math.exp(-0.06 * lost);

/** Accuracy over some of a side's moves. Those that took no thought count half. */
function accuracyOf(moves: ReviewedMove[]): number | null {
  if (moves.length === 0) return null;
  const weight = (m: ReviewedMove) => (m.classification === "book" || m.classification === "forced" ? 0.5 : 1);
  const quality =
    moves.reduce((sum, m) => sum + m.quality * weight(m), 0) / moves.reduce((sum, m) => sum + weight(m), 0);
  return clamp(177.9 * quality - 73.9, 0, 100);
}

// ─── Performance ──────────────────────────────────────────────────────────────

/** Fewer moves than this say nothing about strength. */
const MIN_RATED_MOVES = 10;
/** From here on a game counts in full; a shorter one moves the estimate less. */
const FULL_RATED_MOVES = 20;

/**
 * The Elo a side played at. As Chess.com describes its own: the accuracy is
 * compared with what is usual at the player's rating, so that it averages out to
 * that rating. Usual accuracy, and the 30 points of Elo for each point of it, come
 * from the same games as above. Without a rating only the accuracy is left to go
 * on, which is a much rougher guess (typically 580 off).
 */
function performanceRating(accuracy: number, moveCount: number, rating: number | null): number {
  const estimate =
    rating === null
      ? 31 * accuracy - 850
      : rating + 30 * (accuracy - (63.7 + 0.0077 * rating)) * Math.min(1, moveCount / FULL_RATED_MOVES);
  return clamp(Math.round(estimate / 50) * 50, 100, 3200);
}

// ─── Phases ───────────────────────────────────────────────────────────────────

/**
 * The phase of each position, simplified from Lichess's divider: the middlegame
 * starts once pieces come off or a back rank empties, the endgame at six pieces.
 */
function splitPhases(positions: string[]): Phase[] {
  let phase: Phase = "opening";
  return positions.map((fen) => {
    const ranks = fen.split(" ")[0].split("/");
    const pieces = ranks.join("").replace(/[^nbrq]/gi, "").length;
    const sparse = ranks[0].replace(/[^nbrqk]/g, "").length < 4 || ranks[7].replace(/[^NBRQK]/g, "").length < 4;
    if (pieces <= 6) phase = "endgame";
    else if (phase === "opening" && (pieces <= 10 || sparse)) phase = "middlegame";
    return phase;
  });
}

// ─── Review ───────────────────────────────────────────────────────────────────

type Grading = {
  before: EngineLine[];
  after: Score;
  /** The engine's answer to the move. */
  reply?: EngineLine;
  /** Win chance the opponent gave away just before. */
  opponentLoss?: number;
  inBook?: boolean;
  opening?: string | null;
};

/** Grades one move from the engine's view of the positions around it. */
export function gradeMove(
  move: Move,
  { before, after, reply, opponentLoss = 0, inBook = false, opening = null }: Grading
): ReviewedMove {
  const mates = after.kind === "over" && after.winner === move.color;
  const isBest = before[0].pv[0] === move.lan || mates;
  const loss = isBest ? 0 : Math.max(0, winFor(move.color, before[0].score) - winFor(move.color, after));
  const legalMoves = new Chess(move.before).moves().length;
  const context: Context = { move, before, after, loss, isBest, legalMoves, inBook, opponentLoss };
  const classification = classify(context);
  const best = playUci(move.before, before[0].pv[0]);
  return {
    classification,
    loss,
    quality: isBest
      ? 1
      : moveQuality(Math.max(0, accuracyWin(move.color, before[0].score) - accuracyWin(move.color, after))),
    bestSan: isBest ? null : best?.san ?? null,
    comment: () => comment(classification, context, reply, best, opening),
  };
}

/** `lines[i]` is the engine's view of `game.positions[i]` (empty if game over). */
export function reviewGame(game: Game, lines: EngineLine[][], book: OpeningBook): Review {
  const scores = game.positions.map((_, i): Score => {
    const score = game.overs[i] ?? lines[i]?.[0]?.score;
    if (!score) throw new Error(t("The engine returned no evaluation for one of the positions."));
    return score;
  });

  let inBook = true;
  let opening: string | null = null;
  let opponentLoss = 0;

  const moves = game.moves.map((move, i): ReviewedMove => {
    const entry = book[positionKey(move.after)];
    inBook = inBook && entry !== undefined;
    if (inBook && entry) opening = entry;
    const graded = gradeMove(move, {
      before: lines[i],
      after: scores[i + 1],
      reply: lines[i + 1]?.[0],
      opponentLoss,
      inBook,
      opening,
    });
    opponentLoss = graded.loss;
    return graded;
  });

  const colors = game.moves.map((m) => m.color);
  const phaseOf = splitPhases(game.positions);
  const phaseAccuracy = (phase: Phase, color: Color) =>
    accuracyOf(moves.filter((_, i) => phaseOf[i] === phase && colors[i] === color));
  const accuracy = {
    w: accuracyOf(moves.filter((_, i) => colors[i] === "w")),
    b: accuracyOf(moves.filter((_, i) => colors[i] === "b")),
  };
  const performance = (color: Color) => {
    const moveCount = colors.filter((c) => c === color).length;
    const rating = Number((color === "w" ? game.white : game.black).rating) || null;
    return accuracy[color] === null || moveCount < MIN_RATED_MOVES
      ? null
      : performanceRating(accuracy[color], moveCount, rating);
  };
  const byPhase = (phase: Phase) => ({ w: phaseAccuracy(phase, "w"), b: phaseAccuracy(phase, "b") });
  return {
    moves,
    scores,
    opening,
    accuracy,
    performance: { w: performance("w"), b: performance("b") },
    phases: { opening: byPhase("opening"), middlegame: byPhase("middlegame"), endgame: byPhase("endgame") },
  };
}
