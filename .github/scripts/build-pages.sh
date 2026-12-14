#!/usr/bin/env bash
# Baut die Pages-Seite: main liegt im Wurzelordner (echte App), dev unter /dev/ (Testversion mit Testdaten).
# Aufruf: build-pages.sh <ordner> <commit-sha> [dev]
set -euo pipefail
dir=$1; sha=$2; mode=${3:-}
index="$dir/index.html"
# Cache-Busting: neue Version nach jedem Deploy sofort laden.
sed -i "s|href=\"./styles.css\"|href=\"./styles.css?v=${sha}\"|; s|src=\"./app.js\"|src=\"./app.js?v=${sha}\"|" "$index"
grep -q "app.js?v=${sha}" "$index" && grep -q "styles.css?v=${sha}" "$index"
rm -rf "$dir/.git" "$dir/.github" "$dir/tests/node_modules" "$dir/node_modules" "$dir/.claude" "$dir/design" "$dir/mobile"
if [ "$mode" = dev ]; then
  # Supabase durch die Test-Fixture mit Testdaten ersetzen: keine echte Datenbank, kein Push.
  sed -i "s|<script src=\"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2\"></script>|<script src=\"./tests/scenarios.js?v=${sha}\"></script><script src=\"./demo/demo.js?v=${sha}\"></script><script src=\"./tests/supabase-fixture.js?v=${sha}\"></script>|" "$index"
  grep -q 'demo/demo.js' "$index"
  ! grep -q 'supabase-js@2' "$index"
  # Testversion bekommt das Kupfer-Logo, damit man sie auf dem Homescreen von der echten App unterscheidet.
  cp "$dir"/icons/dev/*.png "$dir/icons/"
  sed -i 's|"name": "Connoisseure"|"name": "Connoisseure DEV"|; s|"short_name": "Connoisseure"|"short_name": "Conn. DEV"|' "$dir/manifest.webmanifest"
fi
