# Connoisseure

Statisches Frontend. `index.html`, `styles.css`, `app.js` und das lokale Auswahlpfeil-Icon `chevron.svg` liegen im Repository-Root; ein Build-Schritt ist nicht erforderlich. Die Oberfläche verwendet lokale SVG-Icons und die selbst gehosteten Schriften Inter Tight (Überschriften) und Inter (Text) aus `fonts/` (SIL Open Font License), ohne zusätzliche UI-CDNs.

## Bedienung

Unter 1024 px gibt es eine einzige feste Navigation für **Fressung**, **Historie**, **Merkliste** und **Statistik**. Das Kontosymbol im Kopfbereich öffnet das ausgewählte Profil, **Vorname wechseln** und **Abmelden**; auf größeren Bildschirmen liegen diese Aktionen in der Seitenleiste.

- **Fressung** zeigt nur, was gerade ansteht: offene Fressungen (falls es welche gibt) und darunter die Rotation. Je nach Phase ist das **Vorschläge sammeln**, die **Live-Ziehung** oder wer gerade dran ist. Steht die nächste Fressung fest, zeigt eine schlanke Karte oben, wer dran ist, Restaurant, Plädoyer und die Aktionen (**Fressung beginnen**, dazu Anrufen und Karte als Icons). Tippt man auf die Karte, dreht sie sich in 3D um; darauf weist unten rechts eine Ecke hin, die pro Besuch einmal kurz umknickt und sich wieder anlegt, bis man die Karte zum ersten Mal umgedreht hat. Die Rückseite zeigt Rotation und Zug, Ort mit Kartenlink und die Kontaktdaten. Läuft die Fressung, zeigt sie stattdessen, wer schon bewertet hat, und nach der eigenen Bewertung pro Person die Gesamtnote (wer nicht dabei war, sieht die Noten erst nach Abschluss); **Alle Bewertungen** öffnet die Detailseite mit allen Kategorien, Kommentaren und Fotos. **Fressung beginnen** sehen alle, starten kann sie aber nur die organisierende Person; alle anderen bekommen einen Hinweis. **Ich kann nicht** und **Geht nicht** liegen eingeklappt darunter unter **Klappt etwas nicht?**. Auch die übrigen Phasen haben oben so eine grüne Karte mit Pillen-Buttons: **Vorschläge sammeln** (der eigene Vorschlag mit Plädoyer und goldenem Ticket oder **Vorschlag abgeben**; Frist und wer schon abgegeben hat, stehen darunter), die **Ziehung** (Termin, **Live-Ziehung** mit allen, die dabei sind, oder **Pause**), **Ersatz gesucht** und **Neue Rotation starten** (darunter, wie die letzte Rotation lief, mit Bewertungen). Auch diese Karten drehen sich um, jede Rückseite zeigt, was auf dem Screen sonst nirgends steht: beim Sammeln bis zu drei Restaurants aus der eigenen Merkliste, die die Gruppe noch nicht kennt, mit **Vorschlagen** (bzw. **Tauschen**, solange das goldene Ticket noch gilt); vor der Ziehung die Nachlese der zuletzt abgeschlossenen Fressung (Score, die vier Kategorien, bis zu drei Fotos, **Zur Fressung**); nach der Runde die **Auszeichnungen** (beste Fressung je Kategorie, Schlusslicht, strengste und großzügigste Kritik; gezählt wird wie beim Score, die eigene Bewertung der vorschlagenden Person also nicht). Die **Live-Ziehung** und **Ersatz gesucht** drehen sich nicht um. Während die Rotation läuft, folgt der Topf mit den Reitern **Im Topf** (wer länger weg ist, ist markiert; das eigene goldene Ticket steht darunter) und **Gezogen**. Sonder-Fressungen legt man jederzeit über die Karte **Sonder-Fressung anlegen** ganz unten im Reiter an. Jeder Button öffnet direkt seinen eigenen Dialog (**Vorschlag abgeben**, **Sonder-Fressung anlegen**, **Restaurant merken** in der Merkliste), ohne Nachfrage, was angelegt werden soll; die Restaurantsuche darin hat die Rundungen und Pillen-Buttons der Karten im Reiter. **Bin länger weg** (bzw. **Bin wieder da**) steht, solange die Rotation läuft, im Menü hinter dem eigenen Avatar, ebenso **Pause einlegen**. Intern heißt die Ansicht weiter `#dashboard`, damit Links aus Push-Benachrichtigungen gültig bleiben.
- **Historie** zeigt die letzte Aktivität und alle abgeschlossenen Fressungen, dazu die Reiter **Karte** und **Fotos**.
- **Merkliste** sammelt private Restaurant-Ideen, die man später in die Rotation geben kann.
- **Statistik** zeigt Gruppen-Ø, den eigenen Platz, Leaderboard, die besten Fressungen sowie die Auswertung nach Kategorie und pro Person.

