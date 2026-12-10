# Connoisseure

Statisches Frontend. `index.html`, `styles.css`, `app.js` und das lokale Auswahlpfeil-Icon `chevron.svg` liegen im Repository-Root; ein Build-Schritt ist nicht erforderlich. Die Oberfläche verwendet lokale SVG-Icons und Systemschriften, ohne zusätzliche UI-CDNs.

## Bedienung

Unter 1024 px gibt es eine einzige feste Navigation für **Dashboard**, **Historie**, **Merkliste** und **Statistik**. Das Kontosymbol im Kopfbereich öffnet das ausgewählte Profil, **Vorname wechseln** und **Abmelden**; auf größeren Bildschirmen liegen diese Aktionen in der Seitenleiste. Offene Fressungen stehen vor den abgeschlossenen Erlebnissen und Kennzahlen.

Während einer laufenden Fressung bleiben alle Bewertungen verborgen, bis das aktuell ausgewählte Mitglied selbst bewertet hat. Danach werden die eigene und alle bisher abgegebenen Bewertungen sichtbar, ohne auf die übrigen Teilnehmenden zu warten. Wer nicht teilnimmt, sieht sie erst nach Abschluss. Restaurant-Durchschnitte erscheinen weiterhin erst nach Abschluss; der Abgabestatus der Teilnehmenden bleibt sichtbar. Auch beim Vornamenwechsel und Zurücknavigieren wird die Anzeige für das aktuell ausgewählte Mitglied aktualisiert.

Fressungen entstehen normalerweise über **Vorschlag und Entscheidung**. Direkt anlegen lässt sich nur eine **Fressung ohne Abstimmung** (Option „Ohne Abstimmung“, wenn sich die Gruppe schon geeinigt hat; die anlegende Person startet sie) oder eine **neutrale Fressung** (ohne persönlichen Ersteller, jedes aktive Mitglied kann sie starten, ihre Bewertungen zählen zum Restaurant- und Gruppen-Score, aber nicht zu den persönlichen Empfehlungsstatistiken).

**Merkliste und Vorschlag:** Die **Merkliste** ist privat pro Profil und erscheint weder im Dashboard noch in der Historie. Über **Fressung vorschlagen** (Dashboard/Historie) wird ein Restaurant neu angelegt, landet automatisch auf der eigenen Merkliste und ist zugleich der Vorschlag für die nächste Fressung. Alternativ lässt sich ein bestehender Merkliste-Eintrag mit **Vorschlagen** vorschlagen. Jede Person hat höchstens **einen** Vorschlag; ein neuer ersetzt den bisherigen. Mit **Vorschlag zurückziehen** (Merkliste oder Dashboard) nimmt man ihn zurück, das Löschen des Merkliste-Eintrags entfernt ihn ebenfalls. Während einer laufenden Abstimmung sind Änderungen an Vorschlägen gesperrt.

**Fressung entscheiden:** Alle Vorschläge stehen im Dashboard unter **Nächste Fressung entscheiden**. Mit **Für Fressung entscheiden** wählt man **Abstimmung starten** (jede Person stimmt für einen Vorschlag, die Stimme lässt sich ändern; **Abstimmung beenden** nimmt den Sieger, bei Gleichstand entscheidet das Los; mindestens zwei Vorschläge nötig) oder **Zufällig entscheiden** (die Person, die zuletzt eine Fressung vorgeschlagen hat, ist ausgenommen). Das Ergebnis wird eine normale ausstehende Fressung, die der Vorschlagende startet; danach ist die Vorschlagsliste leer. **Ausstehende Fressungen abbrechen:** Wer eine noch nicht gestartete Fressung angelegt oder per Entscheidung bekommen hat (z. B. weil es keinen Tisch gab), kann sie mit **Fressung abbrechen** zurückziehen; neutrale Fressungen darf jede aktive Person abbrechen. Das Restaurant liegt danach wieder auf der Merkliste des Erstellers. Gestartete Fressungen lassen sich nicht abbrechen. Voraussetzung sind die Migrationen `20261114110000_cancel_waiting_meal.sql`, `20261114100000_allow_direct_group_meal.sql` (erlaubt das direkte Anlegen wieder), `20261112090000_fressung_decision.sql` `20261113090000_one_proposal_per_member.sql` und `20261113100000_migrate_waiting_meals_to_proposals.sql` (überführt alte, nie gestartete Direkt-Fressungen auf die Merkliste ihres Erstellers; der neueste wird dessen Vorschlag).

