#!/usr/bin/env bash
# Builds and uploads the site. Usage: deploy/deploy.sh [ssh-host]
set -euo pipefail

HOST=${1:-lab}
ROOT=/var/www/chess.mirzohid.online
cd "$(dirname "$0")/.."

npm run build
find out -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.svg' \
  -o -name '*.txt' -o -name '*.wasm' \) -exec gzip -9 -k -f -n {} +

# The statistics service. Its database lives in a Docker volume and is kept.
ssh "$HOST" 'mkdir -p ~/chess-review-deploy/server'
rsync -rlt --delete --exclude node_modules --exclude '*.db*' server/ "$HOST:chess-review-deploy/server/"
ssh "$HOST" 'cd ~/chess-review-deploy/server && docker compose up -d --build --quiet-pull'

if ssh "$HOST" "test -w $ROOT"; then
  rsync -rltz --delete-after out/ "$HOST:$ROOT/"
  echo "Updated https://chess.mirzohid.online"
else
  # Not set up yet: leave everything where setup.sh expects it.
  ssh "$HOST" 'mkdir -p ~/chess-review-deploy/site'
  rsync -rltz --delete-after out/ "$HOST:chess-review-deploy/site/"
  rsync -lt deploy/nginx.conf deploy/setup.sh "$HOST:chess-review-deploy/"
  echo "Uploaded. Finish on the server with: sudo bash ~/chess-review-deploy/setup.sh"
fi
