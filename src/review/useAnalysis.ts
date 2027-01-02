"use client";

import { useCallback, useEffect, useState } from "react";
import { reviewGame, type Game, type OpeningBook, type Review } from "./analysis";
import { analysePositions, type EngineLine } from "./engine";
import { t } from "./i18n";

// A missing book only costs the "Book" labels, so it must not fail the review.
async function loadBook(): Promise<OpeningBook> {
  try {
    const res = await fetch("/chess/openings.json");
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

export type Analysis = {
  lines: EngineLine[][];
  review: Review | null;
  error: string | null;
  /** 0–1 */
  progress: number;
  /** A rough guess, or null while it is too early for one. */
  secondsLeft: number | null;
  retry: () => void;
};

/** Analyses a game once; mount a fresh component to analyse another. */
export function useAnalysis(game: Game, depth: number): Analysis {
  const [lines, setLines] = useState<EngineLine[][]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const results: EngineLine[][] = game.positions.map(() => []);
    const fens = game.positions.map((fen, i) => (game.overs[i] ? null : fen));
    const total = fens.filter(Boolean).length;
    // Timed from the first result, so that loading the engine doesn't count, and
    // not told at once: openings are quick, which would promise too much.
    let done = 0;
    let first = 0;
    Promise.all([
      loadBook(),
      analysePositions(fens, depth, signal, (i, found) => {
        if (signal.aborted) return;
        results[i] = found;
        setLines([...results]);
        const now = performance.now();
        if (++done === 1) first = now;
        else if (done >= total / 4 && now - first > 2000) setSecondsLeft((((now - first) / (done - 1)) * (total - done)) / 1000);
      }),
    ])
      .then(([book]) => {
        if (!signal.aborted) setReview(reviewGame(game, results, book));
      })
      .catch((e) => {
        if (!signal.aborted) setError(e instanceof Error ? e.message : t("The analysis failed."));
      });
    return () => controller.abort();
  }, [game, depth, attempt]);

  const retry = useCallback(() => {
    setLines([]);
    setSecondsLeft(null);
    setError(null);
    setAttempt((a) => a + 1);
  }, []);

  const total = game.overs.filter((over) => !over).length;
  const done = lines.filter((l) => l.length > 0).length;
  return { lines, review, error, progress: done / total, secondsLeft, retry };
}
