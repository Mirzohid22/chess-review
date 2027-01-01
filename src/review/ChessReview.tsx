"use client";

import { useState } from "react";
import type { Color } from "chess.js";
import { parseGame, type Game } from "./analysis";
import GamePicker from "./GamePicker";
import GameReview from "./GameReview";

const DEPTHS = [
  { label: "Quick", depth: 12 },
  { label: "Standard", depth: 16 },
  { label: "Deep", depth: 20 },
];

export default function ChessReview() {
  const [depth, setDepth] = useState(16);
  const [current, setCurrent] = useState<{ game: Game; side: Color } | null>(null);

  const open = (pgn: string, side: Color): string | null => {
    try {
      setCurrent({ game: parseGame(pgn), side });
      window.scrollTo({ top: 0 });
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "That game could not be opened.";
    }
  };

  return (
    <div className="px-4 py-4 md:py-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-tight">Chess Game Review</h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Every move graded by Stockfish, running in your browser.
            </p>
          </div>
          <div role="group" aria-label="Analysis depth" className="flex gap-1.5">
            {DEPTHS.map((d) => (
              <button
                key={d.depth}
                onClick={() => setDepth(d.depth)}
                aria-pressed={depth === d.depth}
                title={`Search depth ${d.depth}`}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  depth === d.depth
                    ? "bg-indigo-600 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Kept mounted so going back returns to the same list of games. */}
        <div hidden={current !== null}>
          <GamePicker onPick={open} />
        </div>
        {current && (
          <GameReview game={current.game} side={current.side} depth={depth} onExit={() => setCurrent(null)} />
        )}

        <p className="text-xs text-slate-500 mt-6">
          Grades are this tool&apos;s own estimate and can differ from Chess.com&apos;s. Performance is a rough guess from one game&apos;s
          accuracy and can be off by several hundred points. Not affiliated with Chess.com.
          Engine:{" "}
          <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer" className="underline">
            Stockfish.js
          </a>{" "}
          (GPL-3.0). Pieces by Colin M.L. Burnett. Openings from Lichess. Flags from flag-icons.
        </p>
      </div>
    </div>
  );
}
