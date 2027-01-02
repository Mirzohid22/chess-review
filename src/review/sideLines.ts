import type { Move } from "chess.js";

/** A move the player tried. Together they form trees hanging off the game. */
export type SideMove = {
  id: number;
  move: Move;
  /** The side move it follows, or null if it is played straight from the game. */
  parent: number | null;
  /** The game position its line starts from. */
  root: number;
};

export const repliesTo = (tree: SideMove[], parent: number) => tree.filter((m) => m.parent === parent);
export const linesFrom = (tree: SideMove[], root: number) => tree.filter((m) => m.parent === null && m.root === root);

/** The moves leading up to and including `id`. */
export function pathTo(tree: SideMove[], id: number | null): SideMove[] {
  const path: SideMove[] = [];
  for (let m = tree.find((x) => x.id === id); m; m = tree.find((x) => x.id === m!.parent)) path.unshift(m);
  return path;
}

/** Plays `moves` on from `parent`, reusing moves that were tried before. `id` is the last one. */
export function addMoves(tree: SideMove[], root: number, parent: number | null, moves: Move[]) {
  let all = tree;
  let id = parent;
  for (const move of moves) {
    const siblings = id === null ? linesFrom(all, root) : repliesTo(all, id);
    const known = siblings.find((m) => m.move.lan === move.lan);
    const next = known ?? { id: Math.max(0, ...all.map((m) => m.id)) + 1, move, parent: id, root };
    if (!known) all = [...all, next];
    id = next.id;
  }
  return { tree: all, id: id! };
}

/** Takes out a move and everything played after it. */
export const removeMove = (tree: SideMove[], id: number) =>
  tree.filter((m) => !pathTo(tree, m.id).some((p) => p.id === id));
