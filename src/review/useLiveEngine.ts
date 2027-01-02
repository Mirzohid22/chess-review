"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { startWorker, type EngineLine } from "./engine";

/** Finished results by FEN. */
export type Found = Record<string, EngineLine[]>;

/**
 * Analyses positions as they come up, the first unfinished one in `wanted`
 * first. The engine only loads once there is something to ask it. The caller
 * keeps the results, so they can outlive the screen that asked.
 */
export function useLiveEngine(
  wanted: string[],
  depth: number,
  found: Found,
  setFound: Dispatch<SetStateAction<Found>>,
  memory?: number
) {
  /** What the engine thinks so far of the position it is working on. */
  const [partial, setPartial] = useState<{ fen: string; lines: EngineLine[]; depth: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const engine = useRef<{ worker: ReturnType<typeof startWorker>; last: Promise<void> } | null>(null);
  const next = failed ? undefined : wanted.find((fen) => !found[fen]);

  useEffect(
    () => () => {
      engine.current?.worker.stop();
      engine.current = null;
    },
    []
  );

  useEffect(() => {
    if (!next) return;
    let current = true;
    let searching = false;
    if (!engine.current) {
      const worker = startWorker(memory);
      engine.current = { worker, last: worker.ready };
    }
    const { worker, last } = engine.current;
    // One search at a time: an interrupted one still has to report back first.
    engine.current.last = last.then(async () => {
      if (!current) return;
      searching = true;
      const lines = await worker.analyse(next, depth, (sofar, reached) => {
        if (!current) return;
        // A search that was stopped and started again first has to catch up with itself.
        setPartial((p) => (p?.fen === next && p.depth > reached ? p : { fen: next, lines: sofar, depth: reached }));
      });
      searching = false;
      if (current) setFound((all) => ({ ...all, [next]: lines }));
    });
    engine.current.last.catch(() => {
      if (current) setFailed(true);
    });
    return () => {
      current = false;
      if (searching) worker.interrupt();
    };
  }, [next, depth, setFound, memory]);

  return { partial, failed };
}