Während einer laufenden Fressung bleiben alle Bewertungen verborgen, bis das aktuell ausgewählte Mitglied selbst bewertet hat. Danach werden die eigene und alle bisher abgegebenen Bewertungen sichtbar, ohne auf die übrigen Teilnehmenden zu warten. Wer nicht teilnimmt, sieht sie erst nach Abschluss. Restaurant-Durchschnitte erscheinen weiterhin erst nach Abschluss; der Abgabestatus der Teilnehmenden bleibt sichtbar. Auch beim Vornamenwechsel und Zurücknavigieren wird die Anzeige für das aktuell ausgewählte Mitglied aktualisiert.

Fressungen entstehen über die **Rotation**. Daneben gibt es **Sonder-Fressungen** (z. B. Geburtstag; laufen außerhalb der Rotation und zählen dort nicht, die anlegende Person startet sie) und **neutrale Fressungen** (ohne persönlichen Ersteller, jedes aktive Mitglied kann sie starten, ihre Bewertungen zählen zum Restaurant- und Gruppen-Score, aber nicht zu den persönlichen Empfehlungsstatistiken). Neue neutrale Fressungen lassen sich derzeit nicht anlegen; bestehende funktionieren weiter. Eine noch nicht gestartete Sonder- oder neutrale Fressung lässt sich mit **Abbrechen** zurückziehen; das Restaurant liegt danach wieder auf der Merkliste des Erstellers.

**Rotation:** Die Regeln stammen aus der Regel-Umfrage der Gruppe (Mehrheit pro Frage) und werden in der Datenbank durchgesetzt:

