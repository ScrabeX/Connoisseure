#!/usr/bin/env bash
# Spielt eine Sicherung in ein leeres Projekt ein, in dem alle Migrationen schon gelaufen sind: restore.sh <Datenbank-Adresse> <Datei>
# Alles oder nichts. Trigger bleiben dabei stumm, sonst bekämen alle die Mitteilungen von früher noch einmal.
set -euo pipefail
{ echo 'set session_replication_role = replica;'; pg_restore --data-only --no-owner --no-privileges --file - "$2"; } |
  psql -X -q -v ON_ERROR_STOP=1 --single-transaction "$1" > /dev/null