**Regel-Abstimmung:** Über Gruppenregeln wird direkt in der App abgestimmt statt per WhatsApp. Läuft eine Abstimmung, steht sie im Dashboard unter **Regel-Abstimmung** und öffnet die Ansicht `#rules`. Jede Frage hat feste Optionen (A, B, C …); pro Person und Frage gibt es eine Stimme, die sich ändern oder mit **Stimme zurücknehmen** zurückziehen lässt. Die Ergebnisse einer Frage (Stimmen, wer was gewählt hat, „Vorne“/„Gleichstand“) sieht man erst nach der eigenen Stimme. Unter **Anmerkungen** kann jede Person Ideen oder Einwände schreiben und eigene wieder löschen. **Offen für mich** blendet beantwortete Fragen aus, die Teilnehmerliste zeigt, wer wie weit ist, und offene Fragen zählen im Dashboard-Badge mit. Jedes aktive Mitglied kann die Abstimmung **beenden** (danach sind alle Ergebnisse sichtbar und es wird nicht mehr abgestimmt) und wieder öffnen. Beendete Abstimmungen bleiben 30 Tage sichtbar. Voraussetzung ist die Migration `20261210150000_rule_polls.sql`; sie legt auch die erste Abstimmung „Fressungs-Rotation: Ausnahmefälle“ mit 22 Fragen an. Ohne sie läuft die App weiter, nur ohne Regel-Abstimmung. Weitere Abstimmungen entstehen derzeit per SQL (Einträge in `rule_polls`, `rule_poll_questions`, `rule_poll_options`).

Die vier Bewertungskategorien erlauben weiterhin 0 bis 5 Sterne in 0,5er-Schritten: links auf einen Stern tippen für den halben Wert, rechts für den ganzen Wert; **0** setzt null Sterne. Mit Tab wird jede Kategorie erreicht, Pfeiltasten ändern den Wert um 0,5, **Pos1** setzt 0 und **Ende** setzt 5. Enter/Leertaste auf einem Stern wählt den ganzen Wert. Aktueller Wert und Halbsterne bleiben sichtbar. Dialoge unterstützen Escape, halten den Tastaturfokus und geben ihn beim Schließen zurück. Fehlermeldungen bleiben bis zur nächsten Aktion beziehungsweise bis zum Schließen sichtbar.

**Fotos:** Beim Bewerten kann jede Person optional **ein** Foto anhängen. Es wird im Browser auf höchstens 1600 px an der längsten Seite verkleinert und als JPEG gespeichert (meist 150 bis 450 KB; iPhone-HEIC wird dabei zu JPEG). Fotos liegen im privaten Supabase-Storage-Bucket `rating-photos` und werden über kurzlebige signierte URLs angezeigt. Sie folgen derselben Sichtbarkeitsregel wie die Bewertungen. Wer ohne Foto bewertet hat, kann in den Details der Fressung bei der eigenen Bewertung **Foto hinzufügen**. Tippen auf ein Foto öffnet die Vollbildansicht: Wischen (oder Pfeiltasten) blättert durch die Fotos, darunter stehen wer, welches Restaurant und welches Datum, und **Zur Fressung** springt in die Details.

