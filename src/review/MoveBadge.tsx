import type { MoveClass } from "./analysis";

export const CLASS_STYLE: Record<MoveClass, { label: string; glyph: string; color: string }> = {
  brilliant:  { label: "Brilliant",  glyph: "!!", color: "#0d9488" },
  great:      { label: "Great",      glyph: "!",  color: "#3b76a8" },
  best:       { label: "Best",       glyph: "★",  color: "#5b9a2f" },
  excellent:  { label: "Excellent",  glyph: "✓",  color: "#5b9a2f" },
  good:       { label: "Good",       glyph: "✓",  color: "#84a567" },
  book:       { label: "Book",       glyph: "B",  color: "#9a7654" },
  forced:     { label: "Forced",     glyph: "→",  color: "#94a3b8" },
  inaccuracy: { label: "Inaccuracy", glyph: "?!", color: "#d99a06" },
  mistake:    { label: "Mistake",    glyph: "?",  color: "#ea7a1f" },
  miss:       { label: "Miss",       glyph: "×",  color: "#e8604f" },
  blunder:    { label: "Blunder",    glyph: "??", color: "#cf2a1b" },
};

export const CLASS_ORDER = Object.keys(CLASS_STYLE) as MoveClass[];

/** Decorative: always pair it with the class name in text or a label. */
export default function MoveBadge({ kind, className = "w-5 h-5" }: { kind: MoveClass; className?: string }) {
  const { glyph, color } = CLASS_STYLE[kind];
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden>
      <circle cx="10" cy="10" r="10" fill={color} />
      <text
        x="10"
        y="10.5"
        fill="#fff"
        fontSize={glyph.length > 1 ? 11 : 13}
        fontWeight="800"
        textAnchor="middle"
        dominantBaseline="central"
      >
        {glyph}
      </text>
    </svg>
  );
}
