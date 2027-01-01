"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Color } from "chess.js";
import { parseGame, type Game } from "./analysis";
import GamePicker from "./GamePicker";
import GameReview from "./GameReview";

type Screen = "home" | "report" | "walk";
type Current = { id: string | null; game: Game; side: Color };

const ACCURACY_KEY = "chess-review:accuracy";

function readAccuracies(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(ACCURACY_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export default function ChessReview() {
  const [depth, setDepth] = useState(16);
  const [screen, setScreen] = useState<Screen>("home");
  const [current, setCurrent] = useState<Current | null>(null);
  const [accuracies, setAccuracies] = useState<Record<string, number>>({});
  const homeScroll = useRef(0);

  // Screens are history entries, so the phone's back gesture steps through them.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setScreen((e.state?.screen as Screen | undefined) ?? "home");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    // Storage is only readable after hydration, so this cannot be initial state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAccuracies(readAccuracies());
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, screen === "home" ? homeScroll.current : 0);
  }, [screen]);

  const show = (next: Screen) => {
    window.history.pushState({ screen: next }, "");
    setScreen(next);
  };

  const open = (pgn: string, side: Color, id: string | null): string | null => {
    try {
      const game = parseGame(pgn);
      homeScroll.current = window.scrollY;
      setCurrent({ id, game, side });
      show("report");
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "That game could not be opened.";
    }
  };

  const id = current?.id ?? null;
  const saveAccuracy = useCallback(
    (accuracy: number) => {
      if (!id) return;
      setAccuracies((all) => {
        const next = { ...all, [id]: accuracy };
        localStorage.setItem(ACCURACY_KEY, JSON.stringify(next));
        return next;
      });
    },
    [id]
  );

  const inGame = screen !== "home" && current !== null;
  return (
    <>
      {/* Kept mounted so going back returns to the same list of games. */}
      <div hidden={inGame}>
        <GamePicker onPick={open} depth={depth} onDepth={setDepth} accuracies={accuracies} />
      </div>
      {inGame && (
        <GameReview
          game={current.game}
          side={current.side}
          depth={depth}
          walking={screen === "walk"}
          onWalk={() => show("walk")}
          onBack={() => window.history.back()}
          onAccuracy={saveAccuracy}
        />
      )}
    </>
  );
}
