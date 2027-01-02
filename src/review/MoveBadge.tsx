import type { MoveClass } from "./analysis";
import { type Text } from "./i18n";

export const CLASS_STYLE: Record<
  MoveClass,
  { label: Text; verdict: Text; glyph: string; color: string }
> = {
  brilliant:  { label: "Brilliant",  verdict: "{move} is brilliant",     glyph: "!!", color: "#1fae9c" },
  great:      { label: "Great",      verdict: "{move} is a great move",  glyph: "!",  color: "#6b9bd1" },
  best:       { label: "Best",       verdict: "{move} is best",          glyph: "★",  color: "#74ad48" },
  excellent:  { label: "Excellent",  verdict: "{move} is excellent",     glyph: "✓",  color: "#74ad48" },
  good:       { label: "Good",       verdict: "{move} is good",          glyph: "✓",  color: "#93b077" },
  book:       { label: "Book",       verdict: "{move} is a book move",   glyph: "",   color: "#bf9368" },
  forced:     { label: "Forced",     verdict: "{move} is forced",        glyph: "→",  color: "#8a97a6" },
  inaccuracy: { label: "Inaccuracy", verdict: "{move} is an inaccuracy", glyph: "?!", color: "#e5b02c" },
  mistake:    { label: "Mistake",    verdict: "{move} is a mistake",     glyph: "?",  color: "#f08c42" },
  miss:       { label: "Miss",       verdict: "{move} is a miss",        glyph: "×",  color: "#f27464" },
  blunder:    { label: "Blunder",    verdict: "{move} is a blunder",     glyph: "??", color: "#ea4a3c" },
};

export const CLASS_ORDER = Object.keys(CLASS_STYLE) as MoveClass[];

/** Decorative: always pair it with the class name in text or a label. */
export default function MoveBadge({ kind, className = "w-5 h-5" }: { kind: MoveClass; className?: string }) {
  const { glyph, color } = CLASS_STYLE[kind];
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden>
      <circle cx="10" cy="10" r="10" fill={color} />
      {kind === "book" ? (
        <path d="M9.4 6.6C8.2 5.7 6.5 5.5 4.8 5.7v7.6c1.7-.2 3.4 0 4.6.9zM10.6 6.6c1.2-.9 2.9-1.1 4.6-.9v7.6c-1.7-.2-3.4 0-4.6.9z" fill="#fff" />
      ) : (
        <text
          x="10"
          y="10.5"
          fill="#fff"
          fontSize={glyph.length > 1 ? 11 : 13}
          fontWeight="900"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {glyph}
        </text>
      )}
    </svg>
  );
}
