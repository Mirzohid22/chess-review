"use client";

import { useState, type ReactNode } from "react";
import type { Color } from "chess.js";
import { moveLabel, PHASES, type Game, type MoveClass, type Review } from "./analysis";
import Board from "./Board";
import BoardFrame from "./BoardFrame";
import EvalGraph from "./EvalGraph";
import { t } from "./i18n";
import { CloseIcon, DownIcon } from "./icons";
import MoveBadge, { CLASS_ORDER, CLASS_STYLE } from "./MoveBadge";
import { Avatar, Flag, TitleBadge, useProfile } from "./Player";
import { SITE_NAME } from "./players";
import ScreenHeader from "./ScreenHeader";

const HEADLINE: MoveClass[] = ["brilliant", "great", "best", "mistake", "miss", "blunder"];

/** One sentence on how the game went, from its result and its costliest move. */
function summarise(game: Game, review: Review): string {
  const winner = game.result === "1-0" ? game.white.name : game.result === "0-1" ? game.black.name : null;
  const result = winner ? t("{name} won.", { name: winner }) : game.result === "1/2-1/2" ? t("The game was drawn.") : "";
  const worst = review.moves.reduce((w, m, i) => (m.loss > review.moves[w].loss ? i : w), 0);
  const turning =
    review.moves[worst].loss >= 10
      ? t("The biggest swing came with {move}.", { move: moveLabel(game, worst + 1) })
      : t("No single move decided it.");
  return [result, turning].filter(Boolean).join(" ");
}

type Props = {
  game: Game;
  review: Review;
  side: Color;
  onExit: () => void;
  onStart: (ply: number) => void;
};

export default function Report({ game, review, side, onExit, onStart }: Props) {
  const last = game.moves.length;
  const [showAll, setShowAll] = useState(false);
  const colors: [Color, Color] = side === "w" ? ["w", "b"] : ["b", "w"];
  const players = { w: game.white, b: game.black };
  const white = useProfile(game.white.account, true);
  const black = useProfile(game.black.account, true);
  const profiles = { w: white, b: black };

  const count = (kind: MoveClass, color: Color) =>
    review.moves.filter((m, i) => m.classification === kind && game.moves[i].color === color).length;

  const row = (label: string, cell: (color: Color) => ReactNode, middle?: ReactNode, desktopOnly = false) => (
    <div key={label} className={`${desktopOnly ? "hidden lg:grid" : "grid"} grid-cols-[1fr_5.5rem_2rem_5.5rem] items-center py-1.5`}>
      <span className="font-bold first-letter:uppercase">{label}</span>
      <span className="flex justify-center">{cell(colors[0])}</span>
      <span className="flex justify-center">{middle}</span>
      <span className="flex justify-center">{cell(colors[1])}</span>
    </div>
  );

  // White's numbers sit on white and Black's on dark, like the pieces.
  const tile = (color: Color, value: string | number) => (
    <span
      className={`w-full rounded-lg py-2.5 text-center text-xl font-extrabold tabular-nums ${
        color === "w" ? "paper" : "bg-black-side text-white"
      }`}
    >
      {value}
    </span>
  );

  return (
    <div className="mx-auto max-w-lg lg:max-w-none">
      <ScreenHeader
        back={
          <button onClick={onExit} aria-label={t("Back to games")} className="icon-btn">
            <CloseIcon />
          </button>
        }
      />
      <div className="game-width game-columns">
        <BoardFrame
          game={game}
          fen={game.positions[last]}
          flipped={side === "b"}
          score={review.scores[last]}
          className="hidden lg:sticky lg:top-14 lg:block lg:self-start"
        >
          <Board
            fen={game.positions[last]}
            flipped={side === "b"}
            label={t("The final position")}
            lastMove={game.moves[last - 1]}
            kind={review.moves[last - 1].classification}
          />
        </BoardFrame>
        <div className="lg:pt-[2.875rem]">
          <div className="space-y-5 px-4 pb-6 pt-2 lg:px-0 lg:pt-0">
            <p className="paper rounded-2xl px-4 py-3 font-semibold">{summarise(game, review)}</p>

            <EvalGraph review={review} onSelect={onStart} describe={(p) => moveLabel(game, p)} className="h-24" />

            <div>
              <div className="grid grid-cols-[1fr_5.5rem_2rem_5.5rem] items-end pb-3">
                <span className="self-center font-bold">{t("Players")}</span>
                {colors.map((color, i) => (
                  <span
                    key={color}
                    className={`flex min-w-0 flex-col items-center gap-1.5 ${i === 1 ? "col-start-4" : ""}`}
                  >
                    <span className="w-[calc(100%+1.25rem)] truncate text-center text-sm font-bold">{players[color].name}</span>
                    <Avatar
                      src={profiles[color]?.avatar}
                      className={`h-20 w-20 rounded-xl border-[3px] ${color === "w" ? "border-white" : "border-black-side"}`}
                    />
                    <span className="flex h-5 items-center gap-1.5 text-sm text-muted">
                      <TitleBadge title={profiles[color]?.title} />
                      {players[color].rating}
                      <Flag code={profiles[color]?.country} />
                    </span>
                  </span>
                ))}
              </div>
              {row(t("Accuracy"), (color) => tile(color, review.accuracy[color]?.toFixed(1) ?? "–"))}
            </div>

            <div className="border-t border-line pt-3">
              {CLASS_ORDER.map((kind) =>
                row(
                  t(CLASS_STYLE[kind].label),
                  (color) => (
                    <span className="text-xl font-extrabold tabular-nums" style={{ color: `color-mix(in srgb, ${CLASS_STYLE[kind].color} var(--grade), black)` }}>
                      {count(kind, color)}
                    </span>
                  ),
                  <MoveBadge kind={kind} className="h-7 w-7" />,
                  !showAll && !HEADLINE.includes(kind)
                )
              )}
              <button
                onClick={() => setShowAll((s) => !s)}
                aria-expanded={showAll}
                className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold text-muted hover:bg-surface lg:hidden"
              >
                {t(showAll ? "Show fewer" : "Show all grades")}
                <DownIcon className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`} />
              </button>
            </div>

            <div className="border-t border-line pt-3">
              {row(t("Game rating"), (color) => tile(color, review.performance[color] ?? "–"))}
              <p className="mt-1 text-sm text-muted">
                {t("How strong this one game was, next to what's usual at each player's rating. A rough estimate.")}
              </p>
            </div>

            <div className="border-t border-line pt-3">
              <h2 className="pb-1 font-extrabold">{t("Accuracy by phase")}</h2>
              {PHASES.map((phase) =>
                row(t(phase), (color) => (
                  <span className="text-lg font-extrabold tabular-nums">{review.phases[phase][color]?.toFixed(0) ?? "–"}</span>
                ))
              )}
            </div>

            {(review.opening || game.link) && (
              <div className="space-y-1 border-t border-line pt-4 text-sm text-muted">
                {review.opening && <p>{t("Opening: {name}", { name: review.opening })}</p>}
                {game.link && (
                  <a href={game.link} target="_blank" rel="noreferrer" className="inline-block font-bold text-accent-soft hover:underline">
                    {t("View on {site}", { site: SITE_NAME[game.site!] })}
                  </a>
                )}
              </div>
            )}
          </div>
          <div className="safe-bottom sticky bottom-0 z-20 bg-canvas px-4 pt-3 lg:bg-canvas/95 lg:px-0 lg:backdrop-blur">
            <button onClick={() => onStart(1)} className="btn-primary w-full">{t("Start review")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
