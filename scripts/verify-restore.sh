#!/usr/bin/env bash
# Restore drill: back up SOURCE, restore into an empty SCRATCH database, compare row counts
# for every table. Run monthly and before risky migrations; record the result in the runbook.
#   SOURCE_URL=postgres://.../tuition SCRATCH_URL=postgres://.../restore_check scripts/verify-restore.sh
set -euo pipefail
: "${SOURCE_URL:?set SOURCE_URL}" "${SCRATCH_URL:?set SCRATCH_URL (an EMPTY database)}"
TMP="$(mktemp -d)"
DATABASE_URL="$SOURCE_URL" "$(dirname "$0")/backup.sh" "$TMP"
"$(dirname "$0")/restore.sh" "$(ls "$TMP"/*.dump)" "$SCRATCH_URL"

COUNT_SQL="SELECT string_agg(t || '=' || n, ' ' ORDER BY t) FROM (
  SELECT table_name AS t, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint AS n
  FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') s;"
SRC="$(psql "$SOURCE_URL" -tAc "$COUNT_SQL")"
DST="$(psql "$SCRATCH_URL" -tAc "$COUNT_SQL")"
if [ "$SRC" = "$DST" ]; then
  echo "RESTORE OK — $(echo "$SRC" | wc -w) tables match:"; echo "$SRC" | tr ' ' '\n' | sed 's/^/  /'
else
  echo "RESTORE MISMATCH"; diff <(echo "$SRC" | tr ' ' '\n') <(echo "$DST" | tr ' ' '\n'); exit 1
fi
