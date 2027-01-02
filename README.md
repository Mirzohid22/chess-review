# Chess Game Review

[![CI/CD](https://github.com/Mirzohid22/chess-review/actions/workflows/ci.yml/badge.svg)](https://github.com/Mirzohid22/chess-review/actions/workflows/ci.yml)

Load a Chess.com or Lichess game, or paste a PGN, and get every move graded by Stockfish: accuracy, brilliant moves and
blunders, an evaluation bar, and a rating estimate. The engine runs in the visitor's browser.

**Live at [chess.mirzohid.online](https://chess.mirzohid.online).** Not affiliated with Chess.com or Lichess.

## Develop

```bash
npm ci
npm ci --prefix server
npm run dev
```

`npm run lint`, `npm test` and `npm run build` are what CI checks.

## Where things are

- `src/review/analysis.ts`: move grades, accuracy and comments
- `src/review/engine.ts`: the pool of Stockfish workers
- `src/review/chesscom.ts`, `src/review/lichess.ts`: the two sites' public APIs
- `src/review/uz.ts`: every text in English and Uzbek; `i18n.ts` picks the language
- `src/review/theme.ts`, `src/app/globals.css`: the light and dark themes
- `scripts/build-openings.mjs`: regenerates the opening book

## Third-party assets

Stockfish.js is GPL-3.0; keep its licence and the on-page credit when deploying.
Sources for the engine, pieces and openings are in `public/chess/README.md`.
Sound sources are in `public/sounds/README.md` (CC0).
Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT).
The admin page uses [Nunito](https://github.com/googlefonts/nunito) (SIL Open Font License 1.1).

## Deploying

`deploy/deploy.sh` builds the site and uploads it to the server (`lab` by default). The first time, add a DNS
record for chess.mirzohid.online, run the script, then run `sudo bash ~/chess-review-deploy/setup.sh` on the
server to create the nginx site and its certificate. After that, `deploy/deploy.sh` alone publishes an update.

### Automatic deploys

GitHub Actions checks every push and pull request, and sends each push to `main` that passes to the server. Its
SSH key can run only `deploy/ci-deploy.sh` there, through this line in the server's `~/.ssh/authorized_keys`:

```
restrict,command="/home/USER/chess-review-deploy/ci-deploy.sh" ssh-ed25519 …
```

The `production` environment on GitHub holds the secrets `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and
`DEPLOY_HOST`, and the variable `DEPLOY_USER`. Deploys run only while the repository variable `DEPLOY_ENABLED` is `true`. Changes to
`ci-deploy.sh`, `compose.yml`, `nginx.conf` and `setup.sh` are not deployed automatically: run `deploy/deploy.sh`.

## Visitor statistics

`server/` is a small Node service that records visits, accounts chosen and games reviewed in SQLite, and shows them
at `/admin`, behind a sign-in page. `deploy/setup.sh` sets the password; run it again to change it, which also signs
everyone out. A sign-in lasts 7 days, and five wrong guesses lock an address out for 15 minutes. IP addresses
are erased after 90 days, as the site's footer says. Countries come from DB-IP (CC BY 4.0).

To try it locally: `npm --prefix server ci`, then `npm run stats` beside `npm run dev`, and open `/admin`. That
skips the password; the sign-in page is at `/admin/login`.

## Author and contact

Made by [Mirzohid Salimov](https://www.mirzohid.online). Report problems and suggest ideas in
[Issues](https://github.com/Mirzohid22/chess-review/issues), or write on
[Telegram](https://t.me/mirzohidsalimov) or [LinkedIn](https://www.linkedin.com/in/mirzohid-salimov/).