- **Vorschläge sammeln:** Jede Person gibt pro Rotation einen Vorschlag ab (über **Vorschlag abgeben** in der grünen Karte oder aus der Merkliste). Die Vorschläge bleiben verdeckt, man sieht nur, wer schon abgegeben hat. Sobald alle abgegeben haben, startet die Rotation. Erlaubt sind nur Restaurants, die die Gruppe noch nicht kennt; hat jemand dasselbe Restaurant schon eingereicht, behält es diese Person.
- **Goldenes Ticket:** Solange noch gesammelt wird, ist der Topf leer: Jede Person kann ihren Vorschlag beliebig oft ändern, ohne Ticket (in der grünen Karte auf der Rückseite, über **Ändern**). Läuft die Rotation, darf man den Vorschlag im Topf noch einmal pro Rotation ändern. Danach ist er fix, bis die Person dran war. Ein Ersatz nach einer bestätigten Meldung zählt nicht als Ticket. Solange es gilt, steht beim eigenen Vorschlag im Topf ein kleiner goldener Knopf in Ticket-Form (**Ändern**); er fragt vorher noch einmal nach und erklärt dort die Regel; wer **Ticket einlösen** tippt, sieht ein goldenes Ticket hereinfliegen und zerreißen, danach öffnet sich das Formular (bei „Bewegung reduzieren“ direkt). Eingelöst ist das Ticket erst, wenn der neue Vorschlag gespeichert ist; wer das Formular abbricht, behält es.
- **Frist:** Beim Start einer Rotation legt die Gruppe fest, bis wann alle ihren Vorschlag abgeben (Datum und Uhrzeit, vorgeschlagen ist eine Woche später um 20:00). Wer noch keinen hat, bekommt 2 Tage, 1 Tag, 2 Stunden, 1 Stunde und 30 Minuten vorher eine Push-Erinnerung (pg_cron-Job `push-rotation-deadline`, alle 15 Minuten). Mit Ablauf der Frist startet die Rotation auch ohne die, die noch fehlen. Wer danach noch abgibt, löst damit sein goldenes Ticket ein (Vorschlag fix) und kommt erst nach der nächsten Ziehung in den Topf.
- **Ziehung:** Ziehen darf nur, wer in `members.can_draw` freigeschaltet ist (aktuell Cerell), jederzeit und ohne dass andere dabei sein müssen. Danach bekommen alle anderen eine Push-Nachricht, wer dran ist; in der App läuft der Name beim nächsten Öffnen einmal kurz durch. Weil alle dasselbe Gruppen-Konto nutzen, prüft das nur das ausgewählte Mitglied (siehe unten). Optional legt die Gruppe einen **Ziehungstermin** fest (z. B. zwei Wochen vor der nächsten Fressung); vorher wird nicht gezogen. Wer **länger weg** ist, bleibt im Topf, wird er gezogen, wird neu gezogen.
- **Gezogen:** Die gezogene Person organisiert und reserviert, ihre Fressung steht bei den ausstehenden Fressungen. Gestartet wird nur mit ihr und mit mindestens 4 Teilnehmenden, sonst wird verschoben. Kann sie kurzfristig nicht (**Ich kann nicht**), kommt sie zurück in den Topf und es wird neu gezogen.
- **Geht nicht:** Jedes Mitglied kann melden: **Kein Tisch oder Ruhetag** (zurück in den Topf, neu ziehen), **Gibt es nicht mehr** (Ersatz nennen, bleibt dran) oder **Passt nicht (Veto)** (neuer Vorschlag, bleibt dran). Die Meldung gilt, sobald die Mehrheit aller aktiven Mitglieder zustimmt.
- **Pause** friert den Topf ein. Einlegen kann sie jedes Mitglied über das Avatar-Menü. Neue Mitglieder geben sofort einen Vorschlag ab und kommen in den laufenden Topf; wer aussteigt, fällt heraus.
- **Neue Rotation:** Nach der letzten Fressung erscheint **Neue Rotation starten**. Dabei legt man fest, bis wann alle ihren Vorschlag abgeben (**Frist**, später änderbar). Mit Ablauf der Frist startet die Rotation auch ohne die, die noch fehlen (siehe **Frist**).

Voraussetzung ist die Migration `20261210170000_rotation_draw.sql`. Sie entfernt die frühere Restaurant-Abstimmung (`decision_rounds`, `decision_votes`, `saved_restaurants.proposed_at`) und legt Rotation 1 an: Wer schon eine Fressung ausgerichtet hat, gilt dort als erledigt, die anderen tragen ihren Vorschlag nach. Die Rotations-Tabellen sind für die App nicht direkt lesbar (sonst wären verdeckte Vorschläge sichtbar); gelesen wird über `get_rotation`. Push-Benachrichtigungen für die Rotation brauchen die aktualisierte Edge Function `push`. Die Regel-Umfrage ist aus der App entfernt, ihre Tabellen (`rule_poll_*`) und Ergebnisse bleiben in der Datenbank.

Die vier Bewertungskategorien erlauben weiterhin 0 bis 5 Sterne in 0,5er-Schritten: links auf einen Stern tippen für den halben Wert, rechts für den ganzen Wert; **0** setzt null Sterne. Mit Tab wird jede Kategorie erreicht, Pfeiltasten ändern den Wert um 0,5, **Pos1** setzt 0 und **Ende** setzt 5. Enter/Leertaste auf einem Stern wählt den ganzen Wert. Aktueller Wert und Halbsterne bleiben sichtbar. Dialoge unterstützen Escape, halten den Tastaturfokus und geben ihn beim Schließen zurück. Fehlermeldungen bleiben bis zur nächsten Aktion beziehungsweise bis zum Schließen sichtbar.

