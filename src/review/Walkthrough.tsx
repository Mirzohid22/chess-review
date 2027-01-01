"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chess, type Color, type Move, type Square } from "chess.js";
import { formatScore, lineToSan, moveLabel, winPercent, type Game, type MoveClass, type Review } from "./analysis";
import Board from "./Board";
import type { EngineLine } from "./engine";
import EvalBar from "./EvalBar";
import EvalGraph from "./EvalGraph";
import { BackIcon, BestIcon, FlipIcon, LeftIcon, RetryIcon, RightIcon, SoundOffIcon, SoundOnIcon } from "./icons";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";
import ScreenHeader from "./ScreenHeader";
import { play, readMuted, saveMuted, soundFor } from "./sound";

const ERRORS: MoveClass[] = ["inaccuracy", "mistake", "miss", "blunder"];
/** A retry counts if it is within this many win-chance points of the best move. */
const RETRY_TOLERANCE = 2;

type View = {
  ply: number;
  forward: boolean;
  /** "best" shows the better move; "retry" lets the player look for it. */
  mode: "game" | "best" | "retry";
  selected: Square | null;
  tried: { move: Move; correct: boolean } | null;
};

const at = (ply: number, forward = false): View => ({ ply, forward, mode: "game", selected: null, tried: null });

type Props = {
  game: Game;
  review: Review;
  lines: EngineLine[][];
  side: Color;
  startPly: number;
  onBack: () => void;
};

