"use client";

import { useEffect, useState } from "react";
import type { Color } from "chess.js";
import type { Game } from "./analysis";
import Analysing from "./Analysing";
import Report from "./Report";
import { preloadSounds } from "./sound";
import { track } from "./track";
import { useAnalysis } from "./useAnalysis";
import type { SideMove } from "./sideLines";
import type { Found } from "./useLiveEngine";
import Walkthrough from "./Walkthrough";

type Props = {
  game: Game;
  depth: number;
  side: Color;
  /** Move-by-move view rather than the report. */
  walking: boolean;
  onWalk: () => void;
  onBack: () => void;
  onAccuracy: (accuracy: number) => void;
};

export default function GameReview({ game, depth, side, walking, onWalk, onBack, onAccuracy }: Props) {
  const analysis = useAnalysis(game, depth);
  const [startPly, setStartPly] = useState(1);
  // Kept here so that a look at the report does not lose them.
  const [tree, setTree] = useState<SideMove[]>([]);
  const [found, setFound] = useState<Found>({});
  const { review, lines } = analysis;

  useEffect(preloadSounds, []);

  const done = review !== null;
  useEffect(() => {
    if (done) track("review");
  }, [done]);

  const accuracy = review?.accuracy[side] ?? null;
  useEffect(() => {
    if (accuracy !== null) onAccuracy(accuracy);
  }, [accuracy, onAccuracy]);

  if (!review) return <Analysing game={game} side={side} analysis={analysis} onExit={onBack} />;
  if (walking) {
    return (
      <Walkthrough
        game={game}
        review={review}
        lines={lines}
        depth={depth}
        side={side}
        startPly={startPly}
        tree={tree}
        onTree={setTree}
        found={found}
        onFound={setFound}
        onBack={onBack}
      />
    );
  }
  return (
    <Report
      game={game}
      review={review}
      side={side}
      onExit={onBack}
      onStart={(ply) => {
        setStartPly(ply);
        onWalk();
      }}
    />
  );
}
