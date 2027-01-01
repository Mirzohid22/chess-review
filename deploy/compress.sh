#!/usr/bin/env bash
# Makes the .gz files that nginx serves, so nothing is compressed per visit.
set -euo pipefail
cd "$(dirname "$0")/.."
find out -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.svg' \
  -o -name '*.txt' -o -name '*.wasm' \) ! -name version.txt -exec gzip -9 -k -f -n {} +
