"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Color, type Move, type Square } from "chess.js";
import {
  endOf, formatScore, gradeMove, lineToSan, moveLabel, playUci, winPercent,
  type Game, type MoveClass, type Review,
} from "./analysis";
import Board from "./Board";
import BoardFrame from "./BoardFrame";
import type { EngineLine, Score } from "./engine";
import EvalBar from "./EvalBar";
import EvalGraph from "./EvalGraph";
import { BackIcon, BestIcon, FlipIcon, LeftIcon, RetryIcon, RightIcon } from "./icons";
import LineMoves from "./LineMoves";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";
import ScreenHeader from "./ScreenHeader";
import { play, readMuted, soundFor } from "./sound";
import SoundToggle from "./SoundToggle";
import { useLiveEngine } from "./useLiveEngine";

const ERRORS: MoveClass[] = ["inaccuracy", "mistake", "miss", "blunder"];
/** A retry counts if it is within this many win-chance points of the best move. */
const RETRY_TOLERANCE = 2;

type View = {
  ply: number;
  forward: boolean;
  /** "best" shows the better move, "retry" lets the player look for it, "line" follows their own moves. */
  mode: "game" | "best" | "retry" | "line";
  selected: Square | null;
  tried: { move: Move; correct: boolean } | null;
  /** The player's own moves, played from game position `root`; `step` of them are on the board. */
  line: Move[];
  root: number;
  step: number;
  /** The last move was dragged into place, so it need not slide there. */
  dropped: boolean;
};

const at = (ply: number, forward = false): View => ({
  ply, forward, mode: "game", selected: null, tried: null, line: [], root: ply, step: 0, dropped: false,
});

type Props = {
  game: Game;
  review: Review;
  lines: EngineLine[][];
  depth: number;
  side: Color;
  startPly: number;
  onBack: () => void;
};

