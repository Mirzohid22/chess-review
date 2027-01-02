"use client";

/* Avatars and flags are small remote or static images that next/image cannot
   optimise in a static export. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import { fetchProfile, type Profile } from "./chesscom";
import { materialFor } from "./material";

// Chess.com's own codes for places outside ISO 3166.
const SPECIAL: Record<string, { file: string; name: string }> = {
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

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Looks a player up on Chess.com; pass null to hold off. Urgent lookups skip the queue. */
export function useProfile(username: string | null, urgent = false): Profile | null {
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
  const { file, name } = SPECIAL[code] ?? { file: code.toLowerCase(), name: countryName(code) };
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
  return title ? <span className="rounded bg-[#a33b32] px-1.5 py-0.5 text-xs font-black">{title}</span> : null;
}

/** The player's picture, or a pawn for those without one. */
export function Avatar({ src, className }: { src: string | null | undefined; className: string }) {
  const [broken, setBroken] = useState(false);
  return src && !broken ? (
    <img src={src} alt="" onError={() => setBroken(true)} className={`shrink-0 object-cover ${className}`} />
  ) : (
    <span className={`shrink-0 bg-slate-300 bg-[url(/chess/pieces/wP.svg)] bg-cover ${className}`} />
  );
}

const PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };

/** The pieces a player has taken, and by how many points they lead. */
function Captured({ game, color, fen }: { game: Game; color: Color; fen: string }) {
  const { taken, lead } = materialFor(color, game.positions[0], fen);
  const theirs = color === "w" ? "b" : "w";
  const words = taken.map(({ piece, count }) => `${count} ${PIECE_NAMES[piece]}${count > 1 ? "s" : ""}`).join(", ");
  // Flat shapes: a black piece drawn in full would vanish on the dark page.
  return (
    <span className="-ml-0.5 flex h-[1.125rem] items-center gap-0.5 text-sm font-bold leading-none text-muted">
      {words && <span className="sr-only">{`Captured ${words}.`}</span>}
      {taken.map(({ piece, count }) => (
        <span key={piece} aria-hidden className="flex">
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className={`h-[1.125rem] w-[1.125rem] ${i > 0 ? "-ml-2" : ""} ${theirs === "w" ? "bg-white" : "bg-[#8593a1]"}`}
              style={{ mask: `url(/chess/pieces/${theirs}${piece.toUpperCase()}.svg) center / 118%` }}
            />
          ))}
        </span>
      ))}
      {lead > 0 && (
        <span className="pl-1 tabular-nums">
          +{lead}
          <span className="sr-only"> points ahead</span>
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
  const { name, rating } = color === "w" ? game.white : game.black;
  // Names in a pasted game from elsewhere could belong to anyone on Chess.com.
  const profile = useProfile(game.link ? name : null, true);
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