**Fotogalerie:** In der **Historie** schaltet der Reiter **Fotos** (`#photos`) auf eine Galerie aller Fotos, nach Fressung gruppiert und neueste zuerst. Fressungen mit mehreren Fotos zeigen in den Details zusätzlich ein eigenes Foto-Raster. Es erscheinen nur Fotos von Fressungen, die abgeschlossen sind oder die man selbst schon bewertet hat; die übrigen werden nur gezählt und nie angefragt. Beim Hochladen entsteht neben dem Foto ein Vorschaubild (`…-thumb.jpg`, 480 px, meist 30 bis 60 KB), das Raster und Bewertungen nutzen; ältere Fotos ohne Vorschaubild werden in voller Größe gezeigt. Bilder werden erst geladen, wenn sie in die Nähe des sichtbaren Bereichs kommen, signierte URLs gelten einen Tag und werden lokal gemerkt, damit der Browser-Cache greift. Keine neue Migration nötig.

Voraussetzung ist die Migration `20261210090000_rating_photos.sql`; ohne sie läuft die App weiter, nur ohne Foto-Feld.

**Karte:** In der **Historie** führt der Reiter **Karte** (neben **Fressungen** und **Fotos**) zu einer Karte aller abgeschlossenen Fressungen (auch direkt über `#map`). Jedes Restaurant ist ein Pin mit seinem Restaurant-Score; die Farbe zeigt die Stufe (ab 4,5 / ab 3,5 / ab 2,5 / darunter / ohne Score). Mehrere Besuche im selben Restaurant teilen sich einen Pin (z. B. „2×“), der Pin zeigt dann den Durchschnitt. Tippen auf den Pin zeigt Name und Besuche; ein Tipp auf einen Besuch öffnet die Fressung. Die Karte nutzt Leaflet (lädt erst beim Öffnen) mit den Standard-Kacheln von OpenStreetMap (ohne API-Key, leicht entsättigt, damit sie zu den Farben der App passen). Standorte kommen aus `meals.latitude/longitude`, sonst aus dem Kartenlink (OSM `mlat/mlon`, Google-Maps-`@lat,lon`), sonst sucht die App einmalig per Nominatim nach „Restaurant, Ort“ (höchstens 1 Anfrage pro Sekunde, Ergebnis im Browser gemerkt). Gefundene Standorte schreibt sie über `set_meal_location` zurück, das nur leere Felder füllt. Fressungen ohne Standort stehen unter der Karte. Voraussetzung ist die Migration `20261210120000_meal_locations.sql` (Spalten, Trigger für neue Fressungen, einmaliges Nachtragen aus vorhandenen OSM-Links); ohne sie läuft die Karte trotzdem, merkt sich gesuchte Standorte dann aber nur pro Gerät.

**Gastkritiker:** Wer nur einmal mit dabei ist, wird als **Gast** eingetragen statt als Mitglied: beim Start im Feld **Gäste** (danach geht es direkt in die Details) oder während der laufenden Fressung in den Details über **Gast hinzufügen**. Für jeden Gast gibt es einen **Gastlink** (`…/#gast/<token>`, über **Gastlink** neben dem Namen, teilen oder kopieren). Damit bewertet der Gast auf seinem eigenen Handy, ohne Gruppen-PIN und ohne Zugriff auf den Rest der App; der Link gilt nur für diese Fressung, nur solange sie läuft und nur einmal. Notfalls kann ein Mitglied über **Stattdessen hier auf meinem Handy bewerten** auch auf dem eigenen Handy für den Gast bewerten (dann auch mit Foto). Gäste stehen nicht in der Vornamen-Auswahl, nicht im Leaderboard und nicht in den Mitgliederstatistiken; ihre Bewertungen sind mit **Gast** markiert und **zählen in den Restaurant-Score**. Kommt derselbe Gast (gleicher Name) wieder, wird sein Eintrag wiederverwendet. Ein Gast darf nicht so heißen wie ein Mitglied. Voraussetzung ist die Migration `20261210170000_meal_guests.sql` (Spalte `members.is_guest`, Tabelle `meal_guest_links`, RPCs `add_meal_guest`, `meal_guest_link` sowie `guest_meal` und `submit_guest_rating`, die für nicht angemeldete Gäste freigegeben sind und nur den Token prüfen); ohne sie läuft die App weiter, nur ohne Gäste.

