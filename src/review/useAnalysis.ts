"use client";

import { useCallback, useEffect, useState } from "react";
import { reviewGame, type Game, type OpeningBook, type Review } from "./analysis";
import { analysePositions, type EngineLine } from "./engine";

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
  retry: () => void;
};

/** Analyses a game once; mount a fresh component to analyse another. */
export function useAnalysis(game: Game, depth: number): Analysis {
  const [lines, setLines] = useState<EngineLine[][]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const results: EngineLine[][] = game.positions.map(() => []);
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

  const retry = useCallback(() => {
    setLines([]);
    setError(null);
    setAttempt((a) => a + 1);
  }, []);

  const total = game.overs.filter((over) => !over).length;
  const done = lines.filter((l) => l.length > 0).length;
  return { lines, review, error, progress: done / total, retry };
}
