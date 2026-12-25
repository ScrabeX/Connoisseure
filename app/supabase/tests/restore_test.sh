#!/usr/bin/env bash
# Übt den Ernstfall: große Testgruppe anlegen, sichern, in eine leere Datenbank zurückspielen, jede Tabelle vergleichen.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGOPTIONS='--client-min-messages=warning'
dir=$(mktemp -d); trap 'rm -r "$dir"' EXIT
tests/fresh_db.sh connoisseure_alt
tests/fresh_db.sh connoisseure_neu
psql -X -q -v ON_ERROR_STOP=1 -d connoisseure_alt -f seed/last.sql > /dev/null
ops/backup.sh "dbname=connoisseure_alt" "$dir/app.dump"
ops/restore.sh "dbname=connoisseure_neu" "$dir/app.dump"
sums() {
  psql -X -At -d "$1" -c "select format('select %L, count(*), md5(string_agg(md5(x::text), '''' order by md5(x::text))) from %s x;', c.oid::regclass, c.oid::regclass)
    from pg_class c where relkind = 'r' and (relnamespace = 'public'::regnamespace or c.oid in ('private.places'::regclass, 'private.place_owners'::regclass, 'private.guest_links'::regclass, 'auth.users'::regclass))
    order by c.oid::regclass::text" | psql -X -At -d "$1"
}
sums connoisseure_alt > "$dir/alt"; sums connoisseure_neu > "$dir/neu"
diff "$dir/alt" "$dir/neu" && awk -F'|' '{ n += $2 } END { if (n < 1000) exit 1; print "Zurückgespielt und verglichen: " NR " Tabellen, " n " Zeilen" }' "$dir/alt"
