import * as chesscom from "./chesscom";
import type { GameSummary, Profile, Stats } from "./chesscom";
import * as lichess from "./lichess";

export type Site = "chesscom" | "lichess";

/**
 * A player on either site, as one string: "Hikaru" on Chess.com, "lichess:Hikaru"
 * on Lichess. Chess.com has no prefix because browsers already remember such names.
 */
export type PlayerId = string;

const PREFIX = "lichess:";

export const playerId = (site: Site, name: string): PlayerId => (site === "lichess" ? PREFIX + name : name);
export const siteOf = (player: PlayerId): Site => (player.startsWith(PREFIX) ? "lichess" : "chesscom");
export const nameOf = (player: PlayerId) => (player.startsWith(PREFIX) ? player.slice(PREFIX.length) : player);
export const samePlayer = (a: PlayerId, b: PlayerId) => a.toLowerCase() === b.toLowerCase();

export const SITE_NAME: Record<Site, string> = { chesscom: "Chess.com", lichess: "Lichess" };

export function profileUrl(player: PlayerId): string {
  const name = encodeURIComponent(nameOf(player));
  return siteOf(player) === "lichess" ? `https://lichess.org/@/${name}` : `https://www.chess.com/member/${name}`;
}

/** Some games, newest first, and how to get the ones before them, if there may be any. */
export type GamePage = { games: GameSummary[]; older: ((signal: AbortSignal) => Promise<GamePage>) | null };

/** A player's latest games. */
export const fetchLatest = (player: PlayerId, signal: AbortSignal): Promise<GamePage> =>
  (siteOf(player) === "lichess" ? lichess : chesscom).fetchLatest(nameOf(player), signal);

/** A player's public details, or null if they can't be had right now. Urgent ones go first. */
export const fetchProfile = (player: PlayerId, urgent = false): Promise<Profile | null> =>
  siteOf(player) === "lichess" ? lichess.fetchProfile(nameOf(player)) : chesscom.fetchProfile(nameOf(player), urgent);

/** Ratings and results, or null if they can't be had right now. */
export const fetchStats = (player: PlayerId): Promise<Stats | null> =>
  (siteOf(player) === "lichess" ? lichess : chesscom).fetchStats(nameOf(player));
