// Regenerates public/chess/openings.json from the lichess-org/chess-openings
// TSV files (CC0): https://github.com/lichess-org/chess-openings
//
//   node scripts/build-openings.mjs <folder containing a.tsv … e.tsv>
//
// Output maps each position to "ECO Name", or to "" when the position is only
// a stepping stone on the way to a named line (still counts as book).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";

const dir = process.argv[2];
if (!dir) throw new Error("Pass the folder that holds a.tsv … e.tsv");

const book = {};
for (const file of ["a", "b", "c", "d", "e"]) {
  const rows = readFileSync(join(dir, `${file}.tsv`), "utf8").trim().split("\n").slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split("\t");
    const chess = new Chess();
    for (const token of pgn.trim().split(/\s+/)) {
      if (/^\d+\.+$/.test(token)) continue;
      chess.move(token);
      // Position identity: everything but the move counters.
      book[chess.fen().split(" ").slice(0, 4).join(" ")] ??= "";
    }
    book[chess.fen().split(" ").slice(0, 4).join(" ")] = `${eco} ${name}`;
  }
}

writeFileSync(new URL("../public/chess/openings.json", import.meta.url), JSON.stringify(book));
console.log(`${Object.keys(book).length} book positions`);
