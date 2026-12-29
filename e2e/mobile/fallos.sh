#!/usr/bin/env bash
# La app apunta en el servidor los fallos que nadie ve (`report_error`). Si hay alguno, la prueba no pasa.
set -euo pipefail
found=$(docker exec supabase_db_barzen psql -U postgres -tA -F ' | ' -c 'select platform, screen, times, message from private.app_errors')
[ -z "$found" ] && exit 0
echo '::error::La app ha apuntado fallos:'
echo "$found"
exit 1
