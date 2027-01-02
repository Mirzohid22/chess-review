"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Chess, type Color, type Move, type Square } from "chess.js";
import {
  endOf, formatScore, gradeMove, lineToSan, moveLabel, playUci, winPercent,
  type Game, type MoveClass, type Review, type ReviewedMove,
} from "./analysis";
import Board from "./Board";
import BoardFrame from "./BoardFrame";
import { LIVE_DEPTH, type EngineLine, type Score } from "./engine";
import EvalBar from "./EvalBar";
import EvalGraph from "./EvalGraph";
import { t } from "./i18n";
import { BackIcon, BestIcon, FlipIcon, LeftIcon, LinesIcon, RetryIcon, RightIcon } from "./icons";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";
import ScreenHeader from "./ScreenHeader";
import { play, readMuted, soundFor } from "./sound";
import SideLine from "./SideLine";
import { addMoves, linesFrom, pathTo, removeMove, repliesTo, type SideMove } from "./sideLines";
import SoundToggle from "./SoundToggle";
import TopLines from "./TopLines";
import { useLiveEngine, type Found } from "./useLiveEngine";

const ERRORS: MoveClass[] = ["inaccuracy", "mistake", "miss", "blunder"];
/** A retry counts if it is within this many win-chance points of the best move. */
const RETRY_TOLERANCE = 2;
/** MB for the live search, which runs long enough to fill it. */
const LIVE_MEMORY = 64;

/** How a move stood next to the best one: " Nf3 was better." */
const bestWas = (san: string, kind: MoveClass) =>
  ` ${t(ERRORS.includes(kind) ? "{move} was better." : "{move} was a touch better.", { move: san })}`;

type View = {
  ply: number;
  forward: boolean;
  /** "best" shows the better move, "retry" lets the player look for it, "line" is a side line of their own. */
  mode: "game" | "best" | "retry" | "line";
  selected: Square | null;
  tried: { move: Move; correct: boolean } | null;
  /** In "line" mode, the side move on the board; `ply` is where the game was left. */
  node: number | null;
  /** The last move was dragged into place, so it need not slide there. */
  dropped: boolean;
};

const at = (ply: number, forward = false): View => ({
  ply, forward, mode: "game", selected: null, tried: null, node: null, dropped: false,
});

type Props = {
  game: Game;
  review: Review;
  lines: EngineLine[][];
  depth: number;
  side: Color;
  startPly: number;
  /** The side lines tried so far, and what the engine made of them. */
  tree: SideMove[];
  onTree: (tree: SideMove[]) => void;
  found: Found;
  onFound: Dispatch<SetStateAction<Found>>;
  onBack: () => void;
};

