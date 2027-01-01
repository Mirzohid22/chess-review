#!/usr/bin/env bash
# Builds and uploads the site. Usage: deploy/deploy.sh [ssh-host]
set -euo pipefail

HOST=${1:-lab}
ROOT=/var/www/chess.mirzohid.online
cd "$(dirname "$0")/.."

npm run build
git rev-parse HEAD > out/version.txt
deploy/compress.sh

# The statistics service. Its database lives in a Docker volume and is kept.
ssh "$HOST" 'mkdir -p ~/chess-review-deploy/server'
rsync -lpt deploy/nginx.conf deploy/setup.sh deploy/ci-deploy.sh "$HOST:chess-review-deploy/"
rsync -rlt --delete --exclude node_modules --exclude '*.db*' server/ "$HOST:chess-review-deploy/server/"
ssh "$HOST" 'cd ~/chess-review-deploy/server && docker compose up -d --build --quiet-pull'

if ssh "$HOST" "test -w $ROOT"; then
  rsync -rltz --delete-after out/ "$HOST:$ROOT/"
  echo "Updated https://chess.mirzohid.online"
else
  # Not set up yet: leave everything where setup.sh expects it.
  ssh "$HOST" 'mkdir -p ~/chess-review-deploy/site'
  rsync -rltz --delete-after out/ "$HOST:chess-review-deploy/site/"
  echo "Uploaded. Finish on the server with: sudo bash ~/chess-review-deploy/setup.sh"
fi
