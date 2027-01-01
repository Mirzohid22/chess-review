import type { Color } from "chess.js";
import type { Game } from "./analysis";
import Board from "./Board";
import { CloseIcon } from "./icons";
import ScreenHeader from "./ScreenHeader";
import type { Analysis } from "./useAnalysis";

type Props = { game: Game; side: Color; analysis: Analysis; onExit: () => void };

/** Plays through the game on the board as the engine works its way along. */
export default function Analysing({ game, side, analysis, onExit }: Props) {
  const { progress, error, retry } = analysis;
  const percent = Math.round(progress * 100);
  const ply = Math.min(game.moves.length, Math.floor(progress * game.moves.length));

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <ScreenHeader
        back={
          <button onClick={onExit} aria-label="Cancel" className="icon-btn">
            <CloseIcon />
          </button>
        }
      />
      <div className="my-auto pb-10">
        <p className="truncate px-4 pb-4 text-center font-bold text-muted">
          {game.white.name} vs {game.black.name}
        </p>
        <Board
          fen={game.positions[ply]}
          flipped={side === "b"}
          label="The game being analysed"
          lastMove={ply > 0 ? game.moves[ply - 1] : null}
          animate
        />
        <div className="px-4 pt-6">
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
