#!/usr/bin/env bash
# Logical backup of the database (custom format, compressed).
#   DATABASE_URL=postgres://... scripts/backup.sh [output-dir]
# Schedule daily (cron / CI). Managed Postgres providers also keep their own
# point-in-time backups — this is the independent, portable copy.
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/tuitionhub-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$FILE" "$DATABASE_URL"
pg_restore --list "$FILE" > /dev/null   # sanity check: the archive is readable
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
