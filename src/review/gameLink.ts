import type { Color } from "chess.js";
import type { Site } from "./players";

export type GameLink = {
  site: Site;
  id: string;
  /** On Chess.com, which of its two kinds of game. */
  kind: "live" | "daily" | null;
  /** A player of the game, if the shared text names one. */
  username: string | null;
  /** The side the link shows the board from, if it says. */
  side: Color | null;
};

const CHESSCOM = /\bchess\.com\/(?:[\w-]+\/)*?(?:(live|daily)\/game\/|game\/(live|daily)\/|game\/|live#g=)(\d+)/i;
// A player's own link to a game has four more characters, which only they should use.
const LICHESS =
  /\blichess\.org\/(?:embed\/)?(?:game\/)?(?:export\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(white|black))?(?![\w/-])/;
/** Lichess pages whose names are as long as a game's id. */
const PAGES = ["analysis", "training", "practice", "streamer", "insights", "timeline", "features", "tutorial"];

/** Reads a game link, alone or inside the text the sites' apps share. Null for a PGN. */
export function readGameLink(text: string): GameLink | null {
  // A PGN can carry its game's link in a header.
  if (/^\s*\[|\[\w+ "/.test(text)) return null;
  const lichess = text.match(LICHESS);
  if (lichess && !PAGES.includes(lichess[1])) {
    const side = lichess[2] === "white" ? "w" : lichess[2] === "black" ? "b" : null;
    return { site: "lichess", id: lichess[1], kind: null, username: null, side };
  }
  const match = text.match(CHESSCOM);
  if (!match) return null;
  const named = text.match(/[?&]username=([\w-]+)/i) ?? text.match(/([\w-]+) vs\.? [\w-]+/i);
  return {
    site: "chesscom",
    id: match[3],
    kind: ((match[1] ?? match[2])?.toLowerCase() as "live" | "daily" | undefined) ?? null,
    username: named?.[1] ?? null,
    side: null,
  };
}
