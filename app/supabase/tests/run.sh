#!/usr/bin/env bash
# Prüft das Backend: jede *_test.sql läuft in einer frischen Datenbank mit Attrappen und allen Migrationen.
# Braucht nur ein laufendes Postgres 17 (wie live), Verbindung über PGHOST, PGPORT und PGUSER wie bei psql.
# Aufruf: run.sh               alle Tests
#         run.sh push groups   nur diese
# Endet mit Fehler, wenn psql einen meldet, ein Test nicht mit der Zeile ALLE TESTS OK aufhört oder (nur bei allen Tests)
# ein Schlüssel aus types/errors.ts in keinem Test steht.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGOPTIONS='--client-min-messages=warning'
export PGTZ=UTC  # wie live: Dort ist „1 day“ immer 24 Stunden, auch bei der Zeitumstellung

base=connoisseure_test_base
db=connoisseure_test

tests=()
for name in "$@"; do tests+=("tests/${name}_test.sql"); done
[ $# -gt 0 ] || tests=(tests/*_test.sql)

tests/fresh_db.sh "$base"

failed=0
for test in "${tests[@]}"; do
  dropdb --if-exists "$db"
  createdb -T "$base" "$db"
  if out=$(psql -X -q -At -v ON_ERROR_STOP=1 -d "$db" -f "$test") && [ "$(tail -n 1 <<<"$out")" = 'ALLE TESTS OK' ]; then
    echo "ok      $test"
  else
    echo "FEHLER  $test (letzte Zeile: $(tail -n 1 <<<"$out"))"
    failed=$((failed + 1))
  fi
done
dropdb "$db"
dropdb "$base"

if [ $# -eq 0 ]; then
  while read -r key; do
    grep -q "'$key'" tests/*_test.sql || { echo "FEHLER  kein Test löst den Fehler $key aus"; failed=$((failed + 1)); }
  done < <(sed -nE 's/^  ([a-z_]+):.*/\1/p' types/errors.ts)
fi

echo "${#tests[@]} Testdateien, $failed Fehler"
[ "$failed" = 0 ]
