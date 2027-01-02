"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Color } from "chess.js";
import { parseGame, type Game } from "./analysis";
import GamePicker from "./GamePicker";
import GameReview from "./GameReview";
import { applyLanguage, readLanguage, saveLanguage, t, type Language } from "./i18n";
import { PreferencesContext } from "./preferences";
import ProfileScreen from "./ProfileScreen";
import { allowFades, PREFERS_LIGHT, readTheme, saveTheme, showTheme, type Theme } from "./theme";
import { trackVisit } from "./track";
import { usePlayer } from "./usePlayer";

type Screen = "home" | "profile" | "report" | "walk";
type Current = { id: string | null; game: Game; side: Color };

// Version 2: accuracies from before the switch to a stricter formula don't compare.
const ACCURACY_KEY = "chess-review:accuracy:2";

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
  const { player, card, recent, choose, leave, forget } = usePlayer();
  const homeScroll = useRef(0);
  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<Theme>("system");

  // The page is built in English; this turns it into the saved language before it is seen.
  useLayoutEffect(() => {
    const saved = readLanguage();
    applyLanguage(saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLanguage(saved);
    setTheme(readTheme());
    allowFades();
  }, []);
  useLayoutEffect(() => {
    if (language === readLanguage()) delete document.documentElement.dataset.waiting;
  }, [language]);

  // Follow the device while it goes from day to night.
  useEffect(() => {
    const device = matchMedia(PREFERS_LIGHT);
    const follow = () => showTheme(readTheme());
    device.addEventListener("change", follow);
    return () => device.removeEventListener("change", follow);
  }, []);

  useEffect(trackVisit, []);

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
    if (screen === "home") homeScroll.current = window.scrollY;
    window.history.pushState({ screen: next }, "");
    setScreen(next);
  };

  const open = (pgn: string, side: Color, id: string | null): string | null => {
    try {
      const game = parseGame(pgn);
      setCurrent({ id, game, side });
      show("report");
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : t("That game could not be opened.");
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

  const inGame = (screen === "report" || screen === "walk") && current !== null;
  const inProfile = screen === "profile" && !!player;
  const preferences = {
    language,
    setLanguage: (next: Language) => {
      saveLanguage(next);
      applyLanguage(next);
      setLanguage(next);
    },
    theme,
    setTheme: (next: Theme) => {
      saveTheme(next);
      showTheme(next);
      setTheme(next);
    },
  };
  return (
    <PreferencesContext value={preferences}>
      {/* Kept mounted so going back returns to the same list of games. */}
      <div hidden={inGame || inProfile}>
        <GamePicker
          player={player}
          card={card}
          recent={recent}
          onPlayer={choose}
          onForget={forget}
          onAdd={leave}
          onProfile={() => show("profile")}
          onPick={open}
          depth={depth}
          onDepth={setDepth}
          accuracies={accuracies}
        />
      </div>
      {inProfile && (
        <ProfileScreen
          player={player}
          card={card}
          onBack={() => window.history.back()}
          onSwitch={() => {
            leave();
            window.history.back();
          }}
        />
      )}
      {inGame && (
        <div data-in-game>
        <GameReview
          game={current.game}
          side={current.side}
          depth={depth}
          walking={screen === "walk"}
          onWalk={() => show("walk")}
          onBack={() => window.history.back()}
          onAccuracy={saveAccuracy}
        />
        </div>
      )}
    </PreferencesContext>
  );
}
