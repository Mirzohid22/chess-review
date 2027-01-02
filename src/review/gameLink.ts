export type GameLink = {
  id: string;
  kind: "live" | "daily" | null;
  /** A player of the game, if the shared text names one. */
  username: string | null;
};

const LINK = /\bchess\.com\/(?:[\w-]+\/)*?(?:(live|daily)\/game\/|game\/(live|daily)\/|game\/|live#g=)(\d+)/i;

/** Reads a Chess.com game link, alone or inside the text its apps share. Null for a PGN. */
export function readGameLink(text: string): GameLink | null {
  // A PGN can carry its game's link in a header.
  if (/^\s*\[|\[\w+ "/.test(text)) return null;
  const match = text.match(LINK);
  if (!match) return null;
  const named = text.match(/[?&]username=([\w-]+)/i) ?? text.match(/([\w-]+) vs\.? [\w-]+/i);
  return {
    id: match[3],
    kind: ((match[1] ?? match[2])?.toLowerCase() as "live" | "daily" | undefined) ?? null,
    username: named?.[1] ?? null,
  };
}
