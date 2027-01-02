import type { ReactNode } from "react";
import type { ReviewedMove } from "./analysis";
import { t } from "./i18n";
import { CloseIcon } from "./icons";
import MoveBadge, { CLASS_STYLE } from "./MoveBadge";
import { repliesTo, type SideMove } from "./sideLines";

type Props = {
  tree: SideMove[];
  start: SideMove;
  /** Missing while the engine is still deciding. */
  grades: Map<number, ReviewedMove>;
  current: number | null;
  onSelect: (move: SideMove) => void;
  onRemove: (move: SideMove) => void;
};

/**
 * A line the player tried, with lines that branch off it nested inside: blocks
 * below the move they replace on desktop, inline in the strip on phones.
 */
export default function SideLine({ start, ...shared }: Props) {
  const { tree, grades, current, onSelect, onRemove } = shared;
  const items: ReactNode[] = [];
  // After a nested line the move number is needed again to find the thread.
  let numbered = true;

  const show = (node: SideMove) => {
    const { move, id } = node;
    const grade = grades.get(id);
    items.push(
      <span key={id} className="flex shrink-0 items-center">
        {(numbered || move.color === "w") && (
          <span className="pl-1 text-xs font-bold tabular-nums text-muted">
            {move.before.split(" ")[5]}
            {move.color === "w" ? "." : "…"}
          </span>
        )}
        <button
          onClick={() => onSelect(node)}
          aria-current={current === id ? "step" : undefined}
          aria-label={`${t("Your move {move}", { move: move.san })}${grade ? `, ${t(CLASS_STYLE[grade.classification].label)}` : ""}`}
          className={`flex min-h-[2.75rem] items-center gap-1 rounded-lg px-1.5 text-sm font-bold lg:min-h-[1.75rem] ${
            current === id ? "bg-raised text-ink" : "text-muted hover:bg-raised/60"
          }`}
        >
          {grade ? (
            <MoveBadge kind={grade.classification} className="h-3.5 w-3.5" />
          ) : (
            <span className="h-3.5 w-3.5 animate-pulse rounded-full bg-line" />
          )}
          {move.san}
        </button>
      </span>
    );
    numbered = false;
  };

  show(start);
  for (let replies = repliesTo(tree, start.id); replies.length > 0; replies = repliesTo(tree, replies[0].id)) {
    const [main, ...others] = replies;
    show(main);
    for (const other of others) {
      items.push(<SideLine key={`line-${other.id}`} start={other} {...shared} />);
      numbered = true;
    }
  }

  return (
    <div
      role="group"
      aria-label={t("Your line from {move}", { move: start.move.san })}
      className="mx-1 flex shrink-0 items-center rounded-lg border-l-2 border-accent-soft/60 bg-raised/30 pl-1 lg:col-span-3 lg:mx-0 lg:my-1 lg:w-full lg:shrink lg:items-start"
    >
      <div className="flex items-center lg:min-w-0 lg:flex-1 lg:flex-wrap">{items}</div>
      <button
        onClick={() => onRemove(start)}
        aria-label={t("Remove your line from {move}", { move: start.move.san })}
        className="flex h-11 w-8 shrink-0 items-center justify-center rounded-lg text-muted/70 hover:bg-raised hover:text-ink lg:h-7 lg:w-7"
      >
        <CloseIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
