// Chess.com's public API allows cross-origin reads, so the visitor's browser
// calls it directly: https://www.chess.com/news/view/published-data-api

import type { GameLink } from "./gameLink";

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

/** Variants and games without moves have nothing to review. */
const isReviewable = (g: ApiGame) =>
  g.rules === "chess" && Boolean(g.pgn) && /\b1\. ?\S/.test(g.pgn!.split("\n\n")[1] ?? "");

function summarise(g: ApiGame, username: string): GameSummary {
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
}

/** Standard-rules games of one month, newest first. */
export async function fetchGames(
  monthUrl: string,
  username: string,
  signal: AbortSignal
): Promise<GameSummary[]> {
  const { games } = await getJson<{ games: ApiGame[] }>(monthUrl, signal);
  return games.filter(isReviewable).map((g) => summarise(g, username)).reverse();
}

/**
 * Finds a linked game by going back through a player's months, as the API has
 * no lookup by game number and the numbers are not in order of time.
 */
export async function findGame(
  link: GameLink,
  username: string,
  signal: AbortSignal,
  onMonth: (name: string) => void
): Promise<GameSummary> {
  for (const monthUrl of await fetchMonths(username, signal)) {
    const [year, month] = monthUrl.split("/").slice(-2).map(Number);
    onMonth(new Date(year, month - 1).toLocaleDateString("en", { month: "long", year: "numeric" }));
    const { games } = await getJson<{ games: ApiGame[] }>(monthUrl, signal);
    const game = games.find((g) => g.url.endsWith(`/${link.id}`) && (!link.kind || g.url.includes(`/${link.kind}/`)));
    if (!game) continue;
    if (!isReviewable(game)) throw new Error("Only standard chess games with moves can be reviewed, and this one isn't.");
    return summarise(game, username);
  }
  throw new Error(
    `That game isn't among ${username}'s finished games. Check the username. A game that just ended can take up to 12 hours to appear.`
  );
}

// Chess.com may refuse parallel requests, and a game list asks for many players,
// so lookups wait in line. Urgent ones, for the game on screen, go to the front.
type Lookup = { path: string; resolve: (data: unknown) => void };
const waiting: Lookup[] = [];
let busy = false;

/** Reads JSON, trying once more if Chess.com is busy or the connection drops. */
async function read(path: string): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      const res = await fetch(`${API}/${path}`);
      if (res.ok) return await res.json();
      if (res.status !== 429 && res.status < 500) return null;
    } catch {
      // Worth another try.
    }
  }
  return null;
}

async function work() {
  if (busy) return;
  busy = true;
  for (let next = waiting.shift(); next; next = waiting.shift()) next.resolve(await read(next.path));
  busy = false;
}

/** Waits its turn, then reads JSON. Resolves to null on any failure. */
function lookUp<T>(path: string, urgent = false): Promise<T | null> {
  return new Promise((resolve) => {
    waiting[urgent ? "unshift" : "push"]({ path, resolve: (data) => resolve(data as T | null) });
    void work();
  });
}

/** Moves a lookup that is still waiting to the front. */
function hurry(path: string) {
  const index = waiting.findIndex((lookup) => lookup.path === path);
  if (index > 0) waiting.unshift(...waiting.splice(index, 1));
}

export type Profile = {
  /** As the player writes it, capitals included. */
  username: string;
  country: string | null;
  avatar: string | null;
  name: string | null;
  title: string | null;
  league: string | null;
  followers: number | null;
  joined: number | null;
};

type ApiProfile = {
  username: string;
  url?: string;
  country?: string;
  avatar?: string;
  name?: string;
  title?: string;
  league?: string;
  followers?: number;
  joined?: number;
};

const profiles = new Map<string, Promise<Profile | null>>();

/** A player's public details, or null if they can't be had right now. */
export function fetchProfile(username: string, urgent = false): Promise<Profile | null> {
  const key = username.toLowerCase();
  const path = encodeURIComponent(key);
  let profile = profiles.get(key);
  if (profile && urgent) hurry(path);
  if (!profile) {
    profile = lookUp<ApiProfile>(path, urgent).then((data) => {
      if (!data) {
        profiles.delete(key); // let a later view try again
        return null;
      }
      return {
        username: data.url?.split("/").pop() || data.username,
        country: data.country?.match(/\/([A-Z]{2})$/)?.[1] ?? null,
        avatar: data.avatar?.startsWith("https://images.chesscomfiles.com/") ? data.avatar : null,
        name: data.name || null,
        title: data.title ?? null,
        league: data.league ?? null,
        followers: data.followers ?? null,
        joined: data.joined ?? null,
      };
    });
    profiles.set(key, profile);
  }
  return profile;
}

export type Record = { win: number; draw: number; loss: number };
export type RatingStats = { timeClass: string; rating: number; best: number | null; record: Record };
export type Stats = {
  ratings: RatingStats[];
  /** Highest puzzle rating; the API has no current one. */
  puzzles: number | null;
};

type ApiRating = { last?: { rating: number }; best?: { rating: number }; record?: Partial<Record> };
type ApiStats = { [timeClass: `chess_${string}`]: ApiRating | undefined; tactics?: { highest?: { rating: number } } };

/** Ratings and results in standard chess, or null if they can't be had right now. */
export async function fetchStats(username: string): Promise<Stats | null> {
  const data = await lookUp<ApiStats>(`${encodeURIComponent(username.toLowerCase())}/stats`);
  if (!data) return null;
  const ratings = ["rapid", "blitz", "bullet", "daily"].flatMap((timeClass): RatingStats[] => {
    const found = data[`chess_${timeClass}`];
    if (!found?.last) return [];
    const { win = 0, draw = 0, loss = 0 } = found.record ?? {};
    return [{ timeClass, rating: found.last.rating, best: found.best?.rating ?? null, record: { win, draw, loss } }];
  });
  return { ratings, puzzles: data.tactics?.highest?.rating ?? null };
}
