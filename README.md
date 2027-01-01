# Chess Game Review

Load a Chess.com game or paste a PGN and get every move graded by Stockfish.
Everything runs in the visitor's browser: there is no backend and no API key.

## Develop

```bash
npm install
npm run dev
```

## Deploy

`npm run build` writes a static site to `out/`. On Vercel, import the repository
and keep the default settings. Any other static host can serve `out/` from the
root of a domain.

## Where things are

- `src/review/analysis.ts`: move grades, accuracy and comments
- `src/review/engine.ts`: the pool of Stockfish workers
- `src/review/chesscom.ts`: Chess.com's public API
- `scripts/build-openings.mjs`: regenerates the opening book

## Third-party assets

Stockfish.js is GPL-3.0; keep its licence and the on-page credit when deploying.
Sources for the engine, pieces and openings are in `public/chess/README.md`.
Sound sources are in `public/sounds/README.md` (CC0).
Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT).

## Deploying

`deploy/deploy.sh` builds the site and uploads it to the server (`lab` by default). The first time, add a DNS
record for chess.mirzohid.online, run the script, then run `sudo bash ~/chess-review-deploy/setup.sh` on the
server to create the nginx site and its certificate. After that, `deploy/deploy.sh` alone publishes an update.

## Visitor statistics

`server/` is a small Node service that records visits, accounts chosen and games reviewed in SQLite, and shows them
at `/admin`, behind a sign-in page. `deploy/setup.sh` sets the password; run it again to change it, which also signs
everyone out. A sign-in lasts 7 days, and five wrong guesses lock an address out for 15 minutes. IP addresses are erased after 90 days, as
the site's footer says. Countries come from DB-IP (CC BY 4.0).

To try it locally: `npm --prefix server ci`, then `npm run stats` beside `npm run dev`, and open `/admin`. That
skips the password; the sign-in page is at `/admin/login`.
