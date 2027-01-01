"use client";

/* Avatars and flags are small remote or static images that next/image cannot
   optimise in a static export. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { fetchProfile, type Profile } from "./chesscom";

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

/** Looks a player up on Chess.com; pass null to hold off. */
export function useProfile(username: string | null): Profile | null {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    if (!username) return;
    let current = true;
    fetchProfile(username).then((found) => {
      if (current) setProfile(found);
    });
    return () => {
      current = false;
    };
  }, [username]);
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
