"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Color } from "chess.js";
import {
  formatScore,
  lineToSan,
  PHASES,
  reviewGame,
  type Game,
  type OpeningBook,
  type Review,
} from "./analysis";
import Board from "./Board";
import { analysePositions, type EngineLine } from "./engine";
import EvalBar from "./EvalBar";
import EvalGraph from "./EvalGraph";
import Flag from "./Flag";
import MoveBadge, { CLASS_ORDER, CLASS_STYLE } from "./MoveBadge";

const cardCls = "bg-white border border-slate-200 rounded-xl p-4";
const navCls =
  "flex-1 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 disabled:opacity-40 transition-colors";

// A missing book only costs the "Book" labels, so it must not fail the review.
async function loadBook(): Promise<OpeningBook> {
  try {
    const res = await fetch("/chess/openings.json");
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

type Props = { game: Game; depth: number; side: Color; onExit: () => void };

export default function GameReview({ game, depth, side, onExit }: Props) {
  const [lines, setLines] = useState<EngineLine[][]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState({ ply: 0, forward: false, showBest: false });
  const [flipped, setFlipped] = useState(side === "b");
  const moveList = useRef<HTMLDivElement>(null);

  const last = game.moves.length;
  const { ply, showBest } = view;

  const goTo = useCallback(
    (target: number | ((ply: number) => number)) =>
      setView((v) => {
        const next = Math.min(last, Math.max(0, typeof target === "function" ? target(v.ply) : target));
        return { ply: next, forward: next === v.ply + 1, showBest: false };
      }),
    [last]
  );

  // ── Analysis ──
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const results: EngineLine[][] = game.positions.map(() => []);
    // A new run must drop the old results but keep the current move in view.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines([]);
    setReview(null);
    setError(null);

    const fens = game.positions.map((fen, i) => (game.overs[i] ? null : fen));
    Promise.all([
      loadBook(),
      analysePositions(fens, depth, signal, (i, found) => {
        if (signal.aborted) return;
        results[i] = found;
        setLines([...results]);
      }),
    ])
      .then(([book]) => {
        if (!signal.aborted) setReview(reviewGame(game, results, book));
      })
      .catch((e) => {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "The analysis failed.");
      });
    return () => controller.abort();
  }, [game, depth, attempt]);

  // ── Keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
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

  // Keep the current move visible without scrolling the page itself.
  useEffect(() => {
    const list = moveList.current;
    const item = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list) return;
    list.scrollTop = item ? item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2 : 0;
  }, [ply, review]);

  // ── Current position ──
  const move = ply > 0 ? game.moves[ply - 1] : null;
  const graded = ply > 0 && review ? review.moves[ply - 1] : null;
  const score = game.overs[ply] ?? lines[ply]?.[0]?.score ?? null;
  const fen = game.positions[ply];

  const bestMove = useMemo(
    () => (showBest && move && graded?.bestSan ? new Chess(move.before).move(graded.bestSan) : null),
    [showBest, move, graded]
  );
  const shown = bestMove ?? move;

  const describe = (p: number) => {
    if (p === 0) return "Starting position";
    const m = game.moves[p - 1];
    return `${m.before.split(" ")[5]}${m.color === "w" ? "." : "…"} ${m.san}`;
  };

  const total = game.overs.filter((o) => !o).length;
  const done = lines.filter((l) => l.length > 0).length;

  // Pairs of half-moves; a game set up from a position may start with Black.
  const offset = game.moves[0].color === "b" ? 1 : 0;
  const firstNumber = Number(game.moves[0].before.split(" ")[5]);
  const rows = Array.from({ length: Math.ceil((last + offset) / 2) }, (_, i) => [
    i * 2 + 1 - offset,
    i * 2 + 2 - offset,
  ]);

  const playerBar = (color: Color) => {
    const player = color === "w" ? game.white : game.black;
    return (
      <div className="flex items-center gap-2 py-2 pl-9 text-sm">
        <span
          className={`w-3.5 h-3.5 rounded-sm border border-slate-400 shrink-0 ${color === "w" ? "bg-white" : "bg-slate-800"}`}
        />
        <span className="font-semibold text-slate-900 truncate">{player.name}</span>
        {player.rating && <span className="text-slate-500">({player.rating})</span>}
        {game.link && <Flag key={player.name} username={player.name} />}
      </div>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-sm">
        <button onClick={onExit} className="font-semibold text-indigo-600 hover:underline">
          ← Choose another game
        </button>
        <p className="text-slate-500">
          {game.result !== "*" && <span className="font-semibold text-slate-700">{game.result}</span>}
          {game.date && ` · ${game.date.replace(/\.\?\?/g, "").replace(/\./g, "-")}`}
          {game.link && (
            <>
              {" · "}
              <a href={game.link} target="_blank" rel="noreferrer" className="hover:underline">
                View on Chess.com
              </a>
            </>
          )}
        </p>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)] gap-5 items-start">
        {/* ── Board ── */}
        <div>
          {playerBar(flipped ? "w" : "b")}
          <div className="flex gap-2">
            <EvalBar score={score} flipped={flipped} />
            <div className="flex-1 min-w-0">
              <Board
                fen={shown && bestMove ? bestMove.after : fen}
                flipped={flipped}
                label={bestMove ? `Board after the better move ${bestMove.san}` : `Board: ${describe(ply)}`}
                lastMove={shown}
                kind={bestMove ? "best" : graded?.classification ?? null}
                animate={view.forward || showBest}
              />
            </div>
          </div>
          {playerBar(flipped ? "b" : "w")}

          <div className="flex gap-2 pl-9">
            <button className={navCls} disabled={ply === 0} onClick={() => goTo(0)} aria-label="First position">«</button>
            <button className={navCls} disabled={ply === 0} onClick={() => goTo((p) => p - 1)} aria-label="Previous move">‹</button>
            <button className={navCls} disabled={ply === last} onClick={() => goTo((p) => p + 1)} aria-label="Next move">›</button>
            <button className={navCls} disabled={ply === last} onClick={() => goTo(last)} aria-label="Last position">»</button>
            <button className={`${navCls} text-sm`} onClick={() => setFlipped((f) => !f)}>Flip</button>
          </div>
          <p className="hidden lg:block text-xs text-slate-500 mt-2 pl-9">
            Arrow keys step through the game · F flips the board
          </p>
        </div>

        {/* ── Report ── */}
        <div className="flex flex-col gap-3 min-w-0">
          {error ? (
            <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
              <p className="mb-2">{error}</p>
              <button onClick={() => setAttempt((a) => a + 1)} className="font-semibold underline">Try again</button>
            </div>
          ) : !review ? (
            <div className={cardCls}>
              <div className="flex justify-between text-sm mb-2">
                <span className="font-semibold text-slate-900">
                  {done === 0 ? "Starting the engine…" : "Reviewing the game…"}
                </span>
                <span className="text-slate-500 tabular-nums">{done} / {total}</span>
              </div>
              <div
                role="progressbar"
                aria-label="Analysis progress"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
                className="h-2 rounded-full bg-slate-100 overflow-hidden"
              >
                <div className="h-full bg-indigo-500 transition-[width]" style={{ width: `${(done / total) * 100}%` }} />
              </div>
            </div>
          ) : (
            <EvalGraph review={review} ply={ply} onSelect={goTo} describe={describe} />
          )}

          {/* Current move */}
          <div className={`${cardCls} min-h-[8.5rem]`}>
            <div className="flex items-center gap-2 mb-1">
              {graded && <MoveBadge kind={graded.classification} className="w-6 h-6" />}
              <p className="font-bold text-slate-900">
                {describe(ply)}
                {graded && (
                  <span className="font-semibold text-slate-500"> · {CLASS_STYLE[graded.classification].label}</span>
                )}
              </p>
              {score && (
                <span className="ml-auto text-sm font-mono font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                  {formatScore(score)}
                </span>
              )}
            </div>
            {graded && <p className="text-sm text-slate-600">{graded.comment}</p>}
            {ply === 0 && review && (
              <p className="text-sm text-slate-600">
                {review.opening ? `Opening: ${review.opening}. ` : ""}Step through the moves to see how each one was graded.
              </p>
            )}
            {graded?.bestSan && graded.classification !== "book" && (
              <p className="text-sm text-slate-600 mt-1">
                Best was <span className="font-semibold text-slate-900">{graded.bestSan}</span>.{" "}
                <button
                  onClick={() => setView((v) => ({ ...v, forward: false, showBest: !v.showBest }))}
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  {showBest ? "Back to the game" : "Show on board"}
                </button>
              </p>
            )}
            {lines[ply]?.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                <p className="text-xs font-semibold text-slate-500">Engine&apos;s next moves</p>
                {lines[ply].map((line, i) => (
                  <p key={i} className="flex gap-2 text-xs text-slate-600">
                    <span className="font-mono font-semibold text-slate-700 w-12 shrink-0">{formatScore(line.score)}</span>
                    <span className="truncate">{lineToSan(fen, line.pv)}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3 items-start">
            {/* Moves */}
            <div className={cardCls}>
              <h2 className="text-sm font-bold text-slate-900 mb-2">Moves</h2>
              <div ref={moveList} className="relative max-h-72 overflow-y-auto text-sm">
                {rows.map((pair, i) => (
                  <div key={i} className="grid grid-cols-[2rem_1fr_1fr] items-center">
                    <span className="text-slate-400 tabular-nums">{firstNumber + i}.</span>
                    {pair.map((p) =>
                      p < 1 || p > last ? (
                        <span key={p} className="px-1.5">{p < 1 ? "…" : ""}</span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => goTo(p)}
                          aria-current={p === ply ? "step" : undefined}
                          title={review ? CLASS_STYLE[review.moves[p - 1].classification].label : undefined}
                          className={`flex items-center gap-1.5 px-1.5 py-1 rounded text-left font-medium ${
                            p === ply ? "bg-indigo-100 text-indigo-900" : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {review && <MoveBadge kind={review.moves[p - 1].classification} className="w-4 h-4" />}
                          {game.moves[p - 1].san}
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            {review && (
              <div className={cardCls}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500">
                      <th className="text-left font-bold text-sm text-slate-900 pb-2">Summary</th>
                      <th className="font-semibold pb-2 w-14">White</th>
                      <th className="font-semibold pb-2 w-14">Black</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <th className="text-left font-medium text-slate-700 pb-2">Accuracy</th>
                      {(["w", "b"] as const).map((c) => (
                        <td key={c} className="text-center text-lg font-bold text-slate-900 tabular-nums pb-2">
                          {review.accuracy[c]?.toFixed(1) ?? "–"}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <th className="text-left font-medium text-slate-700 py-2">
                        Performance
                        <span className="block text-xs font-normal text-slate-500">Estimated Elo</span>
                      </th>
                      {(["w", "b"] as const).map((c) => (
                        <td key={c} className="text-center text-lg font-bold text-slate-900 tabular-nums py-2">
                          {review.performance[c] ?? "–"}
                        </td>
                      ))}
                    </tr>
                    {CLASS_ORDER.map((kind) => {
                      const count = (c: Color) =>
                        review.moves.filter((m, i) => m.classification === kind && game.moves[i].color === c).length;
                      return (
                        <tr key={kind}>
                          <th className="text-left font-normal text-slate-700 py-[3px]">
                            <span className="flex items-center gap-2">
                              <MoveBadge kind={kind} className="w-4 h-4" />
                              {CLASS_STYLE[kind].label}
                            </span>
                          </th>
                          {(["w", "b"] as const).map((c) => (
                            <td
                              key={c}
                              className={`text-center tabular-nums ${count(c) ? "font-semibold text-slate-900" : "text-slate-400"}`}
                            >
                              {count(c)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                    {PHASES.map((phase, i) => (
                      <tr key={phase} className={i === 0 ? "border-t border-slate-100" : ""}>
                        <th className={`text-left font-normal text-slate-700 capitalize py-[3px] ${i === 0 ? "pt-2" : ""}`}>
                          {phase}
                        </th>
                        {(["w", "b"] as const).map((c) => (
                          <td
                            key={c}
                            className={`text-center font-semibold text-slate-900 tabular-nums ${i === 0 ? "pt-2" : ""}`}
                          >
                            {review.phases[phase][c]?.toFixed(0) ?? "–"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
