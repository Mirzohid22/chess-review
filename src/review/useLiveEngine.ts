"use client";

import { useEffect, useRef, useState } from "react";
import { startWorker, type EngineLine } from "./engine";

/** `done` is false while the engine is still looking deeper. */
export type Found = { lines: EngineLine[]; done: boolean };

/**
 * Analyses positions as they come up, the first unfinished one in `wanted`
 * first. The engine only loads once there is something to ask it.
 */
export function useLiveEngine(wanted: string[], depth: number) {
  const [found, setFound] = useState<Record<string, Found>>({});
  const [failed, setFailed] = useState(false);
  const engine = useRef<{ worker: ReturnType<typeof startWorker>; last: Promise<void> } | null>(null);
  const next = failed ? undefined : wanted.find((fen) => !found[fen]?.done);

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
      const worker = startWorker();
      engine.current = { worker, last: worker.ready };
    }
    const { worker, last } = engine.current;
    const keep = (lines: EngineLine[], done: boolean) => {
      if (current) setFound((all) => ({ ...all, [next]: { lines, done } }));
    };
    // One search at a time: an interrupted one still has to report back first.
    engine.current.last = last.then(async () => {
      if (!current) return;
      searching = true;
      const lines = await worker.analyse(next, depth, (partial) => keep(partial, false));
      searching = false;
      keep(lines, true);
    });
    engine.current.last.catch(() => {
      if (current) setFailed(true);
    });
    return () => {
      current = false;
      if (searching) worker.interrupt();
    };
  }, [next, depth]);

  return { found, failed };
}