export default function Walkthrough({ game, review, lines, depth, side, startPly, onBack }: Props) {
  const last = game.moves.length;
  const [view, setView] = useState<View>(() => at(startPly, true));
  const [flipped, setFlipped] = useState(side === "b");
  const [muted, setMuted] = useState(readMuted);
  const strip = useRef<HTMLDivElement>(null);
  const heard = useRef<View | null>(null);
  const { ply, mode, tried, line, root, step } = view;

  const goTo = useCallback(
    (target: number | ((ply: number) => number)) =>
      setView((v) => {
        const next = Math.min(last, Math.max(0, typeof target === "function" ? target(v.ply) : target));
        return at(next, next === v.ply + 1);
      }),
    [last]
  );

  /** One move on or back. Going back past the first own move returns to the game. */
  const stepBy = useCallback(
    (by: 1 | -1) =>
      setView((v) => {
        if (v.mode === "line") {
          const step = Math.min(v.line.length, v.step + by);
          return step < 1 ? at(v.ply) : { ...v, step, forward: by > 0, selected: null, dropped: false };
        }
        const next = Math.min(last, Math.max(0, v.ply + by));
        return at(next, next > v.ply);
      }),
    [last]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") stepBy(-1);
      else if (e.key === "ArrowRight") stepBy(1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(last);
      else if (e.key === "Escape") goTo((p) => p);
      else if (e.key === "f") setFlipped((f) => !f);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, stepBy, last]);

  // Keep the current move centred: sideways on phones, downwards on desktop.
  useEffect(() => {
    const box = strip.current;
    const item = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box) return;
    box.scrollTo({
      left: item ? item.offsetLeft - box.clientWidth / 2 + item.clientWidth / 2 : 0,
      top: item ? item.offsetTop - box.clientHeight / 2 + item.clientHeight / 2 : 0,
    });
  }, [ply, mode]);

  const move = ply > 0 ? game.moves[ply - 1] : null;
  const graded = ply > 0 ? review.moves[ply - 1] : null;
  const score = review.scores[ply];
  const bestMove = move && graded?.bestSan ? new Chess(move.before).move(graded.bestSan) : null;
  const canRetry = graded !== null && bestMove !== null && ERRORS.includes(graded.classification);

  // ── The player's own line ──
  const own = useMemo(
    () => line.map((m) => ({ move: m, over: endOf(m.after) })),
    [line]
  );
  const wanted = useMemo(() => {
    // The position on the board first, then any that were skipped past.
    const open = own.filter((o) => !o.over).map((o) => o.move.after);
    const shown = step > 0 ? line[step - 1].after : null;
    return shown && open.includes(shown) ? [shown, ...open] : open;
  }, [own, line, step]);
  const { found, failed } = useLiveEngine(wanted, depth);
  const grades = useMemo(
    () =>
      own.map(({ move: m, over }, i) => {
        const before = i === 0 ? lines[root] : found[m.before]?.done ? found[m.before].lines : undefined;
        const answer = found[m.after]?.done ? found[m.after].lines[0] : undefined;
        const after = over ?? answer?.score;
        return before?.length && after ? gradeMove(m, { before, after, reply: answer }) : null;
      }),
    [own, lines, root, found]
  );
  /** The best evaluation so far; until there is one, that of the move before. */
  const ownScore = (count: number): Score => {
    for (let i = count; i > 0; i--) {
      const score = own[i - 1].over ?? found[line[i - 1].after]?.lines[0]?.score;
      if (score) return score;
    }
    return review.scores[root];
  };
  const ownMove = mode === "line" ? line[step - 1] : null;
  const ownTop = ownMove ? found[ownMove.after]?.lines[0] : undefined;
  const ownBest = ownMove && ownTop ? playUci(ownMove.after, ownTop.pv[0]) : null;

  // ── Sound ──
  useEffect(() => {
    const before = heard.current;
    heard.current = view;
    if (muted || before === view) return;
    if (!before) play("start");
    else if (view.tried) {
      if (view.tried !== before.tried) play(view.tried.correct ? "correct" : "wrong");
    } else if (view.mode === "best") {
      if (bestMove) play(soundFor(bestMove, side));
    } else if (view.mode === "line") {
      if (view.line !== before.line || view.step !== before.step) {
        play(view.forward ? soundFor(view.line[view.step - 1], side) : "move");
      }
    } else if (before.mode === "line" && !view.forward) {
      play("move");
    } else if (view.mode === "game" && view.ply !== before.ply) {
      // Stepping back is just a piece being put back, whatever the move was.
      if (!view.forward) play("move");
      else
        play(
          view.ply === last ? "end" : soundFor(game.moves[view.ply - 1], side),
          { brilliant: review.moves[view.ply - 1].classification === "brilliant" }
        );
    }
  }, [view, muted, bestMove, game, review, last, side]);

  // ── What to show ──
  let board: { fen: string; lastMove: Move | null; kind: MoveClass | null };
  let title: string;
  let text: string;
  let badge: MoveClass | null;
  if (ownMove) {
    const grade = grades[step - 1];
    board = { fen: ownMove.after, lastMove: ownMove, kind: grade?.classification ?? null };
    badge = grade?.classification ?? null;
    title = grade ? `${ownMove.san} ${CLASS_STYLE[grade.classification].verdict}` : ownMove.san;
    text = grade
      ? `${grade.comment}${grade.bestSan ? ` ${grade.bestSan} was ${ERRORS.includes(grade.classification) ? "better" : "a touch better"}.` : ""}${ownBest ? ` Best reply: ${ownBest.san}.` : ""}`
      : failed
        ? "The engine stopped, so this move can't be graded. Reload the page to try again."
        : "Checking your move…";
  } else if (mode === "retry" && move) {
    board = tried?.correct
      ? { fen: tried.move.after, lastMove: tried.move, kind: "best" }
      : { fen: move.before, lastMove: ply > 1 ? game.moves[ply - 2] : null, kind: null };
    badge = tried?.correct ? "best" : tried ? "mistake" : null;
    title = tried ? (tried.correct ? `${tried.move.san} is right` : `${tried.move.san} isn't it`) : "Find a better move";
    text = tried
      ? tried.correct
        ? "Well spotted. That's what the engine wanted."
        : "Try something else, or tap Best to see the answer."
      : `${move.color === "w" ? "White" : "Black"} to play. Tap a piece, then where it should go.`;
  } else if (mode === "best" && bestMove) {
    board = { fen: bestMove.after, lastMove: bestMove, kind: "best" };
    badge = "best";
    title = `${bestMove.san} is best`;
    text = `The engine expects ${lineToSan(move!.before, lines[ply - 1][0].pv, 6)}`;
  } else {
    board = { fen: game.positions[ply], lastMove: move, kind: graded?.classification ?? null };
    badge = graded?.classification ?? null;
    title = move && graded ? `${move.san} ${CLASS_STYLE[graded.classification].verdict}` : "Starting position";
    text = graded
      ? `${graded.comment}${bestMove && graded.classification !== "book" ? ` ${bestMove.san} was ${ERRORS.includes(graded.classification) ? "better" : "a touch better"}.` : ""}`
      : "Tap Next to step through the game, or move a piece to try your own idea.";
  }
  const shownScore = ownMove ? ownScore(step) : mode === "game" ? score : review.scores[ply - 1];

  // ── Moving the pieces ──
  const turn = board.fen.split(" ")[1] as Color;
  const movesFrom = (square: string) => new Chess(board.fen).moves({ square: square as Square, verbose: true });
  const legal = view.selected ? movesFrom(view.selected) : [];
  // Always a queen: promoting to less is too rare to stop and ask.
  const moveTo = (moves: Move[], to: string) => moves.find((m) => m.to === to && (!m.promotion || m.promotion === "q"));

  const playMove = (choice: Move, dropped = false) => {
    if (mode === "retry" && move && !tried?.correct) {
      const candidates = lines[ply - 1];
      const match = candidates.find((l) => l.pv[0] === choice.lan);
      const correct =
        match !== undefined &&
        Math.abs(winPercent(match.score) - winPercent(candidates[0].score)) <= RETRY_TOLERANCE;
      return setView((v) => ({ ...v, selected: null, tried: { move: choice, correct }, dropped }));
    }
    if (mode === "game" && game.moves[ply]?.lan === choice.lan) return setView({ ...at(ply + 1, true), dropped });
    // Carry on from whatever is on the board: the game, the best move or an own line.
    const start =
      mode === "line"
        ? { root, moves: line.slice(0, step) }
        : mode === "best" && bestMove
          ? { root: ply - 1, moves: [bestMove] }
          : mode === "retry" && tried
            ? { root: ply - 1, moves: [tried.move] }
            : { root: ply, moves: [] };
    const same = mode === "line" && line[step]?.lan === choice.lan;
    setView({
      ...at(ply, true),
      mode: "line",
      root: start.root,
      line: same ? line : [...start.moves, choice],
      step: start.moves.length + 1,
      dropped,
    });
  };

  const pick = (square: string | null) =>
    setView((v) => ({ ...v, selected: square as Square | null, tried: v.tried?.correct ? v.tried : null }));

  const onSquare = (square: string) => {
    const choice = moveTo(legal, square);
    if (choice) return playMove(choice);
    const mine = new Chess(board.fen).get(square as Square)?.color === turn && square !== view.selected;
    if (view.selected && !mine && square !== view.selected && !muted) play("illegal");
    pick(mine ? square : null);
  };

  const onDrop = (from: string, to: string) => {
    const choice = moveTo(movesFrom(from), to);
    if (choice) return playMove(choice, true);
    if (!muted) play("illegal");
    pick(null);
  };

  const toggle = (next: "best" | "retry") =>
    setView((v) => ({ ...v, mode: v.mode === next ? "game" : next, forward: false, selected: null, tried: null, dropped: false }));

  const toolCls = (active: boolean) =>
    `flex min-h-[3.5rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-bold transition disabled:opacity-30 ${
      active ? "bg-raised text-white" : "text-muted hover:bg-surface hover:text-white"
    }`;

  const ownMoves = (
    <LineMoves
      line={line}
      grades={grades}
      step={step}
      onStep={(to) => setView((v) => ({ ...v, step: to, forward: to > v.step, selected: null, dropped: false }))}
    />
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col lg:h-dvh lg:min-h-[36rem] lg:max-w-none">
      <ScreenHeader
        back={
          <button onClick={onBack} aria-label="Back to the report" className="icon-btn">
            <BackIcon />
          </button>
        }
      >
        <SoundToggle muted={muted} onChange={setMuted} />
        <button onClick={() => setFlipped((f) => !f)} aria-label="Flip the board" className="icon-btn">
          <FlipIcon />
        </button>
      </ScreenHeader>

      <div className="game-width game-columns flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:pb-4">
        {/* Comment */}
        <div className="px-3 pb-3 pt-1 short:pb-2 short:pt-0 lg:col-start-2 lg:px-0 lg:pt-10">
          <EvalBar score={shownScore} flipped={flipped} horizontal className="mb-3 short:mb-2 lg:hidden" />
          <div aria-live="polite" className="min-h-[7rem] rounded-2xl bg-white px-4 py-3 short:min-h-[5.25rem] short:py-2 text-slate-800">
            <div className="flex items-center gap-2">
              {badge && <MoveBadge kind={badge} className="h-7 w-7" />}
              <p className="text-lg font-extrabold leading-tight">{title}</p>
              <span className="ml-auto rounded-md bg-slate-200 px-2 py-0.5 text-sm font-extrabold tabular-nums">
                {formatScore(shownScore)}
              </span>
            </div>
            <p className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-600">{text}</p>
          </div>
        </div>

        {/* Board */}
        <BoardFrame
          game={game}
          fen={board.fen}
          flipped={flipped}
          score={shownScore}
          className="mx-auto my-auto w-full max-w-[calc(100dvh-21.5rem)] short:max-w-[calc(100dvh-19rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:my-0 lg:max-w-none"
        >
          <Board
            fen={board.fen}
            flipped={flipped}
            label={mode === "game" ? `Board: ${moveLabel(game, ply)}` : `Board: ${title}`}
            lastMove={board.lastMove}
            kind={board.kind}
            animate={!view.dropped && (view.forward || mode === "best" || Boolean(tried?.correct))}
            turn={turn}
            onSquare={onSquare}
            onPick={pick}
            onDrop={onDrop}
            selected={view.selected}
            targets={legal.map((m) => m.to)}
          />
        </BoardFrame>

        {/* Moves and controls */}
        <div className="flex flex-col lg:col-start-2 lg:min-h-0 lg:gap-3">
          <div className="hidden lg:block">
            <EvalGraph review={review} ply={ply} onSelect={goTo} describe={(p) => moveLabel(game, p)} />
          </div>

          {ownMove && <div className="hidden lg:block">{ownMoves}</div>}

          <div className="flex items-center px-1 py-1 lg:min-h-0 lg:flex-1 lg:items-stretch lg:px-0 lg:py-0">
            <button onClick={() => stepBy(-1)} disabled={!ownMove && ply === 0} aria-label="Previous move" className="icon-btn lg:hidden">
              <LeftIcon />
            </button>
            {ownMove && <div className="contents lg:hidden">{ownMoves}</div>}
            <div
              ref={strip}
              className={`no-scrollbar relative ${ownMove ? "hidden" : "flex"} min-w-0 flex-1 items-center overflow-x-auto lg:grid lg:auto-rows-min lg:grid-cols-[2.5rem_1fr_1fr] lg:content-start lg:overflow-y-auto lg:rounded-xl lg:bg-surface lg:p-3`}
            >
              {game.moves.map((m, i) => {
                const kind = review.moves[i].classification;
                const number = m.before.split(" ")[5];
                const current = ply === i + 1;
                return (
                  <span key={i} className="contents">
                    {(m.color === "w" || i === 0) && (
                      <span className="shrink-0 pl-2 pr-0.5 text-sm font-bold tabular-nums text-muted lg:pl-0">{number}.</span>
                    )}
                    {m.color === "b" && i === 0 && <span className="px-2 text-muted">…</span>}
                    <button
                      onClick={() => goTo(i + 1)}
                      aria-current={current ? "step" : undefined}
                      aria-label={`${moveLabel(game, i + 1)}, ${CLASS_STYLE[kind].label}`}
                      className={`flex min-h-[2.75rem] shrink-0 items-center gap-1.5 rounded-lg px-2 font-bold lg:min-h-[2rem] ${
                        current ? "bg-raised text-white" : "text-muted hover:bg-raised/60"
                      }`}
                    >
                      <MoveBadge kind={kind} className="h-4 w-4" />
                      {m.san}
                    </button>
                  </span>
                );
              })}
            </div>
            <button onClick={() => stepBy(1)} disabled={ownMove ? step === line.length : ply === last} aria-label="Next move" className="icon-btn lg:hidden">
              <RightIcon />
            </button>
          </div>

          <div className="safe-bottom sticky bottom-0 z-20 flex items-stretch gap-2 bg-canvas/95 px-3 pt-1 backdrop-blur lg:static lg:px-0 lg:pb-0 lg:pt-0">
            <button onClick={() => stepBy(-1)} disabled={!ownMove && ply === 0} className={`${toolCls(false)} !hidden lg:!flex`}>
              <LeftIcon />
              Previous
            </button>
            {ownMove ? (
              <button onClick={() => ownBest && playMove(ownBest)} disabled={!ownBest} className={toolCls(false)}>
                <BestIcon />
                Play best
              </button>
            ) : (
              <button onClick={() => toggle("best")} disabled={!bestMove} aria-pressed={mode === "best"} className={toolCls(mode === "best")}>
                <BestIcon />
                Best
              </button>
            )}
            <button onClick={() => toggle("retry")} disabled={Boolean(ownMove) || !canRetry} aria-pressed={mode === "retry"} className={toolCls(mode === "retry")}>
              <RetryIcon />
              Retry
            </button>
            <button
              onClick={() => (ownMove ? goTo(ply) : ply === last ? onBack() : stepBy(1))}
              className="btn-primary flex-[2]"
            >
              {ownMove ? "Back to game" : ply === last ? "Finish" : "Next"}
            </button>
          </div>
          <p className="hidden text-center text-xs text-muted lg:block">
            Move any piece to try your own line. ← and → to step, F to flip
          </p>
        </div>
      </div>
    </div>
  );
}
