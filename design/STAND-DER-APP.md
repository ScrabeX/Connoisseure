# Stand der App – für Claude Design

Stand: 13.12.2026 · Code-Stand `6c6c946` (Branch `feature/holy-design-upgrade`).
Diese Datei schreibt Claude Code aus dem Repository. Sie sagt, was die App **heute wirklich kann**. Sie wird im Code-Chat aktualisiert, nicht hier von Hand.

## So benutzt du diese Datei

- Lies sie vor jeder Änderung am Canvas.
- Gestalte, was die App heute kann. Neue Ideen sind willkommen: Setz dann „NEU ·“ vor den Artboard-Titel und schreib in eine Notiz, welche Daten oder Funktionen dafür fehlen.
- Zeig keine Daten, die es nicht gibt (siehe „Daten“). Fehlt etwas, sag es, statt es zu zeichnen.
- Der Abgleich unten zeigt, welche Screens dem Code voraus sind oder von ihm abweichen.

## Technischer Rahmen

- Web-App (PWA) ohne Build-Schritt: `index.html`, `styles.css`, `app.js`. Backend: Supabase. Hosting: GitHub Pages.
- **Ein gemeinsames Gruppen-Konto** (Gruppen-PIN). Wer man ist, wählt man nur lokal über den Vornamen. Es gibt keine Logins pro Person und keine Rechte pro Person außer „darf ziehen“.
- Push-Nachrichten kommen über einen Service Worker. Auf dem iPhone geht das erst ab iOS 16.4 und nur in der App vom Home-Bildschirm.
- Restaurantdaten kommen aus OpenStreetMap (Suche, Adresse, Standort, Telefon, Website, Öffnungszeiten), soweit OSM sie kennt. Telefonnummern lassen sich bewusst nicht von Hand eintragen. **Es gibt keine** Speisekarte, keine Küche (z. B. „Koreanisch“), keine Restaurantfotos und keine Entfernung zum eigenen Standort.
- Schriften: Bricolage Grotesque, Inter, Fraunces Italic (nur lateinisch). Icons: lokale SVGs, keine Emoji.
- Breiten 320–1440 px. Unter 1024 px Tab-Leiste unten, darüber Seitenleiste.
- Jede Bewegung hat eine Variante für „Bewegung reduzieren“.

## Daten, die es gibt

| Ding | Felder |
|---|---|
| Mitglied | Vorname, Initiale, aktiv, darf ziehen (aktuell eine Person), „länger weg“ |
| Fressung | Restaurantname, Ort (eine Adresszeile), Kartenlink, Standort, Notiz bzw. Plädoyer, wer sie angelegt hat, Art (Rotation, Sonder, neutral), Status (wartet, läuft, fertig), angelegt, gestartet, abgeschlossen, bestätigt („Tisch steht“) |
| Bewertung | Essen (zählt ×3), Service, Ambiente, Preis-Leistung, je 0–5 Sterne in halben Schritten; Kommentar (**Pflicht**); höchstens 1 Foto; Zeitpunkt |
| Rotation | Nummer, Phase (sammeln, läuft, durch), Pause, Frist (Datum + Uhrzeit), optionaler Ziehungstermin |
| Los im Topf | Restaurant, Ort, Kartenlink, Plädoyer, Zustand (im Topf, gezogen, Ersatz nötig, erledigt, ausgestiegen), goldenes Ticket genutzt |
| „Geht nicht“-Meldung | Art (kein Tisch oder Ruhetag, gibt es nicht mehr, Veto), Stimmen, Status. Gilt, sobald die Mehrheit aller aktiven Mitglieder zustimmt |
| Merkliste | private Restaurant-Ideen pro Person |
| Restaurant-Kontakt | Telefon, Website, Öffnungszeiten (aus OSM, pro Restaurant gespeichert) |

**Gibt es nicht:** Datum und Uhrzeit der Reservierung, Kalender-Export, Küche oder Stadtteil als eigenes Feld, Entfernung, Bewertung nachträglich ändern, Kommentare oder Chat, eine Liste gemeldeter Ideen oder Bugs.

## Navigation

- Tabs: **Fressung** · **Historie** (Liste, Karte, Fotos) · **Merkliste** · **Statistik**
- Avatar-Menü: Profil, Vorname wechseln, Benachrichtigungen, Bin länger weg / Bin wieder da und Pause einlegen (beides nur, solange die Rotation läuft), Abmelden
- Ganz unten auf „Fressung“: **Sonder-Fressung anlegen**

## Ablauf einer Rotation im Code

1. **Sammeln:** Jede Person gibt einen Vorschlag ab, verdeckt, beliebig oft änderbar. Es gibt eine Frist mit Countdown (**Frist ändern**). Ist die Frist um oder sind alle drin, startet die Rotation.
2. **Ziehung:** Nicht automatisch. Ziehen darf nur die Person mit „darf ziehen“, wann sie will (optional erst ab einem Ziehungstermin). **Jetzt ziehen** öffnet die Live-Ziehung, das zweite **Jetzt ziehen** zieht wirklich. Danach bekommen alle anderen eine Push-Nachricht.
3. **Gezogen:** Die gezogene Person ruft an und reserviert und tippt dann **Fressung bestätigen** („Tisch steht“, Push an alle). Erst danach kann sie **Fressung beginnen** (mindestens 4 Teilnehmende). Sie selbst kann sagen **Ich kann nicht** (zurück in den Topf, neu ziehen). Alle können **Geht nicht?** melden: kein Tisch, gibt es nicht mehr (Ersatz nennen) oder Veto. Es gilt die Mehrheit.
4. **Läuft:** Noten bleiben verdeckt, bis man selbst bewertet hat. Danach: eigene Note, Zwischenstand, Noten der anderen, wer fehlt, Fotos. Wer nicht dabei war, sieht die Noten erst nach Abschluss.
5. **Rotation durch:** Auszeichnungen (beste Fressung, Schlusslicht, strengste Kritik), **Rotation N starten** (mit neuer Frist).

