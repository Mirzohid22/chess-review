// Lichess's public API, called from the visitor's browser: https://lichess.org/api

import type { Color } from "chess.js";
import type { GameSummary, Profile, RatingStats, Stats } from "./chesscom";
import { t, type Text } from "./i18n";
import type { GamePage } from "./players";

const API = "https://lichess.org";
const PAGE_SIZE = 30;
/** Every speed of standard chess, which leaves the variants out. */
const SPEEDS = "ultraBullet,bullet,blitz,rapid,classical,correspondence";

type ApiUser = {
  id: string;
  username: string;
  title?: string;
  createdAt?: number;
  profile?: { flag?: string; realName?: string; firstName?: string; lastName?: string };
  perfs?: { [perf: string]: { games?: number; rating: number } | undefined };
  count?: { win: number; draw: number; loss: number };
};

type ApiSide = { user?: { name: string }; rating?: number; aiLevel?: number };
type ApiGame = {
  id: string;
  variant: string;
  speed: string;
  status: string;
  createdAt: number;
  lastMoveAt: number;
  moves?: string;
  pgn?: string;
  winner?: "white" | "black";
  players: { white: ApiSide; black: ApiSide };
};

class Unreachable extends Error {}

async function request(path: string, accept: string, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(API + path, { signal, headers: { Accept: accept } });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Unreachable(t("Could not reach {site}. Check your connection, or paste a PGN instead.", { site: "Lichess" }));
  }
  if (res.status === 429) throw new Error(t("{site} is asking for a break. Try again in a minute.", { site: "Lichess" }));
  return res;
}

const SPEED_NAMES: Record<string, string> = { ultraBullet: "bullet", correspondence: "daily" };

const nameOfSide = (side: ApiSide) =>
  side.user?.name ?? (side.aiLevel ? `Stockfish level ${side.aiLevel}` : "Anonymous");

function summarise(game: ApiGame, color: Color): GameSummary {
  const { white, black } = game.players;
  const [me, opponent] = color === "w" ? [white, black] : [black, white];
  return {
    id: `${API}/${game.id}`,
    site: "lichess",
    pgn: game.pgn!,
    endTime: Math.floor(game.lastMoveAt / 1000),
    timeClass: SPEED_NAMES[game.speed] ?? game.speed,
    color,
    player: nameOfSide(me),
    opponent: nameOfSide(opponent),
    hasProfile: Boolean(opponent.user),
    opponentRating: opponent.rating ?? null,
    outcome: !game.winner ? "Drew" : (game.winner === "white") === (color === "w") ? "Won" : "Lost",
  };
}

const sideOf = (game: ApiGame, username: string): Color | null => {
  const is = (side: ApiSide) => side.user?.name.toLowerCase() === username.toLowerCase();
  return is(game.players.white) ? "w" : is(game.players.black) ? "b" : null;
};

async function fetchPage(username: string, signal: AbortSignal, before?: number): Promise<GamePage> {
  const query = new URLSearchParams({
    max: String(PAGE_SIZE),
    perfType: SPEEDS,
    pgnInJson: "true",
    clocks: "false",
    evals: "false",
  });
  if (before) query.set("until", String(before));
  const res = await request(`/api/games/user/${encodeURIComponent(username)}?${query}`, "application/x-ndjson", signal);
  if (res.status === 404) throw new Error(t("No {site} player has that username.", { site: "Lichess" }));
  if (!res.ok) throw new Error(t("{site} answered with an error ({status}). Try again in a minute.", { site: "Lichess", status: res.status }));
  const all = (await res.text()).split("\n").filter(Boolean).map((line): ApiGame => JSON.parse(line));
  const games = all
    .filter((game) => game.variant === "standard" && game.pgn && game.moves)
    .map((game) => summarise(game, sideOf(game, username) ?? "w"));
  preload(games.filter((game) => game.hasProfile).map((game) => game.opponent));
  const last = all.at(-1);
  return {
    games,
    // Lichess sometimes gives more than was asked for.
    older: last && all.length >= PAGE_SIZE ? (next) => fetchPage(username, next, last.createdAt - 1) : null,
  };
}

export const fetchLatest = (username: string, signal: AbortSignal) => fetchPage(username, signal);

const NO_GAME: Text = "Lichess couldn't give that game. Check the link, and that the game still exists.";