export default function Walkthrough({
  game, review, lines, depth, side, startPly, tree, onTree, found, onFound, onBack,
}: Props) {
  const last = game.moves.length;
  const [view, setView] = useState<View>(() => at(startPly, true));
  const [flipped, setFlipped] = useState(side === "b");
  const [muted, setMuted] = useState(readMuted);
  /** Phones have room for the comment or the best lines, not both. */
  const [linesOpen, setLinesOpen] = useState(false);
  /** Keeps searching whatever is on the board, past the depth of the review. */
  const [live, setLive] = useState(false);
  const [deepest, setDeepest] = useState<Found>({});
  const strip = useRef<HTMLDivElement>(null);
  const heard = useRef<View | null>(null);
  const { ply, mode, tried, node } = view;

  const goTo = useCallback(
    (target: number | ((ply: number) => number)) =>
      setView((v) => {
        const next = Math.min(last, Math.max(0, typeof target === "function" ? target(v.ply) : target));
        return at(next, next === v.ply + 1);
      }),
    [last]
  );

  /** One move on or back. Going back past the start of a side line returns to the game. */
  const stepBy = useCallback(
    (by: 1 | -1) =>
      setView((v) => {
        if (v.mode === "line") {
          const to = by > 0 ? (repliesTo(tree, v.node!)[0]?.id ?? v.node) : pathTo(tree, v.node).at(-2)?.id;
          return to ? { ...v, node: to, forward: by > 0, selected: null, dropped: false } : at(v.ply);
        }
        const next = Math.min(last, Math.max(0, v.ply + by));
        return at(next, next > v.ply);
      }),
    [last, tree]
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
  }, [ply, node, tree]);

  const move = ply > 0 ? game.moves[ply - 1] : null;
  const graded = ply > 0 ? review.moves[ply - 1] : null;
  const score = review.scores[ply];
  const bestMove = move && graded?.bestSan ? new Chess(move.before).move(graded.bestSan) : null;
  const canRetry = graded !== null && bestMove !== null && ERRORS.includes(graded.classification);

  // ── Side lines ──
  const path = pathTo(tree, node);
  const ownMove = path.at(-1)?.move ?? null;
  const overs = useMemo(() => new Map(tree.map(({ move: m }) => [m.after, endOf(m.after)])), [tree]);
  // The position on the board first, then any that were skipped past.
  const answer =
    mode === "best" && bestMove ? bestMove.after : mode === "retry" && tried?.correct ? tried.move.after : null;
  const answerOver = answer ? endOf(answer) : null;
  const wanted = [...(ownMove ? [ownMove.after] : answer && !answerOver ? [answer] : []), ...tree.map((m) => m.move.after)].filter((fen) => !overs.get(fen));
  const { partial, failed } = useLiveEngine(wanted, depth, found, onFound);
  const grades = useMemo(() => {
    const all = new Map<number, ReviewedMove>();
    for (const { id, move: m, parent, root } of tree) {
      const before = parent === null ? lines[root] : found[m.before];
      const reply = found[m.after]?.[0];
      const after = overs.get(m.after) ?? reply?.score;
      if (before?.length && after) all.set(id, gradeMove(m, { before, after, reply }));
    }
    return all;
  }, [tree, overs, lines, found]);
  const linesAt = (fen: string) => found[fen] ?? (partial?.fen === fen ? partial.lines : undefined);
  /** The best evaluation so far; until there is one, that of the move before. */
  const ownScore = (): Score => {
    for (const { move: m } of [...path].reverse()) {
      const known = overs.get(m.after) ?? linesAt(m.after)?.[0]?.score;
      if (known) return known;
    }
    return review.scores[path[0].root];
  };
  const ownTop = ownMove ? linesAt(ownMove.after)?.[0] : undefined;
  const ownBest = ownMove && ownTop ? playUci(ownMove.after, ownTop.pv[0]) : null;

  /** Lines to list below game move `i`: those that replace a move in its row, once the row is full. */
  const linesAfter = (i: number) => {
    const lastMove = i === last - 1;
    if (game.moves[i].color === "w" && !lastMove) return [];
    const roots = [...(game.moves[i].color === "b" && i > 0 ? [i - 1] : []), i, ...(lastMove ? [last] : [])];
    return roots.flatMap((root) => linesFrom(tree, root));
  };
  const selectOwn = (to: SideMove) => setView((v) => ({ ...at(v.mode === "line" && path[0]?.root === to.root ? v.ply : to.root, true), mode: "line", node: to.id }));
  const removeOwn = (gone: SideMove) => {
    if (path.some((m) => m.id === gone.id)) {
      setView((v) => (gone.parent === null ? at(v.ply) : { ...v, node: gone.parent, forward: false, selected: null }));
    }
    onTree(removeMove(tree, gone.id));
  };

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
      if (view.node !== before.node) play(view.forward && ownMove ? soundFor(ownMove, side) : "move");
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
  }, [view, muted, bestMove, ownMove, game, review, last, side]);

  // ── What to show ──
  let board: { fen: string; lastMove: Move | null; kind: MoveClass | null };
  let title: string;
  let text: string;
  let badge: MoveClass | null;
  if (ownMove) {
    const grade = grades.get(node!);
    board = { fen: ownMove.after, lastMove: ownMove, kind: grade?.classification ?? null };
    badge = grade?.classification ?? null;
    title = grade ? t(CLASS_STYLE[grade.classification].verdict, { move: ownMove.san }) : ownMove.san;
    text = grade
      ? `${grade.comment()}${grade.bestSan ? bestWas(grade.bestSan, grade.classification) : ""}${ownBest ? ` ${t("Best reply: {move}.", { move: ownBest.san })}` : ""}`
      : failed
        ? t("The engine stopped, so this move can't be graded. Reload the page to try again.")
        : t("Checking your move…");
  } else if (mode === "retry" && move) {
    board = tried?.correct
      ? { fen: tried.move.after, lastMove: tried.move, kind: "best" }
      : { fen: move.before, lastMove: ply > 1 ? game.moves[ply - 2] : null, kind: null };
    badge = tried?.correct ? "best" : tried ? "mistake" : null;
    title = tried ? t(tried.correct ? "{move} is right" : "{move} isn't it", { move: tried.move.san }) : t("Find a better move");
    text = tried
      ? tried.correct
        ? t("Well spotted. That's what the engine wanted.")
        : t("Try something else, or tap Best to see the answer.")
      : t("{side} to play. Tap a piece, then where it should go.", { side: t(move.color === "w" ? "White" : "Black") });
  } else if (mode === "best" && bestMove) {
    board = { fen: bestMove.after, lastMove: bestMove, kind: "best" };
    badge = "best";
    title = t("{move} is best", { move: bestMove.san });
    text = t("The engine expects {line}", { line: lineToSan(move!.before, lines[ply - 1][0].pv, 6) });
  } else {
    board = { fen: game.positions[ply], lastMove: move, kind: graded?.classification ?? null };
    badge = graded?.classification ?? null;
    title = move && graded ? t(CLASS_STYLE[graded.classification].verdict, { move: move.san }) : t("Starting position");
    text = graded
      ? `${graded.comment()}${bestMove && graded.classification !== "book" ? bestWas(bestMove.san, graded.classification) : ""}`
      : t("Tap Next to step through the game, or move a piece to try your own idea.");
  }

  // ── Going deeper ──
  const isOver = Boolean(ownMove ? overs.get(ownMove.after) : answer ? answerOver : game.overs[ply]);
  const hidden = mode === "retry" && !tried?.correct;
  const liveOn = live && !isOver && !hidden;
  const search = useLiveEngine(liveOn ? [board.fen] : [], LIVE_DEPTH, deepest, setDeepest, LIVE_MEMORY);
  const finished = deepest[board.fen];
  // Stays after the search is stopped, until another position is searched.
  const sofar = search.partial?.fen === board.fen && search.partial.depth > depth ? search.partial : null;
  /** Better than what the review found, once there is such a thing. */
  const deeper = hidden || isOver ? null : finished ? { lines: finished, depth: LIVE_DEPTH } : sofar;
  const shownScore =
    deeper?.lines[0]?.score ?? (ownMove ? ownScore() : mode === "game" ? score : review.scores[ply - 1]);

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
    playOn([choice], dropped);
  };

  const playOn = (moves: Move[], dropped = false) => {
    // As long as the moves are the game's own, just follow the game.
    let same = 0;
    while (mode === "game" && same < moves.length && game.moves[ply + same]?.lan === moves[same].lan) same++;
    if (same === moves.length) return setView({ ...at(ply + same, true), dropped });
    // Carry on from whatever is on the board: the game, the best move or a side line.
    const start =
      mode === "line"
        ? { root: path[0].root, parent: node, moves: [] }
        : mode === "best" && bestMove
          ? { root: ply - 1, parent: null, moves: [bestMove] }
          : mode === "retry" && tried
            ? { root: ply - 1, parent: null, moves: [tried.move] }
            : { root: ply + same, parent: null, moves: [] };
    const added = addMoves(tree, start.root, start.parent, [...start.moves, ...moves.slice(same)]);
    onTree(added.tree);
    setView({ ...at(ply, true), mode: "line", node: added.id, dropped });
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
      active ? "bg-raised text-ink" : "text-muted hover:bg-surface hover:text-ink"
    }`;

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col lg:h-dvh lg:min-h-[36rem] lg:max-w-none">
      <ScreenHeader
        back={
          <button onClick={onBack} aria-label={t("Back to the report")} className="icon-btn">
            <BackIcon />
          </button>
        }
      >
        <SoundToggle muted={muted} onChange={setMuted} />
        <button onClick={() => setFlipped((f) => !f)} aria-label={t("Flip the board")} className="icon-btn">
          <FlipIcon />
        </button>
      </ScreenHeader>

      <div className="game-width game-columns flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:pb-4">
        {/* Comment */}
        <div className="px-3 pb-3 pt-1 short:pb-2 short:pt-0 lg:col-start-2 lg:px-0 lg:pt-[2.875rem]">
          <EvalBar score={shownScore} flipped={flipped} horizontal className={`mb-3 short:mb-2 lg:hidden ${linesOpen ? "hidden" : ""}`} />
          <div aria-live="polite" className={`${linesOpen ? "hidden lg:block" : ""} paper min-h-[7rem] rounded-2xl px-4 py-3 short:min-h-[5.25rem] short:py-2 lg:min-h-[6.5rem]`}>
            <div className="flex items-center gap-2">
              {badge && <MoveBadge kind={badge} className="h-7 w-7" />}
              <p className="text-lg font-extrabold leading-tight">{title}</p>
              <span className="ml-auto rounded-md bg-slate-200 px-2 py-0.5 text-sm font-extrabold tabular-nums">
                {formatScore(shownScore)}
              </span>
            </div>
            <p className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-600">{text}</p>
          </div>
          <TopLines
            key={board.fen}
            fen={board.fen}
            lines={deeper?.lines ?? (ownMove || answer ? linesAt(board.fen) : lines[ply])}
            depth={deeper?.depth ?? (partial?.fen === board.fen && !found[board.fen] ? partial.depth : depth)}
            live={{ on: liveOn, done: Boolean(finished), failed: liveOn && search.failed }}
            onLive={setLive}
            note={
              hidden
                ? t("Hidden while you look for a better move.")
                : isOver
                  ? t("The game is over.")
                  : failed && (ownMove || answer) && !linesAt(board.fen)
                    ? t("The engine stopped. Reload the page to try again.")
                    : null
            }
            onPlay={playOn}
            className={`lg:mt-3 lg:block ${linesOpen ? "" : "hidden"}`}
          />
        </div>

        {/* Board. Sized by svh, which stays the same while the browser's bars come and go. */}
        <BoardFrame
          game={game}
          fen={board.fen}
          flipped={flipped}
          score={shownScore}
          className="mx-auto my-auto w-full max-w-[calc(100svh-21.5rem)] short:max-w-[calc(100svh-19rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:my-0 lg:max-w-none"
        >
          <Board
            fen={board.fen}
            flipped={flipped}
            label={t("Board: {position}", { position: mode === "game" ? moveLabel(game, ply) : title })}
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

          <div className="flex items-center px-1 py-1 lg:min-h-0 lg:flex-1 lg:items-stretch lg:px-0 lg:py-0">
            <button onClick={() => stepBy(-1)} disabled={!ownMove && ply === 0} aria-label={t("Previous move")} className="icon-btn lg:hidden">
              <LeftIcon />
            </button>
            <div
              ref={strip}
              className="no-scrollbar relative flex min-w-0 flex-1 items-center overflow-x-auto overscroll-x-contain lg:grid lg:auto-rows-min lg:grid-cols-[2.5rem_1fr_1fr] lg:content-start lg:overflow-y-auto lg:rounded-xl lg:bg-surface lg:p-3"
            >
              {game.moves.map((m, i) => {
                const kind = review.moves[i].classification;
                const number = m.before.split(" ")[5];
                const current = !ownMove && ply === i + 1;
                return (
                  <span key={i} className="contents">
                    {(m.color === "w" || i === 0) && (
                      <span className="shrink-0 pl-2 pr-0.5 text-sm font-bold tabular-nums text-muted lg:pl-0">{number}.</span>
                    )}
                    {m.color === "b" && i === 0 && <span className="px-2 text-muted">…</span>}
                    <button
                      onClick={() => goTo(i + 1)}
                      aria-current={current ? "step" : undefined}
                      aria-label={`${moveLabel(game, i + 1)}, ${t(CLASS_STYLE[kind].label)}`}
                      className={`flex min-h-[2.75rem] shrink-0 items-center gap-1.5 rounded-lg px-2 font-bold lg:min-h-[2rem] ${
                        current ? "bg-raised text-ink" : "text-muted hover:bg-raised/60"
                      }`}
                    >
                      <MoveBadge kind={kind} className="h-4 w-4" />
                      {m.san}
                    </button>
                    {linesAfter(i).map((start) => (
                      <SideLine
                        key={start.id}
                        tree={tree}
                        start={start}
                        grades={grades}
                        current={node}
                        onSelect={selectOwn}
                        onRemove={removeOwn}
                      />
                    ))}
                  </span>
                );
              })}
            </div>
            <button onClick={() => stepBy(1)} disabled={ownMove ? repliesTo(tree, node!).length === 0 : ply === last} aria-label={t("Next move")} className="icon-btn lg:hidden">
              <RightIcon />
            </button>
          </div>

          <div className="safe-bottom sticky bottom-0 z-20 flex items-stretch gap-2 bg-canvas px-3 pt-1 lg:static lg:px-0 lg:pb-0 lg:pt-0">
            <button onClick={() => stepBy(-1)} disabled={!ownMove && ply === 0} className={`${toolCls(false)} !hidden lg:!flex`}>
              <LeftIcon />
              {t("Previous")}
            </button>
            {ownMove ? (
              <button onClick={() => ownBest && playMove(ownBest)} disabled={!ownBest} className={toolCls(false)}>
                <BestIcon />
                {t("Play best")}
              </button>
            ) : (
              <button onClick={() => toggle("best")} disabled={!bestMove} aria-pressed={mode === "best"} className={toolCls(mode === "best")}>
                <BestIcon />
                {t("Best")}
              </button>
            )}
            <button onClick={() => toggle("retry")} disabled={Boolean(ownMove) || !canRetry} aria-pressed={mode === "retry"} className={toolCls(mode === "retry")}>
              <RetryIcon />
              {t("Retry")}
            </button>
            <button onClick={() => setLinesOpen((o) => !o)} aria-pressed={linesOpen} className={`${toolCls(linesOpen)} lg:!hidden`}>
              <LinesIcon />
              {t("Lines")}
            </button>
            <button
              onClick={() => (ownMove ? goTo(ply) : ply === last ? onBack() : stepBy(1))}
              className="btn-primary flex-[2] whitespace-nowrap !px-3"
            >
              {t(ownMove ? "Back to game" : ply === last ? "Finish" : "Next")}
            </button>
          </div>
          <p className="hidden text-center text-xs text-muted lg:block">
            {t("Move any piece to try your own line. ← and → to step, F to flip")}
          </p>
        </div>
      </div>
    </div>
  );
}