Das **goldene Ticket** gilt einmal pro Rotation, solange sie läuft: Man tauscht damit den eigenen Vorschlag im Topf. Neben der Rotation gibt es **Sonder-Fressungen** (gehören einer Person, nur sie startet sie) und **neutrale Fressungen** (gehören allen; neue lassen sich zurzeit nicht anlegen).

## Abgleich: Screens im Canvas ↔ Code

| Screen | Stand | Unterschied zum Code |
|---|---|---|
| 1a · Sammeln – Vorschlag offen | umgesetzt | |
| 1b · Sammeln – abgegeben | umgesetzt | |
| 2 · Live-Ziehung | umgesetzt | |
| 3a · Gezogen – organisiert | **weicht ab** | Schritt 2 heißt im Code „Bestätigen“ (Tisch steht → Push an alle), nicht „Termin eintragen“. Es gibt kein Datum- und Uhrzeitfeld und keine Entfernung („2,1 km“). Nach dem Bestätigen erscheint „Fressung beginnen“. |
| 3b · Gezogen – alle anderen | **weicht ab** | Kein Datum, keine Uhrzeit, kein „In den Kalender“, keine Küche. „Ich kann nicht“ gibt es nur für die organisierende Person; alle anderen haben „Geht nicht?“. Das Ticket heißt „Dein goldenes Ticket einlösen“. |
| 4a · Läuft – noch nicht bewertet | fast | „Foto hochladen“ vor dem Bewerten gibt es nicht. Das Foto hängt man beim Bewerten an oder später in den Details. |
| 4b · Läuft – schon bewertet | fast | „Deine Bewertung ändern“ gibt es nicht. |
| 5 · Rotation durch | umgesetzt | |
| Karte umdrehen | **weicht ab** | Die Rückseite zeigt Kontakt und Nachlese, aber ohne Entfernung, Speisekarte und Kalender. |
| Goldenes Ticket zerreißen | umgesetzt | |
| Dialog · Bewerten | **weicht ab** | Der Kommentar ist Pflicht, nicht optional. |
| Statistik | umgesetzt | |
| Historie · Fotos, Fotos · Vollbild | umgesetzt | |
| Grundlagen, Tab-Leiste, Pott, Pott-Stimmungen | umgesetzt | Quelle für Farben, Schrift und Pott. |
| Gruppen-Fressung (Einstieg A/B/C, Dialog, Ausstehend, Historie) | **fehlt** | Heißt im Code „neutrale Fressung“. Das Backend dafür gibt es (`start_neutral_meal`), aber neue lassen sich in der App nicht anlegen. Offen: welcher Einstieg. |
| Vorschlag abgeben → Einwurf | umgesetzt | |
| Topf schließt → Live-Ziehung | **widerspricht** | Nach der Frist startet die Rotation, aber es wird nicht automatisch live gezogen (siehe Ablauf, Schritt 2). |
| „Geht nicht“ → Pott pustet weg | teilweise | Meldung und Abstimmung gibt es, die Animation „PFF!“ nicht. |
| Goldenes Ticket → Pott spuckt aus | teilweise | Nach dem Zerreißen öffnet direkt „Neuen Vorschlag wählen“, ohne Animation. |
| Bewertung abgeben → Noten aufdecken | umgesetzt | Bei der ersten Bewertung: leerer Topf und „Du legst vor!“. |
| Aktualisieren (Pott lüftet den Deckel) | **bewusst verworfen** | Runterziehen zeigt wieder den schlichten Pfeil statt Pott. |
| Erster Start – Pott köchelt | umgesetzt | |
| Idee oder Bug melden (Einstieg, Dialog) | **fehlt** | Kein Backend, und es ist nicht festgelegt, wohin Meldungen gehen. |

## Im Code, aber nicht im Canvas

Diese Screens gibt es in der App, aber nicht als Artboard. Wer sie umgestaltet, sollte sie zuerst im heutigen Zustand nachbauen.

- Anmeldung mit Gruppen-PIN, Vorname wählen bzw. sich als neues Mitglied eintragen
- **Merkliste**: Restaurant merken, daraus vorschlagen, löschen
- **Historie · Liste** und **Historie · Karte** (Pins mit Score, Stufenfarben, mehrere Besuche pro Pin)
- **Details einer Fressung** mit allen Bewertungen, Teilnehmenden, Foto-Raster und „Foto hinzufügen“
- **Sonder-Fressung anlegen** und **Vorschlag abgeben** als Formular mit Restaurantsuche (Vorschläge beim Tippen, „Suchen“, Kartenvorschau)
- **Benachrichtigungen** (pro Gerät, nach Thema, Testnachricht)
- Frist ändern, Ziehungstermin festlegen, neue Rotation mit Frist starten
- Zustand „Tisch steht“ nach dem Bestätigen, „Fressung beginnen“
- „Geht nicht?“-Dialog: Art wählen, abstimmen, Meldung zurückziehen, Ersatz nennen
- Sonder- oder neutrale Fressung abbrechen
- Desktop-Ansicht ab 1024 px mit Seitenleiste