**Fotos:** Beim Bewerten kann jede Person optional **ein** Foto anhängen. Es wird im Browser auf höchstens 1600 px an der längsten Seite verkleinert und als JPEG gespeichert (meist 150 bis 450 KB; iPhone-HEIC wird dabei zu JPEG). Fotos liegen im privaten Supabase-Storage-Bucket `rating-photos` und werden über kurzlebige signierte URLs angezeigt. Sie folgen derselben Sichtbarkeitsregel wie die Bewertungen. Wer ohne Foto bewertet hat, kann in den Details der Fressung bei der eigenen Bewertung **Foto hinzufügen**. Tippen auf ein Foto öffnet die Vollbildansicht: Wischen (oder Pfeiltasten) blättert durch die Fotos, darunter stehen wer, welches Restaurant und welches Datum, und **Zur Fressung** springt in die Details.

**Fotogalerie:** In der **Historie** schaltet der Reiter **Fotos** (`#photos`) auf eine Galerie aller Fotos, nach Fressung gruppiert und neueste zuerst. Fressungen mit mehreren Fotos zeigen in den Details zusätzlich ein eigenes Foto-Raster. Es erscheinen nur Fotos von Fressungen, die abgeschlossen sind oder die man selbst schon bewertet hat; die übrigen werden nur gezählt und nie angefragt. Beim Hochladen entsteht neben dem Foto ein Vorschaubild (`…-thumb.jpg`, 480 px, meist 30 bis 60 KB), das Raster und Bewertungen nutzen; ältere Fotos ohne Vorschaubild werden in voller Größe gezeigt. Bilder werden erst geladen, wenn sie in die Nähe des sichtbaren Bereichs kommen, signierte URLs gelten einen Tag und werden lokal gemerkt, damit der Browser-Cache greift. Keine neue Migration nötig.

Voraussetzung ist die Migration `20261210090000_rating_photos.sql`; ohne sie läuft die App weiter, nur ohne Foto-Feld.

**Karte:** In der **Historie** führt der Reiter **Karte** (neben **Fressungen** und **Fotos**) zu einer Karte aller abgeschlossenen Fressungen (auch direkt über `#map`). Jedes Restaurant ist ein Pin mit seinem Restaurant-Score; die Farbe zeigt die Stufe (ab 4,5 / ab 3,5 / ab 2,5 / darunter / ohne Score). Mehrere Besuche im selben Restaurant teilen sich einen Pin (z. B. „2×“), der Pin zeigt dann den Durchschnitt. Tippen auf den Pin zeigt Name und Besuche; ein Tipp auf einen Besuch öffnet die Fressung. Die Karte nutzt Leaflet (lädt erst beim Öffnen) mit den Standard-Kacheln von OpenStreetMap (ohne API-Key, leicht entsättigt, damit sie zu den Farben der App passen). Standorte kommen aus `meals.latitude/longitude`, sonst aus dem Kartenlink (OSM `mlat/mlon`, Google-Maps-`@lat,lon`), sonst sucht die App einmalig per Nominatim nach „Restaurant, Ort“ (höchstens 1 Anfrage pro Sekunde, Ergebnis im Browser gemerkt). Gefundene Standorte schreibt sie über `set_meal_location` zurück, das nur leere Felder füllt. Fressungen ohne Standort stehen unter der Karte. Voraussetzung ist die Migration `20261210120000_meal_locations.sql` (Spalten, Trigger für neue Fressungen, einmaliges Nachtragen aus vorhandenen OSM-Links); ohne sie läuft die Karte trotzdem, merkt sich gesuchte Standorte dann aber nur pro Gerät.