**Jetzt anrufen:** Ausstehende Fressungen und Vorschläge zeigen einen Button **Jetzt anrufen** (`tel:`-Link) zum Reservieren, dazu Website und Öffnungszeiten; auf dem Dashboard hat die wartende Fressung einen kleinen **Anrufen**-Button, abgeschlossene Fressungen zeigen die Nummer dezent in den Details. Die Daten kommen beim ersten Öffnen aus OpenStreetMap: per Overpass-API rund um den Standort (80 m, der Name muss passen, sonst nur ein einzelnes Lokal direkt am Punkt), ohne Standort einmalig per Nominatim („Name, Ort“). Das Ergebnis, auch „nichts gefunden“, wird gespeichert und nicht erneut abgefragt (nach 30 Tagen ohne Treffer wird noch einmal gesucht). Findet OSM nichts, steht dort „Keine Telefonnummer in OpenStreetMap.“ (eine Handeingabe gibt es bewusst nicht). Gespeichert wird pro Restaurant (Name + Ort), Vorschlag, Merkliste und alle Fressungen im selben Restaurant teilen sich also die Daten. Voraussetzung ist die Migration `20261210160000_restaurant_contacts.sql` (Tabelle `restaurant_contacts`, RPC `set_restaurant_contact`); ohne sie funktioniert der Button trotzdem, die Daten bleiben dann aber nur auf dem jeweiligen Gerät.

Für den Restaurant-Score, Gruppen-Durchschnitt und das Leaderboard wird **Essen dreifach** gewichtet; Service, Ambiente und Preis-Leistung zählen jeweils einfach. Die Einzelwerte der Kategorien bleiben unverändert. Die Gewichtung ist bei Essen mit `x3` markiert.

Goldene Fokusrahmen werden nicht verwendet. Bei Tastaturbedienung markieren dezente Unterstreichungen beziehungsweise Hintergrundtöne den aktiven Control; automatischer Fokus, Mausklicks und Touch erzeugen keine zusätzlichen Markierungsrahmen. Formularränder und die Auswahl der Teilnehmenden bleiben erhalten.

## Lokale Oberflächenprüfung

### Website lokal im Browser ansehen

Wechsle zuerst in den Branch, den du prüfen möchtest (zum Beispiel `git switch dev`). Im Repository-Ordner startest du dann in PowerShell den statischen Webserver:

```powershell
py -m http.server 8500
```

Öffne `http://localhost:8500` im Browser. Nach Änderungen an `index.html`, `styles.css` oder `app.js` kannst du die Seite neu laden; ein Build-Schritt ist nicht erforderlich. Mit **Strg+C** im Terminal beendest du den Server. Der Preview ist nur auf deinem Rechner erreichbar.

Wichtig: Die lokal gestartete Website verwendet bei Login und Aktionen weiterhin das konfigurierte Supabase-Projekt. Für isolierte UI-Prüfungen ohne echte Datenbankaktionen nutze die nachfolgend beschriebenen Browserchecks; sie ersetzen Supabase, Photon, Nominatim und die OSM-Karte durch Testdaten.

Die Website selbst benötigt keine npm-Abhängigkeiten. Die optionalen Browserchecks in `tests/` nutzen nur Playwright als Entwicklungswerkzeug:

```powershell
npm ci --prefix tests
node --check app.js
npm --prefix tests run check
```

Standardmäßig wird ein lokal installiertes Microsoft Edge verwendet. Für andere Chromium-Installationen kann `BROWSER_CHANNEL` z. B. auf `chrome` gesetzt werden. Der WebKit-Test ist separat möglich:

```powershell
Set-Location tests
npx playwright install webkit
$env:BROWSER_ENGINE = 'webkit'
npm run check
```

Für Firefox analog `npx playwright install firefox` ausführen und `BROWSER_ENGINE` auf `firefox` setzen. Firefox wird bei mobilen Breiten mit schmalem Viewport und Touch-Unterstützung geprüft, nicht mit einer emulierten mobilen Browser-Engine. `FOCUS_ONLY=1` beschränkt den Lauf auf die Fokusrahmen-Regressionsfälle bei 390 und 1440 px.

