#!/usr/bin/env bash
# Runs on the server and installs one build sent by GitHub Actions. The key that
# GitHub holds can run only this (see "Automatic deploys" in the README):
#   tar -cz site server | ssh server "deploy <commit-sha>"
# It never replaces itself or compose.yml, so that key can change this app and
# nothing else on the machine. deploy.sh, run by hand, updates those two.
set -euo pipefail

ROOT=/var/www/chess.mirzohid.online
IMAGE=chess-review-stats
cd "$(dirname "$0")"

if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
  echo "usage: deploy <40-character commit sha>, with the build on standard input" >&2
  exit 2
fi
SHA=${BASH_REMATCH[1]}

exec 9>.deploy.lock
flock -w 120 9 || { echo "Another deploy is running." >&2; exit 1; }

work=$(mktemp -d incoming.XXXXXX)
trap 'rm -rf "$work"' EXIT
head -c 200M | tar -xz --no-same-owner --no-same-permissions -C "$work"
if [ -n "$(find "$work" ! -type f ! -type d -print -quit)" ]; then
  echo "The build holds something other than files and folders." >&2
  exit 1
fi
for file in site/index.html site/version.txt server/server.js server/Dockerfile; do
  [ -s "$work/$file" ] || { echo "The build has no $file." >&2; exit 1; }
done
[ "$(cat "$work/site/version.txt")" = "$SHA" ] || { echo "The build is for another commit." >&2; exit 1; }

healthy() {
  for _ in $(seq 30); do
    curl -fs -o /dev/null -m 3 http://127.0.0.1:3500/admin/login && return 0
    sleep 1
  done
  return 1
}

# The statistics service first: if it fails, the site is left as it was.
oldest=$(docker image inspect -f '{{.Id}}' "$IMAGE:rollback" 2>/dev/null || true)
docker tag "$IMAGE:latest" "$IMAGE:rollback"
rsync -rlt --delete --exclude compose.yml "$work/server/" server/
if ! (cd server && docker compose up -d --build --quiet-pull) || ! healthy; then
  echo "The statistics service did not start, so the previous version is back." >&2
  docker tag "$IMAGE:rollback" "$IMAGE:latest"
  (cd server && docker compose up -d --no-build)
  exit 1
fi
if [ -n "$oldest" ]; then docker rmi "$oldest" >/dev/null 2>&1 || true; fi

rsync -rlt --delete-after "$work/site/" "$ROOT/"
echo "Deployed $SHA"
