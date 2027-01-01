// Chess.com's public API allows cross-origin reads, so the visitor's browser
// calls it directly: https://www.chess.com/news/view/published-data-api

const API = "https://api.chess.com/pub/player";

const DRAWS = ["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"];

type ApiPlayer = { username: string; rating: number; result: string };
type ApiGame = {
  url: string;
  pgn?: string;
  end_time: number;
  time_class: string;
  rules: string;
  white: ApiPlayer;
  black: ApiPlayer;
};

export type GameSummary = {
  id: string;
  pgn: string;
  endTime: number;
  timeClass: string;
  color: "w" | "b";
  opponent: string;
  opponentRating: number;
  outcome: "Won" | "Lost" | "Drew";
};

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error("Could not reach Chess.com. Check your connection, or paste a PGN instead.");
  }
  if (res.status === 404) throw new Error("No Chess.com player has that username.");
  if (!res.ok) throw new Error(`Chess.com answered with an error (${res.status}). Try again in a minute.`);
  return res.json();
}

/** Month URLs that contain games, newest first. */
export async function fetchMonths(username: string, signal: AbortSignal): Promise<string[]> {
  const url = `${API}/${encodeURIComponent(username.toLowerCase())}/games/archives`;
  const { archives } = await getJson<{ archives: string[] }>(url, signal);
  return archives.reverse();
}

/** Standard-rules games of one month, newest first. */
export async function fetchGames(
  monthUrl: string,
  username: string,
  signal: AbortSignal
): Promise<GameSummary[]> {
  const { games } = await getJson<{ games: ApiGame[] }>(monthUrl, signal);
  return games
    .filter((g) => g.rules === "chess" && g.pgn && /\b1\. ?\S/.test(g.pgn.split("\n\n")[1] ?? ""))
    .map((g): GameSummary => {
      const isWhite = g.white.username.toLowerCase() === username.toLowerCase();
      const [me, opponent] = isWhite ? [g.white, g.black] : [g.black, g.white];
      return {
        id: g.url,
        pgn: g.pgn!,
        endTime: g.end_time,
        timeClass: g.time_class,
        color: isWhite ? "w" : "b",
        opponent: opponent.username,
        opponentRating: opponent.rating,
        outcome: me.result === "win" ? "Won" : DRAWS.includes(me.result) ? "Drew" : "Lost",
      };
    })
    .reverse();
}

export type Profile = { country: string | null; avatar: string | null };

const profiles = new Map<string, Promise<Profile | null>>();
// Chess.com may refuse parallel requests, and a game list asks for many players.
let lastLookup: Promise<unknown> = Promise.resolve();

/** A player's flag and picture. Both are decoration, so this never rejects. */
export function fetchProfile(username: string): Promise<Profile | null> {
  const key = username.toLowerCase();
  let profile = profiles.get(key);
  if (!profile) {
    profile = lastLookup
      .then(() => fetch(`${API}/${encodeURIComponent(key)}`))
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data: { country?: string; avatar?: string }) => ({
        country: data.country?.match(/\/([A-Z]{2})$/)?.[1] ?? null,
        avatar: data.avatar?.startsWith("https://images.chesscomfiles.com/") ? data.avatar : null,
      }))
      .catch(() => {
        profiles.delete(key); // let a later view try again
        return null;
      });
    profiles.set(key, profile);
    lastLookup = profile;
  }
  return profile;
}
