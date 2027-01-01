import { useCallback, useEffect, useState } from "react";
import { fetchProfile, fetchStats, type Profile, type Stats } from "./chesscom";

const USERNAME_KEY = "chess-review:username";
const CARD_KEY = "chess-review:profile";

/** What is known about the visitor's own account. */
export type PlayerCard = { username: string; profile: Profile | null; stats: Stats | null };

function readCard(): PlayerCard | null {
  try {
    return JSON.parse(localStorage.getItem(CARD_KEY) ?? "null");
  } catch {
    return null;
  }
}

/**
 * The visitor's username, remembered in this browser, with their profile. The
 * last known profile shows at once and is refreshed from Chess.com.
 */
export function usePlayer() {
  /** null until storage has been read; "" when nobody is remembered. */
  const [player, setPlayer] = useState<string | null>(null);
  const [card, setCard] = useState<PlayerCard | null>(null);

  useEffect(() => {
    // Storage is only readable after hydration, so this cannot be initial state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlayer(localStorage.getItem(USERNAME_KEY) ?? "");
    setCard(readCard());
  }, []);

  useEffect(() => {
    if (!player) return;
    let current = true;
    Promise.all([fetchProfile(player), fetchStats(player)]).then(([profile, stats]) => {
      if (!current || (!profile && !stats)) return;
      // If one lookup failed, keep what was known from last time.
      const known = readCard();
      const old = known?.username === player ? known : null;
      const next = { username: player, profile: profile ?? old?.profile ?? null, stats: stats ?? old?.stats ?? null };
      localStorage.setItem(CARD_KEY, JSON.stringify(next));
      setCard(next);
    });
    return () => {
      current = false;
    };
  }, [player]);

  const remember = useCallback((username: string) => {
    localStorage.setItem(USERNAME_KEY, username);
    setPlayer(username);
  }, []);

  const forget = () => {
    localStorage.removeItem(USERNAME_KEY);
    localStorage.removeItem(CARD_KEY);
    setPlayer("");
    setCard(null);
  };

  return { player, card: card?.username === player ? card : null, remember, forget };
}
