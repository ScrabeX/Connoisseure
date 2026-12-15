# Backend der nativen App

Eigenes Supabase-Projekt **Connoisseure-app** (`mdkgrmtobdjxtvatuirw`, eu-west-1). Völlig getrennt vom Backend der Web-App (`lgqglihtxpexuhndeimo`), das unverändert bleibt.

- Datenmodell und Plan: Leinwand „Datenmodell native App (ER-Diagramm)“ mit den Tafeln ER-Diagramm, Funktionen und Backend-Plan.
- Jede Änderung ist eine Migration in `migrations/`. Sie wird erst lokal getestet und dann auf das Projekt angewendet.
- Im Projekt sind automatische Rechte aus: Jede Tabelle braucht eigene `grant`s und RLS-Regeln in ihrer Migration.

## Stand

| Migration | Inhalt | Live |
| --- | --- | --- |
| `20261215150000_core_groups` | profiles (automatisch beim ersten Login), groups mit Regeln, group_members, group_invites, places, saved_places, RLS | ja, 15.12.2026 |
| `20261215150100_group_functions` | create_group, create_invite, preview_invite, join_group, revoke_invite, set_member_role, set_my_group_name, upsert_place | ja, 15.12.2026 |

Bewusst noch nicht drin, weil die Gruppe es erst entscheiden muss: Gruppe verlassen, Mitglied entfernen und Konto löschen.

## Lokal testen

Die Tests brauchen nur ein normales Postgres 16 und kein Supabase:

```sh
createdb t
psql -d t -f tests/stub_supabase.sql
for f in migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d t -f "$f"; done
psql -d t -f tests/groups_test.sql   # endet mit "ALLE TESTS OK"
```

`groups_test.sql` prüft unter anderem, dass Gruppe A nichts von Gruppe B sieht, dass nur Admins einladen und Rollen vergeben, dass die Merkliste privat ist und dass ein importiertes Mitglied per persönlicher Einladung übernommen werden kann.
