# Webseite der nativen App

Statische Seiten ohne Bauschritt, alles in `public/`:

- `/g/<Code>`: Ein Gast bewertet das Festmahl, ohne App und ohne Konto (`guest_meal`, `submit_guest_rating`).
- `/i/<Code>`: Einladung in eine Gruppe. Mit installierter App öffnet das Handy den Link gleich dort, sonst zeigt die Seite den Code.
- `/konto-loeschen/`, `/impressum/`, `/datenschutz/`, `/agb/`: feste Seiten, die Rechtstexte fehlen noch.

Auf deutschen Handys ist alles Deutsch, sonst Englisch: im Code `t('Hallo', 'Hello')`, in festen Seiten beide Fassungen mit `lang`.
Impressum, Datenschutz und Nutzungsbedingungen gibt es bis zu den fertigen Rechtstexten nur auf Deutsch.

Name, Adresse des Backends, Store-Links und Hilfe-Adresse stehen nur in `public/config.js`. Farben, Schriften und Pott kommen aus dem
Design der App (`mobile/src/components`).

```sh
node app/web/test/server.cjs   # ansehen: http://localhost:8788/g/ABCD2345
node app/web/test/pages.cjs    # jeder Zustand im Browser, läuft auch bei jedem Pull Request
```

## Noch offen, sobald die Konten da sind

1. Cloudflare: Projekt mit diesem Repo verbinden, Wurzelordner `app/web`. Kein Bauschritt, kein Schlüssel, `wrangler.jsonc` reicht.
2. Domain, sobald der Name feststeht, und die weitergeleitete Hilfe-Adresse (`mail` in `config.js`, verlangt Google Play).
3. `/.well-known/apple-app-site-association` (Team-ID von Apple) und `/.well-known/assetlinks.json` (Abdruck des
   Android-Schlüssels), damit die Links gleich die App öffnen.
4. Store-Links in `config.js` und die Texte für Impressum, Datenschutz und Nutzungsbedingungen.
