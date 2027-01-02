import type { Color } from "chess.js";
import { t } from "./i18n";

// Runs Stockfish (WASM) in the visitor's browser. Several single-threaded
// workers share one queue of positions, which needs no cross-origin isolation.

const ENGINE_URL = "/chess/engine/stockfish-19-lite-single.js";
const STARTUP_TIMEOUT_MS = 60_000;
/** How many continuations to find for each position. The third costs about a fifth more time. */
export const LINE_COUNT = 3;

/** Where a live search of a single position ends: about a minute on a laptop. */
export const LIVE_DEPTH = 30;

/** Always from White's point of view. `over` is a finished game. */
export type Score =
  | { kind: "cp"; value: number }
  | { kind: "mate"; value: number }
  | { kind: "over"; winner: Color | null };

/** One candidate continuation; `pv` holds UCI moves. */
export type EngineLine = { score: Score; pv: string[] };

export function parseInfo(
  text: string,
  turn: Color
): { rank: number; line: EngineLine } | null {
  // Bound scores are provisional results from inside a search iteration.
  if (!text.startsWith("info ") || / (lower|upper)bound /.test(text)) return null;
  const score = text.match(/ score (cp|mate) (-?\d+)/);
  const pv = text.match(/ pv (.+)$/);
  if (!score || !pv) return null;
  const sign = turn === "w" ? 1 : -1;
  return {
    rank: Number(text.match(/ multipv (\d+)/)?.[1] ?? 1),
    line: {
      score: { kind: score[1] as "cp" | "mate", value: Number(score[2]) * sign },
      pv: pv[1].trim().split(" "),
    },
  };
}

/** Shallower results than this swing too much to be worth showing. */
const FIRST_SHOWN_DEPTH = 8;

type EngineWorker = {
  ready: Promise<void>;
  /** One at a time. `onUpdate` gets the results so far, and the depth all of them have reached. */
  analyse: (fen: string, depth: number, onUpdate?: (lines: EngineLine[], depth: number) => void) => Promise<EngineLine[]>;
  /** Ends the current search early; it still resolves with what it has. */
  interrupt: () => void;
  stop: () => void;
};

/** `memory` is in MB. More only pays off in long searches. */
export function startWorker(memory = 16): EngineWorker {
  const worker = new Worker(ENGINE_URL);
  let onText: (text: string) => void = () => {};
  let fail: (error: Error) => void = () => {};
  worker.onmessage = (event) => {
    if (typeof event.data === "string") onText(event.data);
  };
  worker.onerror = () => fail(new Error(t("The chess engine could not start in this browser.")));

  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(t("The chess engine took too long to load."))),
      STARTUP_TIMEOUT_MS
    );
    fail = (error) => {
      clearTimeout(timer);
      reject(error);
    };
    onText = (text) => {
      if (text === "readyok") {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.postMessage("uci");
    worker.postMessage(`setoption name Hash value ${memory}`);
    worker.postMessage(`setoption name MultiPV value ${LINE_COUNT}`);
    worker.postMessage("isready");
  });

  const analyse: EngineWorker["analyse"] = (fen, depth, onUpdate) =>
    new Promise<EngineLine[]>((resolve, reject) => {
      const turn = fen.split(" ")[1] as Color;
      const lines: EngineLine[] = [];
      const depths: number[] = [];
      fail = reject;
      onText = (text) => {
        const info = parseInfo(text, turn);
        if (info) {
          lines[info.rank - 1] = info.line;
          depths[info.rank - 1] = Number(text.match(/ depth (\d+)/)?.[1]);
          const reached = Math.min(...depths.filter(Boolean));
          if (onUpdate && reached >= FIRST_SHOWN_DEPTH) onUpdate(lines.filter(Boolean), reached);
        } else if (text.startsWith("bestmove")) resolve(lines.filter(Boolean));
      };
      // Forget earlier positions. Which worker saw what depends on timing, and
      // would otherwise give the same game slightly different grades each time.
      worker.postMessage("ucinewgame");
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${depth}`);
    });

  return { ready, analyse, interrupt: () => worker.postMessage("stop"), stop: () => worker.terminate() };
}

/**
 * Analyses every non-null FEN, reporting each as it finishes. Rejects on engine
 * failure; after an abort the promise never settles, so callers can ignore it.
 */
export async function analysePositions(
  fens: (string | null)[],
  depth: number,
  signal: AbortSignal,
  onResult: (index: number, lines: EngineLine[]) => void
): Promise<void> {
  const queue = fens.map((_, i) => i).filter((i) => fens[i] !== null);
  const cores = navigator.hardwareConcurrency || 2;
  const size = Math.max(1, Math.min(4, Math.floor(cores / 2), queue.length));
  const workers = Array.from({ length: size }, () => startWorker());
  const stopAll = () => workers.forEach((w) => w.stop());
  signal.addEventListener("abort", stopAll);

  try {
    await Promise.all(
      workers.map(async (worker) => {
        await worker.ready;
        for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
          onResult(i, await worker.analyse(fens[i]!, depth));
        }
      })
    );
  } finally {
    signal.removeEventListener("abort", stopAll);
    stopAll();
  }
}