export default function Walkthrough({ game, review, lines, side, startPly, onBack }: Props) {
  const last = game.moves.length;
  const [view, setView] = useState<View>(() => at(startPly, true));
  const [flipped, setFlipped] = useState(side === "b");
  const [muted, setMuted] = useState(readMuted);
  const strip = useRef<HTMLDivElement>(null);
  const heard = useRef<View | null>(null);
  const { ply, mode, tried } = view;

  const goTo = useCallback(
    (target: number | ((ply: number) => number)) =>
      setView((v) => {
        const next = Math.min(last, Math.max(0, typeof target === "function" ? target(v.ply) : target));
        return at(next, next === v.ply + 1);
      }),
    [last]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") goTo((p) => p - 1);
      else if (e.key === "ArrowRight") goTo((p) => p + 1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(last);
      else if (e.key === "f") setFlipped((f) => !f);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, last]);

  // Keep the current move centred: sideways on phones, downwards on desktop.
  useEffect(() => {
    const box = strip.current;
    const item = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box) return;
    box.scrollTo({
      left: item ? item.offsetLeft - box.clientWidth / 2 + item.clientWidth / 2 : 0,
      top: item ? item.offsetTop - box.clientHeight / 2 + item.clientHeight / 2 : 0,
    });
  }, [ply]);

  const move = ply > 0 ? game.moves[ply - 1] : null;
  const graded = ply > 0 ? review.moves[ply - 1] : null;
  const score = review.scores[ply];
  const bestMove = move && graded?.bestSan ? new Chess(move.before).move(graded.bestSan) : null;
  const canRetry = graded !== null && bestMove !== null && ERRORS.includes(graded.classification);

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
    } else if (view.mode === "game" && view.ply !== before.ply) {
      // Stepping back is just a piece being put back, whatever the move was.
      if (!view.forward) play("move");
      else
        play(
          view.ply === last ? "end" : soundFor(game.moves[view.ply - 1], side),
          review.moves[view.ply - 1].classification === "brilliant"
        );
    }
  }, [view, muted, bestMove, game, review, last, side]);

  const toggleSound = () => {
    saveMuted(!muted);
    setMuted(!muted);
    if (muted) play("move");
  };

  // ── Trying a move ──
  const legal =
    mode === "retry" && move && view.selected
      ? new Chess(move.before).moves({ square: view.selected, verbose: true })
      : [];

  const onSquare = (name: string) => {
    if (!move || tried?.correct) return;
    const square = name as Square;
    // Under-promotion is never worth a picker here.
    const choice = legal.find((m) => m.to === square && (!m.promotion || m.promotion === "q"));
    if (!choice) {
      const piece = new Chess(move.before).get(square);
      const own = piece?.color === move.color && square !== view.selected;
      if (view.selected && !own && square !== view.selected && !muted) play("illegal");
      setView((v) => ({ ...v, selected: own ? square : null, tried: null }));
      return;
    }
    const candidates = lines[ply - 1];
    const found = candidates.find((line) => line.pv[0] === choice.lan);
    const correct =
      found !== undefined &&
      Math.abs(winPercent(found.score) - winPercent(candidates[0].score)) <= RETRY_TOLERANCE;
    setView((v) => ({ ...v, selected: null, tried: { move: choice, correct } }));
  };

  // ── What to show ──
  let board: { fen: string; lastMove: Move | null; kind: MoveClass | null };
  let title: string;
  let text: string;
  let badge: MoveClass | null;
  if (mode === "retry" && move) {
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
      : "Tap Next to step through the game.";
  }
  const shownScore = mode === "game" ? score : review.scores[ply - 1];

  const toggle = (next: "best" | "retry") =>
    setView((v) => ({ ...v, mode: v.mode === next ? "game" : next, forward: false, selected: null, tried: null }));

  const toolCls = (active: boolean) =>
    `flex min-h-[3.5rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-bold transition disabled:opacity-30 ${
      active ? "bg-raised text-white" : "text-muted hover:bg-surface hover:text-white"
    }`;

  const player = (color: Color) => {
    const { name, rating } = color === "w" ? game.white : game.black;
    return (
      <p className="hidden items-center gap-2 py-2 pl-9 font-bold lg:flex">
        <span className={`h-3.5 w-3.5 rounded-sm border border-muted ${color === "w" ? "bg-white" : "bg-black"}`} />
        {name}
        {rating && <span className="font-semibold text-muted">({rating})</span>}
      </p>
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col lg:max-w-6xl">
      <ScreenHeader
        back={
          <button onClick={onBack} aria-label="Back to the report" className="icon-btn">
            <BackIcon />
          </button>
        }
      >
        <button onClick={toggleSound} aria-label="Sound" aria-pressed={!muted} className="icon-btn">
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </button>
        <button onClick={() => setFlipped((f) => !f)} aria-label="Flip the board" className="icon-btn">
          <FlipIcon />
        </button>
      </ScreenHeader>

      <div className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:px-4 lg:pb-6">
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
        <div className="mx-auto my-auto w-full max-w-[calc(100dvh-21.5rem)] short:max-w-[calc(100dvh-19rem)] lg:col-start-1 lg:mx-0 lg:row-span-2 lg:row-start-1 lg:my-0 lg:max-w-[calc(100dvh-10rem)]">
          {player(flipped ? "w" : "b")}
          <div className="flex gap-2">
            <EvalBar score={shownScore} flipped={flipped} className="hidden lg:flex" />
            <div className="min-w-0 flex-1">
              <Board
                fen={board.fen}
                flipped={flipped}
                label={mode === "game" ? `Board: ${moveLabel(game, ply)}` : `Board: ${title}`}
                lastMove={board.lastMove}
                kind={board.kind}
                animate={view.forward || mode === "best" || Boolean(tried?.correct)}
                onSquare={mode === "retry" ? onSquare : undefined}
                selected={view.selected}
                targets={legal.map((m) => m.to)}
              />
            </div>
          </div>
          {player(flipped ? "b" : "w")}
        </div>

        {/* Moves and controls */}
        <div className="flex flex-col lg:col-start-2 lg:gap-3">
          <div className="hidden lg:block">
            <EvalGraph review={review} ply={ply} onSelect={goTo} describe={(p) => moveLabel(game, p)} />
          </div>

          <div className="flex items-center px-1 py-1 lg:px-0 lg:py-0">
            <button onClick={() => goTo((p) => p - 1)} disabled={ply === 0} aria-label="Previous move" className="icon-btn lg:hidden">
              <LeftIcon />
            </button>
            <div
              ref={strip}
              className="no-scrollbar relative flex min-w-0 flex-1 items-center overflow-x-auto lg:grid lg:max-h-72 lg:grid-cols-[2.5rem_1fr_1fr] lg:overflow-y-auto lg:rounded-xl lg:bg-surface lg:p-3"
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
            <button onClick={() => goTo((p) => p + 1)} disabled={ply === last} aria-label="Next move" className="icon-btn lg:hidden">
              <RightIcon />
            </button>
          </div>

          <div className="safe-bottom sticky bottom-0 z-20 flex items-stretch gap-2 bg-canvas/95 px-3 pt-1 backdrop-blur lg:static lg:px-0">
            <button onClick={() => goTo((p) => p - 1)} disabled={ply === 0} className={`${toolCls(false)} !hidden lg:!flex`}>
              <LeftIcon />
              Previous
            </button>
            <button onClick={() => toggle("best")} disabled={!bestMove} aria-pressed={mode === "best"} className={toolCls(mode === "best")}>
              <BestIcon />
              Best
            </button>
            <button onClick={() => toggle("retry")} disabled={!canRetry} aria-pressed={mode === "retry"} className={toolCls(mode === "retry")}>
              <RetryIcon />
              Retry
            </button>
            <button
              onClick={() => (ply === last ? onBack() : goTo((p) => p + 1))}
              className="btn-primary flex-[2]"
            >
              {ply === last ? "Finish" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