**Gastkritiker:** Wer nur einmal mit dabei ist, wird als **Gast** eingetragen statt als Mitglied: beim Start im Feld **Gäste** (danach geht es direkt in die Details) oder während der laufenden Fressung in den Details über **Gast hinzufügen**. Für jeden Gast gibt es einen **Gastlink** (`…/#gast/<token>`, über **Gastlink** neben dem Namen, teilen oder kopieren). Damit bewertet der Gast auf seinem eigenen Handy, ohne Gruppen-PIN und ohne Zugriff auf den Rest der App; der Link gilt nur für diese Fressung, nur solange sie läuft und nur einmal. Notfalls kann ein Mitglied über **Stattdessen hier auf meinem Handy bewerten** auch auf dem eigenen Handy für den Gast bewerten. Gastbewertungen haben kein Foto. Gäste stehen nicht in der Vornamen-Auswahl, nicht im Leaderboard und nicht in den Mitgliederstatistiken; ihre Bewertungen sind mit **Gast** markiert und **zählen in den Restaurant-Score**. Kommt derselbe Gast (gleicher Name) wieder, wird sein Eintrag wiederverwendet. Ein Gast darf nicht so heißen wie ein Mitglied. Voraussetzung ist die Migration `20261210180000_meal_guests.sql` (Spalte `members.is_guest`, Gäste sind inaktive Mitglieder und zählen deshalb nicht für Rotation, Mindestbesetzung oder Abstimmungen; Tabelle `meal_guest_links`, RPCs `add_meal_guest`, `meal_guest_link` sowie `guest_meal` und `submit_guest_rating`, die für nicht angemeldete Gäste freigegeben sind und nur den Token prüfen); ohne sie läuft die App weiter, nur ohne Gäste.

**Jetzt anrufen:** Ausstehende Fressungen und Vorschläge zeigen einen Button **Jetzt anrufen** (`tel:`-Link) zum Reservieren, dazu Website und Öffnungszeiten; im Reiter **Fressung** hat die wartende Fressung ein kleines Telefon-Icon, abgeschlossene Fressungen zeigen die Nummer dezent in den Details. Die Daten kommen beim ersten Öffnen aus OpenStreetMap: per Overpass-API rund um den Standort (80 m, der Name muss passen, sonst nur ein einzelnes Lokal direkt am Punkt), ohne Standort einmalig per Nominatim („Name, Ort“). Das Ergebnis, auch „nichts gefunden“, wird gespeichert und nicht erneut abgefragt (nach 30 Tagen ohne Treffer wird noch einmal gesucht). Findet OSM nichts, steht dort „Keine Telefonnummer in OpenStreetMap.“ (eine Handeingabe gibt es bewusst nicht). Gespeichert wird pro Restaurant (Name + Ort), Vorschlag, Merkliste und alle Fressungen im selben Restaurant teilen sich also die Daten. Voraussetzung ist die Migration `20261210160000_restaurant_contacts.sql` (Tabelle `restaurant_contacts`, RPC `set_restaurant_contact`); ohne sie funktioniert der Button trotzdem, die Daten bleiben dann aber nur auf dem jeweiligen Gerät.

Für den Restaurant-Score, Gruppen-Durchschnitt und das Leaderboard wird **Essen dreifach** gewichtet; Service, Ambiente und Preis-Leistung zählen jeweils einfach. Die Einzelwerte der Kategorien bleiben unverändert. Die Gewichtung ist bei Essen mit `x3` markiert.

Goldene Fokusrahmen werden nicht verwendet. Bei Tastaturbedienung markieren dezente Unterstreichungen beziehungsweise Hintergrundtöne den aktiven Control; automatischer Fokus, Mausklicks und Touch erzeugen keine zusätzlichen Markierungsrahmen. Formularränder und die Auswahl der Teilnehmenden bleiben erhalten.

## Lokale Oberflächenprüfung

### Website lokal im Browser ansehen

Wechsle zuerst in den Branch, den du prüfen möchtest (zum Beispiel `git switch dev`). Im Repository-Ordner startest du dann in PowerShell den statischen Webserver:

```powershell
py -m http.server 8500
```

