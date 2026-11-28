#!/usr/bin/env bash
# Build and publish to https://persepolis.farzadsw.com/
#   ./deploy.sh            # uses the "server" host from ~/.ssh/config
#   ./deploy.sh other-host
# Static Vite build, served by Caddy from /var/www/persepolis. The Caddy block (with the
# access log that webstats counts visitors from) lives in ~/projects/website/deploy/Caddyfile.
set -euo pipefail

HOST="${1:-server}"
DEST="/var/www/persepolis"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$SRC"

# dist/ is gitignored, so always build rather than trusting whatever is on disk.
npm run build

# Guard: --delete against an empty dist would wipe the live site.
[ -s "$SRC/dist/index.html" ] || { echo "build produced no dist/index.html, refusing to deploy" >&2; exit 1; }

ssh "$HOST" "mkdir -p $DEST"
# Trailing slash on dist/ so the build lands at the web root, not in a subdir.
rsync -rlptz --delete --human-readable "$SRC/dist/" "$HOST:$DEST/"

echo
echo "Deployed. https://persepolis.farzadsw.com/"
