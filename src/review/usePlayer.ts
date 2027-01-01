import { useCallback, useEffect, useState } from "react";
import { fetchProfile, fetchStats, type Profile, type Stats } from "./chesscom";

const USERNAME_KEY = "chess-review:username";
const PLAYERS_KEY = "chess-review:players";
const MAX_PLAYERS = 5;

export type PlayerCard = { username: string; profile: Profile | null; stats: Stats | null };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function readPlayers(): PlayerCard[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYERS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/**
 * The player in use and the last few used, remembered in this browser. Saved
 * profiles show at once; the one in use is refreshed from Chess.com.
 */
export function usePlayer() {
  /** null until storage has been read; "" when nobody is chosen. */
  const [player, setPlayer] = useState<string | null>(null);
  /** Most recently used first. */
  const [recent, setRecent] = useState<PlayerCard[]>([]);

  const change = useCallback((edit: (players: PlayerCard[]) => PlayerCard[]) => {
    const next = edit(readPlayers()).slice(0, MAX_PLAYERS);
    localStorage.setItem(PLAYERS_KEY, JSON.stringify(next));
    setRecent(next);
  }, []);

  useEffect(() => {
    // Storage is only readable after hydration, so this cannot be initial state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlayer(localStorage.getItem(USERNAME_KEY) ?? "");
    setRecent(readPlayers());
  }, []);

  useEffect(() => {
    if (!player) return;
    let current = true;
    Promise.all([fetchProfile(player), fetchStats(player)]).then(([profile, stats]) => {
      if (!current) return;
      change((players) => {
        // If a lookup failed, keep what was known from last time.
        const old = players.find((p) => same(p.username, player));
        const card = { username: player, profile: profile ?? old?.profile ?? null, stats: stats ?? old?.stats ?? null };
        return [card, ...players.filter((p) => p !== old)];
      });
    });
    return () => {
      current = false;
    };
  }, [player, change]);

  const choose = useCallback(
    (username: string) => {
      localStorage.setItem(USERNAME_KEY, username);
      setPlayer(username);
      change((players) => {
        const old = players.find((p) => same(p.username, username));
        return [old ?? { username, profile: null, stats: null }, ...players.filter((p) => p !== old)];
      });
    },
    [change]
  );

  /** Back to choosing; the player stays among the recent ones. */
  const leave = () => {
    localStorage.removeItem(USERNAME_KEY);
    setPlayer("");
  };

  const forget = (username: string) => change((players) => players.filter((p) => !same(p.username, username)));

  const card = (player && recent.find((p) => same(p.username, player))) || null;
  return { player, card, recent, choose, leave, forget };
}