`CHECK_FILTER` beschränkt den Lauf auf Prüfgruppen, deren Namen den angegebenen Text enthalten. Die Bewertungs-Sichtbarkeit lässt sich gezielt mit `$env:CHECK_FILTER = 'submitted reviews'` und `npm --prefix tests run check` aus dem Repository-Root prüfen; danach `$env:CHECK_FILTER = ''` für den vollständigen Lauf setzen. Diese Fälle prüfen bei 390 und 1440 px die Sperre bis zur eigenen Abgabe, sofortige Freigabe bereits eingegangener Bewertungen, Nichtteilnehmende, Vornamenwechsel/Zurücknavigation sowie die endgültige Freigabe aller Bewertungen nach Abschluss.

Der Check startet und beendet seinen eigenen lokalen HTTP-Server unter einem simulierten `/Connoisseure/`-Unterpfad. Sämtliche externen Anfragen werden abgefangen: Supabase wird durch synthetische Mitglieder/Fressungen und RPC-Fixtures ersetzt, Photon, Nominatim und die OSM-Karte durch lokale Antworten. Es werden keine echten Logins, Datenänderungen oder öffentlichen Suchanfragen ausgeführt. Geprüft werden Ansichten und Dialoge bei 320, 375, 390, 768, 1024 und 1440 px, Overflow, Button-Zentrierung/44-px-Touchziele, Fokus/Navigation, Halbsternwerte, persönlicher und neutraler Fressungsablauf, profileigene Merkliste und Freigabe, Rechte, Durchschnittswerte/Ranking, Mitglieder-Lade-Race sowie OSM-Vorschläge, manuelle Nominatim-Suche und deren Cache/Cooldown. Screenshots und `report.json` landen im temporären Ordner `connoisseure-ui-checks`; `SCREENSHOT_DIR` kann einen anderen Ausgabeordner festlegen.

Die kurzen Viewport-Checks simulieren den verbleibenden Platz bei geöffneter Bildschirmtastatur. Sie ersetzen keinen Test auf einem physischen iOS-/Android-Gerät oder mit einem Screenreader.

## Veröffentlichung mit GitHub Pages

Beim Deploy hängt der Workflow die Commit-ID als Version an `styles.css` und `app.js` (`?v=<SHA>`), damit Browser nach jedem Release sofort die neuen Dateien laden und niemand den Cache leeren muss. Nur `index.html` selbst kann bis zu etwa 10 Minuten zwischengespeichert bleiben.

1. In GitHub **Settings → Pages** öffnen.
2. Unter **Build and deployment → Source** die Option **GitHub Actions** auswählen.
3. Änderungen nach `main` pushen. Der Workflow **Deploy static site to GitHub Pages** veröffentlicht die Seite; alternativ lässt er sich unter **Actions** manuell starten.

Die Projektseite ist anschließend unter `https://scrabex.github.io/Connoisseure/` erreichbar. Das Frontend verwendet derzeit keine root-absoluten Asset- oder Navigationspfade und funktioniert daher auch unter dem Repository-Unterpfad.

Der Pages-Workflow veröffentlicht nur Änderungen auf `main`; Pushes auf `dev` aktualisieren die öffentliche Projektseite nicht.

## Supabase

Das Frontend verwendet Supabase JS v2 über ein Browser-CDN und die öffentliche Publishable-Key-Konfiguration direkt in `app.js`. Es enthält weder den Gruppen-PIN noch einen Secret- oder `service_role`-Key. Der PIN wird ausschließlich im Anmeldeformular eingegeben; angemeldet wird mit dem fest konfigurierten gemeinsamen Gruppen-Konto.

