#!/usr/bin/env bash
# Sichert die Daten der App in eine Datei: backup.sh <Datenbank-Adresse> <Datei>. Fotos liegen woanders, siehe app-backup.yml.
# Nicht dabei ist, was die Migrationen selbst anlegen (Texte, Ereignisse, app_config) und was nur kurz lebt (Warteschlangen, Zähler).
set -euo pipefail
pg_dump "$1" -Fc --data-only --no-owner --no-privileges --file "$2" \
  --table='public.*' --table=private.places --table=private.place_owners --table=private.guest_links --table=private.legacy_saved \
  --table=auth.users --table=auth.identities