/** Opens a game by its id, from the side of `username` if they played it. */
export async function fetchGame(
  id: string,
  side: Color | null,
  username: string | null,
  signal: AbortSignal
): Promise<GameSummary> {
  let res: Response;
  try {
    res = await request(`/game/export/${id}?pgnInJson=true&clocks=false&evals=false`, "application/json", signal);
  } catch (error) {
    // Browsers aren't always allowed to read a "not found" here; it then looks like a lost connection.
    if (signal.aborted || !navigator.onLine || !(error instanceof Unreachable)) throw error;
    throw new Error(t(NO_GAME));
  }
  if (res.status === 404) throw new Error(t(NO_GAME));
  if (!res.ok) throw new Error(t("{site} answered with an error ({status}). Try again in a minute.", { site: "Lichess", status: res.status }));
  const game: ApiGame = await res.json();
  if (game.status === "created" || game.status === "started") {
    throw new Error(t("That game is still being played. Come back when it has ended."));
  }
  if (game.variant !== "standard" || !game.pgn || !game.moves) {
    throw new Error(t("Only standard chess games with moves can be reviewed, and this one isn't."));
  }
  return summarise(game, side ?? (username ? sideOf(game, username) : null) ?? "w");
}

// ── Players ──

// Lichess's flags beyond the ISO codes, as the codes the app already knows.
const FLAGS: Record<string, string> = {
  "GB-ENG": "XE", "GB-SCT": "XS", "GB-WLS": "XW", "ES-CT": "XC", "ES-PV": "XB", "ES-GA": "XG", "ES-CN": "XA",
  "_united-nations": "XX",
};

const users = new Map<string, Promise<ApiUser | null>>();

/** Looks up many players in one request, as asking for each would soon be refused. */
function preload(names: string[]) {
  const ids = [...new Set(names.map((name) => name.toLowerCase()))].filter((id) => !users.has(id));
  if (ids.length === 0) return;
  const all = fetch(`${API}/api/users`, { method: "POST", body: ids.join(",") })
    .then((res): Promise<ApiUser[]> => (res.ok ? res.json() : Promise.reject()))
    .catch(() => null);
  for (const id of ids) {
    const user = all.then((found) => {
      if (!found) users.delete(id); // let a later view try again
      return found?.find((u) => u.id === id) ?? null;
    });
    users.set(id, user);
  }
}

/** `fresh` asks again even if the answer is known. */
function fetchUser(username: string, fresh = false): Promise<ApiUser | null> {
  const id = username.toLowerCase();
  const known = users.get(id);
  if (known && !fresh) return known;
  const user = fetch(`${API}/api/user/${encodeURIComponent(id)}`)
    .then((res): Promise<ApiUser> => (res.ok ? res.json() : Promise.reject()))
    .catch(() => {
      users.delete(id);
      return null;
    });
  users.set(id, user);
  return user;
}

export async function fetchProfile(username: string): Promise<Profile | null> {
  const user = await fetchUser(username);
  if (!user) return null;
  const { flag, realName, firstName, lastName } = user.profile ?? {};
  return {
    username: user.username,
    country: flag ? (FLAGS[flag] ?? (/^[A-Z]{2}$/.test(flag) ? flag : null)) : null,
    avatar: null, // Lichess has no pictures
    name: realName || [firstName, lastName].filter(Boolean).join(" ") || null,
    title: user.title ?? null,
    league: null,
    followers: null,
    joined: user.createdAt ? Math.floor(user.createdAt / 1000) : null,
  };
}

export async function fetchStats(username: string): Promise<Stats | null> {
  let user = await fetchUser(username);
  // The list of opponents comes without results.
  if (user && !user.count) user = await fetchUser(username, true);
  if (!user) return null;
  const { perfs = {}, count } = user;
  const ratings = ["rapid", "blitz", "bullet", "classical", "correspondence"].flatMap((perf): RatingStats[] => {
    const found = perfs[perf];
    if (!found?.games) return [];
    return [{ timeClass: SPEED_NAMES[perf] ?? perf, rating: found.rating, best: null, games: found.games }];
  });
  return {
    ratings,
    puzzles: perfs.puzzle?.games ? perfs.puzzle.rating : null,
    total: count ? { win: count.win, draw: count.draw, loss: count.loss } : undefined,
  };
}
