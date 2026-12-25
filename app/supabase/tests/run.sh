#!/usr/bin/env bash
# Prüft das Backend: jede *_test.sql läuft in einer frischen Datenbank mit Attrappen und allen Migrationen.
# Braucht nur ein laufendes Postgres 17 (wie live), Verbindung über PGHOST, PGPORT und PGUSER wie bei psql.
# Aufruf: run.sh               alle Tests
#         run.sh push groups   nur diese
# Endet mit Fehler, wenn psql einen meldet oder ein Test nicht mit der Zeile ALLE TESTS OK aufhört.
set -euo pipefail
cd "$(dirname "$0")/.."

base=connoisseure_test_base
db=connoisseure_test
export PGOPTIONS='--client-min-messages=warning'
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

tests=()
for name in "$@"; do tests+=("tests/${name}_test.sql"); done
[ $# -gt 0 ] || tests=(tests/*_test.sql)

# Attrappen und Migrationen einmal einspielen, jeder Test bekommt eine eigene Kopie davon.
dropdb --if-exists "$base"
createdb "$base"
run -d "$base" -f tests/stub_supabase.sql >/dev/null
for migration in migrations/*.sql; do
  run -1 -d "$base" -f "$migration" >/dev/null
done

failed=0
for test in "${tests[@]}"; do
  dropdb --if-exists "$db"
  createdb -T "$base" "$db"
  if out=$(run -At -d "$db" -f "$test") && [ "$(tail -n 1 <<<"$out")" = 'ALLE TESTS OK' ]; then
    echo "ok      $test"
  else
    echo "FEHLER  $test (letzte Zeile: $(tail -n 1 <<<"$out"))"
    failed=$((failed + 1))
  fi
done
dropdb "$db"
dropdb "$base"

echo "${#tests[@]} Testdateien, $failed mit Fehler"
[ "$failed" = 0 ]
