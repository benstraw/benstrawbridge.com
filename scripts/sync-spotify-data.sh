#!/usr/bin/env bash
# Sync Spotify play data from obsidian-music-garden into this repo.
# Usage: ./scripts/sync-spotify-data.sh [path/to/obsidian-music-garden]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
GARDEN_DIR="${1:-${REPO_ROOT}/../obsidian-music-garden}"
SPOTIFY_DATA="${REPO_ROOT}/data/spotify"

echo "Syncing Spotify data"
echo "  Garden: ${GARDEN_DIR}"
echo "  Target: ${SPOTIFY_DATA}"

if [[ ! -d "${GARDEN_DIR}/data/plays" ]]; then
  echo "ERROR: obsidian-music-garden not found or missing data/plays at ${GARDEN_DIR}"
  exit 1
fi

mkdir -p "${SPOTIFY_DATA}"

# Sync weekly play shards, except the week still in progress (ISO week, UTC).
# Only finished weeks are published; the current week's shard is picked up by
# the next sync once it has ended. The aggregator applies the same cutoff.
CURRENT_WEEK="$(date -u +%G-W%V)"
export SPOTIFY_CUTOFF_WEEK="${CURRENT_WEEK}"
echo "Syncing plays/ (holding back ${CURRENT_WEEK}, still in progress)..."
rsync -av --delete --exclude "${CURRENT_WEEK}.json" \
  "${GARDEN_DIR}/data/plays/" "${SPOTIFY_DATA}/plays/"

# Sync genres cache
echo "Syncing genres.json..."
cp "${GARDEN_DIR}/data/genres.json" "${SPOTIFY_DATA}/genres.json"

# Sync the weekly playlist index (one public Spotify playlist per finished
# week, created by the garden). Optional: /listening/playlists/ shows an empty
# state until the garden has written it.
if [[ -f "${GARDEN_DIR}/data/playlists.json" ]]; then
  echo "Syncing playlists.json..."
  cp "${GARDEN_DIR}/data/playlists.json" "${SPOTIFY_DATA}/playlists.json"
fi

# Sync Ben's Shazam playlist (tracks newest added first). Optional: the
# Shazam section on /listening/ and /listening/shazam/ hide or show an empty
# state without it.
if [[ -f "${GARDEN_DIR}/data/shazam.json" ]]; then
  echo "Syncing shazam.json..."
  cp "${GARDEN_DIR}/data/shazam.json" "${SPOTIFY_DATA}/shazam.json"
fi

# Preserve June 2024 snapshot on first run
if [[ -f "${SPOTIFY_DATA}/topArtists_first.json" && ! -f "${SPOTIFY_DATA}/snapshot-2024-06.json" ]]; then
  echo "Creating snapshot-2024-06.json from topArtists_first.json..."
  cp "${SPOTIFY_DATA}/topArtists_first.json" "${SPOTIFY_DATA}/snapshot-2024-06.json"
fi

# Aggregate into artists.json and weekly.json
echo "Aggregating..."
python3 "${SCRIPT_DIR}/aggregate_spotify.py"

echo "Done. Run 'git add data/spotify && git commit' to save."
