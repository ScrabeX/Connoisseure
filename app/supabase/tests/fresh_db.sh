#!/usr/bin/env bash
# Legt eine frische Datenbank mit Attrappen und allen Migrationen an. Aufruf: fresh_db.sh <name>
# Gibt es sie schon, wird sie ersetzt. Verbindung über PGHOST, PGPORT und PGUSER wie bei psql.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGOPTIONS='--client-min-messages=warning'
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@" >/dev/null; }

db=$1
dropdb --if-exists "$db"
createdb "$db"
run -f tests/stub_supabase.sql
for migration in migrations/*.sql; do run -1 -f "$migration"; done
