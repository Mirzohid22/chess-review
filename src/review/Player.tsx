"use client";

/* Avatars and flags are small remote or static images that next/image cannot
   optimise in a static export. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import type { Profile } from "./chesscom";
import { countryName, t, type Text } from "./i18n";
import { materialFor } from "./material";
import { fetchProfile, type PlayerId } from "./players";

// Chess.com's own codes for places outside ISO 3166.
const SPECIAL: Record<string, { file: string; name: Text }> = {
  XA: { file: "ic", name: "Canary Islands" },
  XB: { file: "es-pv", name: "Basque Country" },
  XC: { file: "es-ct", name: "Catalonia" },
  XE: { file: "gb-eng", name: "England" },
  XG: { file: "es-ga", name: "Galicia" },
  XK: { file: "xk", name: "Kosovo" },
  XP: { file: "ps", name: "Palestine" },
  XS: { file: "gb-sct", name: "Scotland" },
  XW: { file: "gb-wls", name: "Wales" },
  XX: { file: "un", name: "International" },
};

/** Looks a player up on their site; pass null to hold off. Urgent lookups skip the queue. */
export function useProfile(username: PlayerId | null, urgent = false): Profile | null {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    if (!username) return;
    let current = true;
    fetchProfile(username, urgent).then((found) => {
      if (current) setProfile(found);
    });
    return () => {
      current = false;
    };
  }, [username, urgent]);
  return profile;
}

export function Flag({ code }: { code: string | null | undefined }) {
  const [broken, setBroken] = useState(false);
  if (!code || broken) return null;
  const special = SPECIAL[code];
  const file = special?.file ?? code.toLowerCase();
  const name = special ? t(special.name) : countryName(code);
  return (
    <img
      src={`/flags/${file}.svg`}
      alt={name}
      title={name}
      width={20}
      height={15}
      onError={() => setBroken(true)}
      className="shrink-0 rounded-[3px]"
    />
  );
}

/** A titled player's GM, IM and so on. */
export function TitleBadge({ title }: { title: string | null | undefined }) {
  return title ? <span className="rounded bg-[#a33b32] px-1.5 py-0.5 text-xs font-black text-white">{title}</span> : null;
}

/** The player's picture, or a pawn for those without one. */
export function Avatar({ src, className }: { src: string | null | undefined; className: string }) {
  const [broken, setBroken] = useState(false);
  return src && !broken ? (
    <img src={src} alt="" decoding="async" onError={() => setBroken(true)} className={`shrink-0 object-cover ${className}`} />
  ) : (
    <span className={`shrink-0 bg-slate-300 bg-[url(/chess/pieces/wP.svg)] bg-cover ${className}`} />
  );
}

const PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" } as const;

/** The pieces a player has taken, and by how many points they lead. */
function Captured({ game, color, fen }: { game: Game; color: Color; fen: string }) {
  const { taken, lead } = materialFor(color, game.positions[0], fen);
  const theirs = color === "w" ? "b" : "w";
  const words = taken.map(({ piece, count }) => t(count > 1 ? "{count} {piece}s" : "{count} {piece}", { count, piece: t(PIECE_NAMES[piece]) })).join(", ");
  // Flat shapes: a black piece drawn in full would vanish on the dark page.
  return (
    <span className="-ml-0.5 flex h-[1.125rem] items-center gap-0.5 text-sm font-bold leading-none text-muted">
      {words && <span className="sr-only">{t("Captured {pieces}.", { pieces: words })}</span>}
      {taken.map(({ piece, count }) => (
        <span key={piece} aria-hidden className="flex">
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className={`h-[1.125rem] w-[1.125rem] ${i > 0 ? "-ml-2" : ""} ${theirs === "w" ? "bg-[var(--taken-white)]" : "bg-[var(--taken-black)]"}`}
              style={{ mask: `url(/chess/pieces/${theirs}${piece.toUpperCase()}.svg) center / 118%` }}
            />
          ))}
        </span>
      ))}
      {lead > 0 && (
        <span className="pl-1 tabular-nums">
          +{lead}
          <span className="sr-only"> {t("points ahead")}</span>
        </span>
      )}
    </span>
  );
}

/** One side of a game: picture, title, name, rating and flag, with the pieces taken so far below. */
export function PlayerTag({ game, color, fen, className = "" }: {
  game: Game;
  color: Color;
  fen: string;
  className?: string;
}) {
  const { name, rating, account } = color === "w" ? game.white : game.black;
  const profile = useProfile(account, true);
  return (
    <div className={`min-w-0 items-center gap-2 ${className}`}>
      <Avatar
        src={profile?.avatar}
        className={`h-[2.375rem] w-[2.375rem] rounded-md border-2 ${color === "w" ? "border-white" : "border-[#5b6672]"}`}
      />
      <div className="min-w-0">
        <div className="flex h-5 items-center gap-2 leading-5">
          <TitleBadge title={profile?.title} />
          <span className="truncate font-bold">{name}</span>
          {rating && <span className="font-semibold text-muted">({rating})</span>}
          <Flag code={profile?.country} />
        </div>
        <Captured game={game} color={color} fen={fen} />
      </div>
    </div>
  );
}