Der optionale Workflow **Supabase health check** führt zweimal täglich eine Anmeldung mit diesem Gruppen-Konto und eine lesende Abfrage auf `members` aus. Dadurch entsteht Datenbankaktivität, zugleich wird ein fehlgeschlagener Zugriff im Actions-Lauf sichtbar. Zum Einrichten unter **Settings → Secrets and variables → Actions → New repository secret** das Secret `SUPABASE_GROUP_PASSWORD` mit dem Gruppen-PIN anlegen. Das Passwort wird nicht im Repository gespeichert oder in den Workflow-Protokollen ausgegeben. Nach dem Push des Workflows auf den Standardbranch kann er unter **Actions → Supabase health check → Run workflow** manuell getestet werden.

Der Check ist ein kostenloser Versuch, keine Verfügbarkeitsgarantie: Supabase veröffentlicht keine feste Aktivitätsschwelle und kann Free-Projekte weiterhin pausieren. GitHub kann geplante Workflows in öffentlichen Repositories nach längerer Repository-Inaktivität automatisch deaktivieren; prüfe daher gelegentlich den Actions-Status.

Vor dem ersten Login muss dieses Auth-Konto in Supabase manuell angelegt werden (E-Mail `connoisseur.pro@gmx.de`, PIN als Passwort; Signups bleiben deaktiviert). Danach müssen die additiven Migrationen in `supabase/migrations/` angewendet werden: Sie erlauben den durch RLS beschränkten Mitglieder-Insert und tragen die vorhandene Gruppen-Auth-ID in `private.group_access` ein. Die Allowlist-Migration setzt voraus, dass das Auth-Konto bereits angelegt wurde. Die App nutzt `signInWithPassword` und navigiert dabei nicht per Auth-Redirect; **Authentication → URL Configuration** ist deshalb keine Voraussetzung für diesen Login. Site URL und Redirect-Allowlist sollten auf `https://scrabex.github.io/Connoisseure/` zeigen, falls später Bestätigungs-, Recovery- oder andere Redirect-Flows verwendet werden. Die erste Gruppenperson muss nicht vorab geseedet werden: Der erste Login kann den eigenen Vornamen direkt in der App eintragen.

Die App lädt Mitglieder, Fressungen, Teilnehmende, Bewertungen und Merkliste nach der Anmeldung aus dem eingerichteten Schema. Sie fügt persönliche Vorschläge und neutrale Fressungen als `waiting` ein. Persönliche Fressungen verwenden `start_meal`, neutrale Fressungen `start_neutral_meal`; Bewertungen laufen über `submit_meal_rating`. Das Freigeben eines gemerkten Restaurants erstellt mit `share_saved_restaurant` atomar eine normale ausstehende Fressung und markiert den Merklisteintrag als geteilt.

Wende vor dem Einsatz die neue additive Migration `supabase/migrations/20261022091222_neutral_meals_and_saved_restaurants.sql` in der vorgesehenen Supabase-Umgebung an. Die Migration wurde bei der Implementierung nicht auf die Live-Datenbank angewendet.

Weil alle Mitglieder dieselbe Auth-Identität verwenden, ist die ausgewählte Mitglieds-ID nur eine lokale Browser-Auswahl und kein individueller Identitätsnachweis. Die Merkliste wird in der normalen Oberfläche nach ausgewähltem Profil gefiltert, aber das gemeinsame Gruppen-Konto kann die Tabelle weiterhin über Browserwerkzeuge einsehen oder ändern. Sie ist daher privat gegenüber der üblichen UI, nicht sicher gegenüber technisch neugierigen angemeldeten Gruppenmitgliedern. Eine echte Zugriffssperre pro Person würde individuelle Auth-Identitäten und angepasste Datenbankregeln voraussetzen. Ebenso ist das Zurückhalten fremder Bewertungen bis zur eigenen Abgabe (beziehungsweise bis zum Abschluss für Nichtteilnehmende) eine Anzeigeregel und keine Datenbanksperre.

## Push-Benachrichtigungen

