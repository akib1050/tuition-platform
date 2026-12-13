#!/usr/bin/env bash
# Restore a backup into a database. DESTRUCTIVE for the target: existing objects are replaced.
#   scripts/restore.sh <backup.dump> <target-database-url>
set -euo pipefail
FILE="${1:?usage: restore.sh <backup.dump> <target-database-url>}"
TARGET="${2:?usage: restore.sh <backup.dump> <target-database-url>}"
pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error --dbname="$TARGET" "$FILE"
echo "Restored $FILE"