Öffne `http://localhost:8500` im Browser. Nach Änderungen an `index.html`, `styles.css` oder `app.js` kannst du die Seite neu laden; ein Build-Schritt ist nicht erforderlich. Mit **Strg+C** im Terminal beendest du den Server. Der Preview ist nur auf deinem Rechner erreichbar.

### Gefahrlos durchklicken mit Testdaten

```bash
npm ci --prefix tests        # einmalig
npm --prefix tests run preview
```

Öffnet ein Browserfenster mit einem Tab pro Fall (der Fall steht im Tab-Titel). Jeder Tab startet mit geöffnetem **Untersuchen** und eingeschalteter Geräte-Symbolleiste im Modus iPhone 16; dafür nutzt das Skript ein frisches, temporäres Chrome-Profil, das beim Schließen wieder gelöscht wird. Jeder Tab zeigt die App mit erfundenen Testdaten (Gruppe Tom, Bea, Lucas, Cerell, Peer, Sophie, Daniel; du bist Tom). Alle Anfragen nach außen werden abgefangen: Es landet nichts in der echten Datenbank und niemand bekommt Push-Nachrichten. Fälle: `gezogen` (nächste Fressung steht fest), `bewerten` (Fressung läuft), `ziehen` (es wird gezogen), `sammeln` (Vorschläge für eine neue Rotation), `neu` (Rotation vorbei). Einzelne Fälle öffnest du mit z. B. `npm --prefix tests run preview -- gezogen ziehen`, `--desktop` öffnet ein breites Fenster. Über **Vorname wechseln** schlüpfst du in andere Rollen, Neu laden setzt die Daten zurück, Schließen des Fensters beendet den Testmodus. Standardbrowser ist Chrome auf dem Mac und Edge sonst, andere über `BROWSER_CHANNEL`.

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

Die App lädt Mitglieder, Fressungen, Teilnehmende, Bewertungen und Merkliste nach der Anmeldung aus dem eingerichteten Schema. Sie fügt Sonder-Fressungen als `waiting` ein. Persönliche Fressungen verwenden `start_meal`, neutrale Fressungen `start_neutral_meal`; Bewertungen laufen über `submit_meal_rating`. Das Freigeben eines gemerkten Restaurants erstellt mit `share_saved_restaurant` atomar eine normale ausstehende Fressung und markiert den Merklisteintrag als geteilt.

Wende vor dem Einsatz die neue additive Migration `supabase/migrations/20261022091222_neutral_meals_and_saved_restaurants.sql` in der vorgesehenen Supabase-Umgebung an. Die Migration wurde bei der Implementierung nicht auf die Live-Datenbank angewendet.

Weil alle Mitglieder dieselbe Auth-Identität verwenden, ist die ausgewählte Mitglieds-ID nur eine lokale Browser-Auswahl und kein individueller Identitätsnachweis. Die Merkliste wird in der normalen Oberfläche nach ausgewähltem Profil gefiltert, aber das gemeinsame Gruppen-Konto kann die Tabelle weiterhin über Browserwerkzeuge einsehen oder ändern. Sie ist daher privat gegenüber der üblichen UI, nicht sicher gegenüber technisch neugierigen angemeldeten Gruppenmitgliedern. Eine echte Zugriffssperre pro Person würde individuelle Auth-Identitäten und angepasste Datenbankregeln voraussetzen. Ebenso ist das Zurückhalten fremder Bewertungen bis zur eigenen Abgabe (beziehungsweise bis zum Abschluss für Nichtteilnehmende) eine Anzeigeregel und keine Datenbanksperre.

## Push-Benachrichtigungen

Jedes Mitglied kann im Kontomenü unter **Benachrichtigungen** pro Gerät einschalten, worüber es informiert werden will: neue Fressung, Rotation und Ziehung (neue Runde, wer gezogen wurde, Meldungen zum Bestätigen), fällige Bewertung (plus Erinnerung am Abend danach, falls noch offen) und Ergebnis. Wer etwas selbst auslöst, bekommt dazu keine Nachricht. Auf dem iPhone funktioniert das ab iOS 16.4 nur in der App vom Home-Bildschirm, nicht im Safari-Tab.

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
