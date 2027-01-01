"use client";

import { useEffect, useRef, useState } from "react";
import { fetchCountry } from "./chesscom";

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

/**
 * The player's Chess.com flag, looked up once it scrolls into view. Shows
 * nothing until known, or if unavailable.
 */
export default function Flag({ username }: { username: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const placeholder = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let current = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      fetchCountry(username).then((found) => {
        if (current) setCode(found);
      });
    });
    if (placeholder.current) observer.observe(placeholder.current);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [username]);

  if (!code || broken) return <span ref={placeholder} className="w-5 h-[15px] shrink-0" />;
  const { file, name } = SPECIAL[code] ?? { file: code.toLowerCase(), name: countryName(code) };
  return (
    // A small static SVG gains nothing from next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flags/${file}.svg`}
      alt={name}
      title={name}
      width={20}
      height={15}
      onError={() => setBroken(true)}
      className="rounded-sm border border-slate-200 shrink-0"
    />
  );
}