Jedes Mitglied kann im Kontomenü unter **Benachrichtigungen** pro Gerät einschalten, worüber es informiert werden will: neue Fressung, gestartete Abstimmung, fällige Bewertung (plus Erinnerung am Abend danach, falls noch offen) und Ergebnis. Wer etwas selbst auslöst, bekommt dazu keine Nachricht. Auf dem iPhone funktioniert das ab iOS 16.4 nur in der App vom Home-Bildschirm, nicht im Safari-Tab.

Technik: `sw.js` ist ein Service Worker nur für Push (ohne Cache und ohne `fetch`-Handler, Pull-to-refresh und Versionsprüfung bleiben unverändert). Geräte werden über die RPCs `save_push_subscription`/`delete_push_subscription` in `push_subscriptions` gespeichert; die Tabelle ist für das Gruppen-Konto nicht direkt lesbar. Datenbank-Trigger auf `meals` und `decision_rounds` sowie ein täglicher `pg_cron`-Job rufen per `pg_net` die Edge Function `supabase/functions/push` auf, die mit VAPID (Bibliothek `@pushforge/builder`) verschickt. Fehlt die Konfiguration, laufen alle Aktionen normal weiter, es wird nur nichts verschickt.

Einmalige Einrichtung in Supabase:

1. Schlüssel erzeugen: `https://scrabex.github.io/Connoisseure/tools/vapid-keys.html` öffnen und **Schlüssel erzeugen** tippen (läuft nur lokal im Browser).
2. **Edge Functions → Secrets**: `VAPID_PRIVATE_KEY` (der JSON-Text) und `PUSH_WEBHOOK_SECRET` (der zufällige Text) anlegen. Beide gehören nie ins Repository.
3. **Edge Functions → Deploy a new function → Via Editor**: Name `push`, Inhalt von `supabase/functions/push/index.ts` einfügen, deployen. Danach in den Einstellungen der Funktion **Verify JWT** ausschalten (die Trigger schicken stattdessen das Secret). Alternativ per CLI: `supabase functions deploy push --no-verify-jwt`.
4. **SQL Editor**: die beiden Vault-Secrets für die Trigger anlegen:
   ```sql
   select vault.create_secret('https://lgqglihtxpexuhndeimo.supabase.co/functions/v1/push', 'push_function_url');
   select vault.create_secret('<derselbe Text wie PUSH_WEBHOOK_SECRET>', 'push_webhook_secret');
   ```
5. **SQL Editor**: `supabase/migrations/20261210130000_push_notifications.sql` ausführen (aktiviert auch `pg_net` und `pg_cron`).
6. In der App **Benachrichtigungen → aktivieren → Testnachricht senden**. Fehler stehen unter **Edge Functions → push → Logs**.

## Restaurant-Suche mit OpenStreetMap

Im OpenStreetMap-Modus zeigt der Geocoder [Photon](https://photon.komoot.io/) nach einer kurzen Tipp-Pause automatisch bis zu acht Restaurant-, Café-, Bar-, Pub-, Fast-Food- und Bäckerei-Vorschläge aus OpenStreetMap-Daten. Photon erhält eine ungefähre Ortsnähe ab Berlin beziehungsweise ab dem zuletzt ausgewählten Restaurant; die Vorschläge erscheinen ab drei Zeichen. Beim Auswählen werden Name und Adresse übernommen und die OSM-Karte auf den Ort zentriert.

Der Button **Suchen** startet zusätzlich die manuelle Suche über [Nominatim](https://nominatim.openstreetmap.org/). Diese wird absichtlich nicht bei jedem Tastendruck aufgerufen: Die öffentliche [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/) untersagt Autocomplete auf dem öffentlichen Dienst. Diese manuelle Suche liefert höchstens fünf Treffer, serialisiert Anfragen mit mindestens einer Sekunde Abstand, speichert Ergebnisse lokal bis zu 24 Stunden und pausiert auf HTTP 429/503 mindestens eine Minute. Die Ergebnisse zeigen Attribution zu [OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright). Für beide Suchdienste ist weder API-Key noch Supabase-Schemaänderung erforderlich; es handelt sich um öffentliche Best-Effort-Dienste ohne Verfügbarkeitsgarantie.
