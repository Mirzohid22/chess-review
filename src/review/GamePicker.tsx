"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Flag from "./Flag";
import { fetchGames, fetchMonths, type GameSummary } from "./chesscom";

const STORAGE_KEY = "chess-review:username";

const SAMPLE_PGN = `[Event "Paris Opera"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const OUTCOME_STYLE = {
  Won: "bg-emerald-50 text-emerald-700",
  Lost: "bg-red-50 text-red-700",
  Drew: "bg-slate-100 text-slate-600",
};

const cardCls = "bg-white border border-slate-200 rounded-xl p-5";
const buttonCls =
  "px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors";
const fieldCls =
  "w-full border border-slate-200 rounded-lg px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400";

type Props = {
  /** Opens a PGN; returns a message if it cannot be read. */
  onPick: (pgn: string, side: "w" | "b") => string | null;
};

export default function GamePicker({ onPick }: Props) {
  const [input, setInput] = useState("");
  const [player, setPlayer] = useState("");
  const [games, setGames] = useState<GameSummary[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const run = useCallback(async (task: (signal: AbortSignal) => Promise<void>) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      await task(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  const loadPlayer = useCallback(
    (name: string) =>
      run(async (signal) => {
        setPlayer(name);
        setGames([]);
        setMonths([]);
        const found = await fetchMonths(name, signal);
        const first = found.length > 0 ? await fetchGames(found[0], name, signal) : [];
        if (signal.aborted) return;
        localStorage.setItem(STORAGE_KEY, name);
        setGames(first);
        setMonths(found.slice(1));
      }),
    [run]
  );

  const loadOlder = () =>
    run(async (signal) => {
      const older = await fetchGames(months[0], player, signal);
      if (signal.aborted) return;
      setGames((g) => [...g, ...older]);
      setMonths((m) => m.slice(1));
    });

  useEffect(() => {
    // Returning visitors pick up where they left off.
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      // Storage is only readable after hydration, so this cannot be initial state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInput(saved);
      loadPlayer(saved);
    }
    return () => request.current?.abort();
  }, [loadPlayer]);

  return (
    <div className="grid lg:grid-cols-[3fr_2fr] gap-4 items-start">
      <section className={cardCls}>
        <h2 className="font-bold text-slate-900 mb-3">Pick a Chess.com game</h2>
        <form
          className="flex gap-2 mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) loadPlayer(input.trim());
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Chess.com username"
            placeholder="Chess.com username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={fieldCls}
          />
          <button type="submit" disabled={!input.trim()} className={`${buttonCls} shrink-0`}>
            Find games
          </button>
        </form>

        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2 mb-3">{error}</p>}

        {games.length > 0 && (
          <ul className="max-h-[26rem] overflow-y-auto divide-y divide-slate-100 -mx-2">
            {games.map((game) => (
              <li key={game.id}>
                <button
                  onClick={() => setError(onPick(game.pgn, game.color))}
                  className="w-full flex items-center gap-3 px-2 py-2.5 text-left rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <span
                    title={game.color === "w" ? "Played White" : "Played Black"}
                    className={`w-3.5 h-3.5 rounded-sm border border-slate-400 shrink-0 ${
                      game.color === "w" ? "bg-white" : "bg-slate-800"
                    }`}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                      <span className="truncate">{game.opponent}</span>
                      <span className="font-normal text-slate-500">({game.opponentRating})</span>
                      <Flag username={game.opponent} />
                    </span>
                    <span className="block text-xs text-slate-500 capitalize">
                      {game.timeClass} ·{" "}
                      {new Date(game.endTime * 1000).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${OUTCOME_STYLE[game.outcome]}`}>
                    {game.outcome}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {loading ? (
          <p role="status" className="text-sm text-slate-500 py-3 text-center">Loading games…</p>
        ) : months.length > 0 ? (
          <button
            onClick={loadOlder}
            className="w-full mt-2 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
          >
            Load an earlier month
          </button>
        ) : (
          games.length === 0 && !error && (
            <p className="text-sm text-slate-500 py-3 text-center">{player ? `${player} has no standard games to review.` : "Enter a username to see recent games."}</p>
          )
        )}
      </section>

      <section className={cardCls}>
        <h2 className="font-bold text-slate-900 mb-3">Or paste a PGN</h2>
        <textarea
          value={pgn}
          onChange={(e) => {
            setPgn(e.target.value);
            setPgnError(null);
          }}
          rows={9}
          aria-label="PGN"
          placeholder="1. e4 e5 2. Nf3 Nc6 …"
          spellCheck={false}
          className={`${fieldCls} font-mono resize-y`}
        />
        {pgnError && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2 mt-2">{pgnError}</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          <button disabled={!pgn.trim()} onClick={() => setPgnError(onPick(pgn, "w"))} className={buttonCls}>
            Review game
          </button>
          <button
            onClick={() => {
              setPgn(SAMPLE_PGN);
              setPgnError(null);
            }}
            className="px-4 py-2 rounded-lg text-sm font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
          >
            Use a famous game
          </button>
        </div>
      </section>
    </div>
  );
}
