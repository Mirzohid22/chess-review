import { useEffect, useRef, useState } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import Board from "./Board";
import BoardFrame from "./BoardFrame";
import { CloseIcon } from "./icons";
import ScreenHeader from "./ScreenHeader";
import { play, readMuted, soundFor } from "./sound";
import SoundToggle from "./SoundToggle";
import type { Analysis } from "./useAnalysis";

/** Milliseconds between knocks: a fast engine would otherwise rattle. */
const KNOCK_GAP = 160;

type Props = { game: Game; side: Color; analysis: Analysis; onExit: () => void };

/** Plays through the game on the board as the engine works its way along. */
export default function Analysing({ game, side, analysis, onExit }: Props) {
  const { progress, error, retry } = analysis;
  const percent = Math.round(progress * 100);
  const ply = Math.min(game.moves.length, Math.floor(progress * game.moves.length));
  const [muted, setMuted] = useState(readMuted);
  const heard = useRef({ ply: 0, at: 0 });

  useEffect(() => {
    const now = performance.now();
    const isNew = ply > heard.current.ply;
    const isDue = now - heard.current.at >= KNOCK_GAP;
    heard.current = { ply, at: isNew && isDue ? now : heard.current.at };
    if (isNew && isDue && !muted) play(soundFor(game.moves[ply - 1], side), { volume: 0.6 });
  }, [ply, muted, game, side]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col lg:max-w-none">
      <ScreenHeader
        back={
          <button onClick={onExit} aria-label="Cancel" className="icon-btn">
            <CloseIcon />
          </button>
        }
      >
        <SoundToggle muted={muted} onChange={setMuted} />
      </ScreenHeader>
      <div className="game-width game-columns my-auto pb-10 lg:my-0 lg:pb-6">
        <p className="truncate px-4 pb-4 text-center font-bold text-muted lg:hidden">
          {game.white.name} vs {game.black.name}
        </p>
        <BoardFrame game={game} flipped={side === "b"} score={analysis.lines[ply]?.[0]?.score ?? null}>
          <Board
            fen={game.positions[ply]}
            flipped={side === "b"}
            label="The game being analysed"
            lastMove={ply > 0 ? game.moves[ply - 1] : null}
            animate
          />
        </BoardFrame>
        <div className="px-4 pt-6 lg:mt-10 lg:self-start lg:rounded-2xl lg:bg-surface lg:p-6">
          <h2 className="hidden pb-4 text-center text-xl font-extrabold lg:block">Analysing the game</h2>
          {error ? (
            <div role="alert" className="rounded-xl bg-surface p-4 text-center">
              <p className="mb-3">{error}</p>
              <button onClick={retry} className="btn-primary w-full">Try again</button>
            </div>
          ) : (
            <>
              <p className="mb-2 text-center text-lg font-extrabold tabular-nums">
                {percent === 0 ? "Starting the engine…" : `${percent}%`}
              </p>
              <div
                role="progressbar"
                aria-label="Analysis progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-3 overflow-hidden rounded-full bg-raised"
              >
                <div className="h-full rounded-full bg-accent-soft transition-[width]" style={{ width: `${percent}%` }} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
