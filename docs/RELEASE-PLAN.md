> Abzug vom 15.12.2026 aus dem Claude Doc [Release-Plan](https://claude.ai/artifact/92iDvihZN7YRNn3TgJgZ9c). Quelle der Wahrheit bleibt das Doc: dort abhaken und ergänzen, diese Datei nur bei Bedarf neu exportieren.

# Release-Plan: Connoisseure bis in den App Store

Dec 14, 2026 · @Cerell

Bis Connoisseure im App Store und bei Google Play steht, liegen grob **10 Monate Teilzeitarbeit, davon 3 Monate Test mit fremden Gruppen** vor uns. Der größte Brocken ist nicht die native App, sondern der Umbau von „eine feste Gruppe mit gemeinsamem PIN“ zu „beliebig viele Gruppen mit echten Konten“. Dieses Dokument ist die eine Stelle, an der wir abhaken, ergänzen und umplanen.

## So benutzen wir den Plan

- **Abhaken:** Erledigtes direkt in der Checkbox abhaken. Wer etwas abhakt, schreibt bei Bedarf eine Zeile darunter (PR-Nummer, Datum).
- **Ergänzen:** Neue Aufgaben in die passende Phase als `- [ ]` eintragen. Gibt es keine passende Phase, unter „Phase 12: Nach dem Launch“ sammeln.
- **Entscheiden:** Offene Entscheidungen stehen gesammelt in der Tabelle „Offene Entscheidungen“. Ist eine gefallen, Ergebnis und Datum in die Spalte „Entscheidung“ schreiben.
- **Aufwand:** Schätzungen sind grob, in Wochen bei Teilzeit (etwa 10 Stunden pro Person und Woche, zwei Entwickler). Sie dienen der Reihenfolge, nicht als Zusage.
- **Kommentieren:** Fragen und Einwände als Kommentar an die Stelle hängen, Claude kann direkt darauf antworten und den Plan anpassen.
- **Kennzeichnung:** „(erledigt)“ heißt, es ist heute schon live in der App. **Blocker** markiert Aufgaben, ohne die eine spätere Phase nicht starten kann.

## Ausgangslage (Stand 14.12.2026)

Die App ist fachlich weit, technisch aber für genau eine Gruppe von 7 Leuten gebaut. Alles unten Abgehakte ist live auf scrabex.github.io/Connoisseure und muss für den Store nur übernommen, nicht neu gebaut werden.

### Schon erledigt

- [x] Fressungen vorschlagen, ziehen, organisieren, bewerten (4 Kategorien, Essen dreifach gewichtet)
- [x] Rotation mit Frist, Erinnerungen (2 Tage bis 30 Minuten vorher), Live-Ziehung und goldenem Ticket
- [x] „Geht nicht“-Meldungen mit Mehrheitsabstimmung, Pause, „Bin länger weg“
- [x] Tisch bestätigen mit Push an alle
- [x] Sonder-Fressungen (im Code „neutrale Fressung“), Merkliste, Regel-Umfragen
- [x] Fotos zu Bewertungen (privater Storage-Bucket), Fotogalerie, Karte (Leaflet + OpenStreetMap)
- [x] Restaurant-Suche und Kontaktdaten über OpenStreetMap (Photon/Nominatim)
- [x] Statistik mit Rotationsauswahl, „Wer bewertet wie streng?“
- [x] Web-Push über Service Worker und Supabase Edge Function `push` (VAPID)
- [x] Neues Design aus Claude Design (Porzellan, Flaschengrün, Kupfer, Pott-Maskottchen), eigene Schriften lokal
- [x] App-Logo (Flaschengrün, goldener Stern und Monokel), Test-Logo in Kupfer für /dev/
- [x] GUI-Checks mit Playwright in GitHub Actions, Branch-Schutz auf `main` und `dev`
- [x] Ablauf `dev` → `main` mit Testversion unter /dev/
- [x] Supabase-Projekt in der EU (eu-west-1, Irland), Postgres 17

### Was den Umbau bestimmt

- **Ein gemeinsames Konto für alle.** Angemeldet wird mit einem Gruppen-PIN auf ein festes Supabase-Konto (`GROUP_EMAIL` in `app.js`). Wer man ist, wählt man nur lokal im Browser.
- **Keine echte Identität im Backend.** Die RPCs bekommen `p_member_id` vom Gerät mitgeschickt. Jeder mit dem PIN kann technisch als jedes Mitglied handeln. Für eine öffentliche App ist das ein Sicherheitsproblem, kein Schönheitsfehler.
- **Eine Gruppe ist fest verdrahtet.** Keine Tabelle hat eine `group_id`. Alle Rechte hängen an `private.is_group_account()`. Wer ziehen darf, steht in `members.can_draw` und wurde per Migration auf „Cerell“ gesetzt.
- **Basisschema fehlt im Repo.** `members`, `meals`, `ratings`, `meal_participants` und `private.group_access` stehen in keiner Migration. Die 24 Migrationen bauen darauf auf. Ein frisches Projekt (Staging, Test) lässt sich heute nicht aus dem Repo aufsetzen.
- **Ein großes Frontend ohne Build.** `app.js` hat rund 5.200 Zeilen, `styles.css` rund 130 KB. Supabase-JS und Leaflet kommen von CDNs. Für eine native App müssen alle Abhängigkeiten lokal mitgeliefert werden.
- **Push nur als Web-Push.** iOS braucht für eine Store-App APNs, Android FCM. Die Edge Function muss beides zusätzlich können.
- **Kostenlose Kartendienste.** Die OSM-Kacheln und Nominatim sind für kleine Nutzung gedacht und haben strenge Nutzungsregeln. Für eine öffentliche App brauchen wir einen bezahlten oder selbst betriebenen Anbieter.
- **Free-Plan bei Supabase.** Der Health-Check-Workflow hält das Projekt wach. Für echte Nutzer brauchen wir den Pro-Plan mit Backups.
- **Nur Deutsch, nur ein Mitglied entscheidet.** Texte stehen fest im Code, Rollen gibt es außer „darf ziehen“ keine.

## Zielbild für Version 1.0

Version 1.0 ist erreicht, wenn eine fremde Freundesgruppe die App aus dem Store lädt, sich anmeldet, eine Gruppe gründet, Freunde einlädt und ohne unsere Hilfe ihre erste Rotation durchspielt. Unsere eigene Gruppe zieht mit allen Daten verlustfrei mit um.

### Muss in 1.0

- Eigene Konten pro Person: E-Mail (Code oder Magic Link), Google, Apple
- Beliebig viele Gruppen, eine Person kann in mehreren Gruppen sein
- Gruppe gründen, per Link oder Code einladen, Rollen (Admin, Ziehende, Mitglied)
- Gruppeneinstellungen statt fester Regeln (Frist, Mindestanzahl, Tickets, Erinnerungen, Kategorien)
- Einstieg für neue Nutzer (Onboarding) und leere Zustände, die erklären, was zu tun ist
- Native App für iOS und Android mit nativem Push, Kamera und Einladungs-Links
- Konto löschen in der App, Daten exportieren, Melden und Blockieren von Inhalten
- Impressum, Datenschutzerklärung, Nutzungsbedingungen, Store-Einträge
- Betrieb: Backups, Fehlerberichte, Support-Adresse

### Bewusst nicht in 1.0

- Englische Übersetzung (Code wird aber so vorbereitet, dass sie später leicht geht)
- Bezahlfunktionen, falls wir uns für „erst wachsen, dann verdienen“ entscheiden (siehe Entscheidungen)
- Ideen aus der Ideenliste wie Kritiker-Profil, Fressungs-Wrapped, Abzeichen ([Ideenliste](https://claude.ai/artifact/WKXvfiJQo7osWybsSov1n9)); sie kommen nach dem Launch
- Eigene Restaurant-Datenbank, Speisekarten, Restaurantfotos
- Web-Version für Fremde: die Web-App bleibt für uns und Tests, öffentlich vertrieben wird über die Stores

## Produktvision

Das Gruppen-Ritual bleibt der Kern: Rotation, Ziehung, goldenes Ticket und gemeinsames Bewerten gibt es so in keiner anderen App. Damit man Connoisseure nicht nur einmal im Monat öffnet, kommen nach 1.0 Einzelbewertungen dazu, die jedes Mal funktionieren, wenn man essen geht.

**Positionierung:** Ehrliche Bewertungen von Leuten, denen du vertraust, statt anonymer Sterne bei Google Maps. In den USA zeigt Beli, dass das funktioniert; in Deutschland ist die Lücke noch offen. Wir gewinnen nicht als „noch eine Bewertungs-App“, sondern über Vertrauen und die Gruppe.

**Reihenfolge in drei Stufen:**

1. **Gruppen für alle öffnen** (Version 1.0, Phasen 1 bis 11).
2. **Einzelbewertungen mit Freunde-Feed** (nach 1.0): Man bewertet ein Restaurant auch ohne Gruppen-Fressung und sieht, was Freunde bewertet haben. Ein Freunde-Feed lebt ab dem ersten Tag, weil die Gruppen schon da sind. Jede Einzelbewertung lässt sich mit einem Tipp in den Topf der eigenen Gruppe werfen; so füttert der Alltag das Gruppen-Ritual, statt davon abzulenken.
3. **Stadt-Feed** (z. B. Hannover), erst wenn es in einer Stadt genug Nutzer gibt. Ein leerer Stadt-Feed wirkt tot und schadet mehr, als er nützt.

**Öffentliche Bewertungen bringen Pflichten mit.** Ein Stadt-Feed braucht Melden und Moderation, ein Verfahren für Hinweise auf rechtswidrige Inhalte nach dem Digital Services Act und einen Umgang mit Restaurants, die gegen eine schlechte Bewertung vorgehen. Ein reiner Freunde-Feed ist deutlich entspannter.

**Geld:** Ein Gruppen-Premium, das eine Person für die ganze Gruppe zahlt, z. B. 2,99 € im Monat oder einmalig etwa 15 € pro Gruppe. Fressungs-Wrapped ist ein guter Kandidat für eine Premium-Funktion (Details in Phase 8).

**Erst prüfen, dann zahlen:** Bevor wir Store-Kosten und Firmengründung bezahlen, nutzen 3 bis 5 fremde Gruppen die App. Entscheidend ist, wie viele davon nach 3 Monaten noch aktiv sind (Aufgabe in Phase 10).

## Offene Entscheidungen

E1 bis E5 sollten im Januar fallen: Sie bestimmen Phase 1 und 2 und starten die Firmengründung, die den längsten Vorlauf hat. Die Empfehlungen sind Vorschläge von Claude, keine Festlegung.

| Nr. | Entscheidung | Optionen | Empfehlung | Fällig vor | Status | Ergebnis |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | Technik der nativen App | Capacitor um die bestehende Web-App · React Native/Expo neu · Swift + Kotlin neu | Capacitor: wir behalten 100 % des Codes und ergänzen native Teile (Push, Kamera, Teilen, Haptik). Risiko Ablehnung als „reine Webseite“ (Apple-Regel 4.2) durch diese nativen Funktionen abfedern | Phase 5 | Offen |  |
| E2 | Anmeldearten | Nur E-Mail · E-Mail + Apple · E-Mail + Apple + Google | Alle drei. Sobald Google angeboten wird, verlangt Apple eine gleichwertige datenschutzfreundliche Option; Sign in with Apple erfüllt das sicher | Phase 1 | Offen |  |
| E3 | Rechtsform | GbR mit schriftlichem Gesellschaftsvertrag · UG (haftungsbeschränkt) · GmbH | Jetzt als GbR mit schriftlichem Vertrag starten (günstig, aber persönliche Haftung), vor dem Store-Launch Wechsel in eine UG prüfen (Haftung begrenzt, Apple-Organisationskonto braucht eingetragene Firma). UG ist keine Pflicht. Zuerst IHK-Erstgespräch, Vertrag vom Anwalt | Phase 9, spätestens vor Store-Konten | Offen |  |
| E4 | Entwicklerkonten | Privatperson · Organisation (Firma) | Organisation: Firmenname als Anbieter im Store, keine Privatadresse in den EU-Händlerangaben, bei Google entfällt der 12-Tester-Pflichttest für neue Privatkonten. Braucht D-U-N-S-Nummer | Phase 9 | Offen |  |
| E5 | Bestehende Daten | Übernehmen · Neustart | Übernehmen: unsere Gruppe wird die erste Gruppe im neuen Modell, alle Fressungen, Fotos und Statistiken bleiben | Phase 2 | Offen |  |
| E6 | Geschäftsmodell | Ganz kostenlos · Premium pro Gruppe (Abo) · Premium pro Person · Einmalkauf | Launch kostenlos, ab Version 1.1 ein Gruppen-Premium, das eine Person zahlt (z. B. 2,99 € im Monat oder einmalig etwa 15 €). Digitale Zusatzfunktionen müssen über Apple- bzw. Google-Käufe laufen | Phase 8 | Offen |  |
| E7 | Was Gruppen selbst einstellen können | Nur Fristen · + Mindestanzahl, Tickets, Erinnerungen · + eigene Kategorien und Gewichte | 1.0: Frist-Standard, Mindestanzahl, Tickets pro Rotation, Erinnerungszeiten, Gewichte der 4 Kategorien. Eigene Kategorien erst 1.1, weil Statistik und Historie daran hängen | Phase 3 | Offen |  |
| E8 | Karten und Restaurant-Suche | OSM wie heute · bezahlter Anbieter (z. B. MapTiler, Stadia, Geoapify) · Apple/Google Maps nativ | Ein Anbieter mit EU-Servern und kostenlosem Kontingent für Kacheln und Suche; Preise vor Phase 7 vergleichen | Phase 7 | Offen |  |
| E9 | Nutzungsstatistik (Analytics) | Keine · datenschutzfreundliches Tool (z. B. TelemetryDeck, PostHog EU) · Firebase/Google | Datenschutzfreundliches Tool ohne Werbe-Tracking; rechtlich klären, ob eine Einwilligung nötig ist | Phase 7 | Offen |  |
| E10 | Fehlerberichte (Crash Reporting) | Keine · Sentry (EU-Region) · Firebase Crashlytics | Sentry mit EU-Datenhaltung, deckt Web und native App ab | Phase 7 | Offen |  |
| E11 | Name und Marke | „Connoisseure“ behalten · neuer Name | Erst Markenrecherche (DPMA, EUIPO) und Store-Suche, dann entscheiden; Domain sichern | Phase 9 | Offen |  |
| E12 | Anteile, Vesting und Entscheidungsrechte | Feste Anteile jetzt · Anteile nach Arbeit bis Release (z. B. Slicing Pie) · Mischform; Marketing-Partner mit echten oder virtuellen Anteilen | Zwei Stufen: bis Release Anteile nach gezählter Arbeit (Cerells & Toms Vorarbeit als Startguthaben, Stichtag), danach Gehalt für Arbeit und Ausschüttung nach Anteilen. Vesting, Leaver- und Rückkaufregeln, Geschäftsführung (Vorschlag Cerell oder Cerell und Tom) jetzt festlegen | Phase 9 | Offen |  |
| E13 | Mindestalter | Ab 13 · ab 16 · ab 18 | Ab 16 (deutsche Altersgrenze für Einwilligung in die Datenverarbeitung); Altersfreigabe im Store passend wählen | Phase 6 | Offen |  |
| E14 | Sprache und Markt zum Launch | Nur Deutsch, DACH · Deutsch + Englisch, EU · weltweit | Nur Deutsch, Deutschland/Österreich/Schweiz; Texte aber zentral sammeln, damit Englisch später schnell geht | Phase 4 | Offen |  |
| E15 | Web-App nach dem Launch | Abschalten · intern weiter betreiben · öffentlich anbieten | Intern weiter betreiben (gleiche Codebasis, Testversion), nicht bewerben | Phase 11 | Offen |  |

## Phasen im Überblick

Der kritische Pfad läuft über Konten, Gruppen-Umbau, den 3-Monats-Test mit fremden Gruppen und die native App. Erst wenn der Test besteht, geben wir Geld für UG und Store-Konten aus. Firma, Recht und Betrieb laufen nebenher, müssen aber vor der Beta fertig sein. Geld verdienen kommt nach 1.0.

*Chart: Mit 3-Monats-Test vor der nativen App kommt der Launch im Oktober 2027 (Zeitachse der Phasen · Annahme Start Januar 2027)*

Rutscht der Gruppen-Umbau (Phase 2) um einen Monat, rutscht der Launch mit. Der Test lässt sich kaum kürzen, weil eine Rotation mehrere Wochen dauert und wir wissen wollen, ob Gruppen nach 3 Monaten noch dabei sind. Die native App entsteht in der zweiten Testhälfte, damit wenig Arbeit verloren ist, falls der Test durchfällt.

| Phase | Aufwand (Wochen, Teilzeit) | Braucht vorher | Läuft parallel zu |
| --- | --- | --- | --- |
| 0 Fundament | 2–3 | – | 9 |
| 1 Echte Konten | 3–5 | 0, E2, Apple-Konto | 9 |
| 2 Gruppen im Backend | 4–6 | 1, E5 | 6, 7, 9 |
| 3 Gruppen in der App | 3–4 | 2, E7 | 4, 5, 6 |
| 4 Einstieg und Schliff | 3–4 | 3 (teilweise) | 5 |
| 5 Native App | 4–6 | 0, E1; Push und Links brauchen 2 | 3, 4 |
| 6 Recht und Datenschutz | 2–3 | 9 (Firma, Domain) | 3, 4, 5 |
| 7 Betrieb und Qualität | 2–3, verteilt | E8–E10 | ab 2 durchgehend |
| 8 Geld verdienen | 2–3 | E6, Firma | nach 1.0 |
| 9 Firma und Organisation | 6–10 Vorlauf | E3, E4, E11, E12 | allem, ab sofort |
| 10 Beta | 13 (Test mit Web-App) plus 3–4 TestFlight | 2 bis 6 | 7 |
| 11 Store und Launch | 2–3 plus Puffer | 10, 6, 9 | – |

## Phasen im Detail

### Phase 0: Fundament legen

**Ziel:** Das Repo kann ein frisches Supabase-Projekt komplett aufbauen, und es gibt eine getrennte Testumgebung. Ohne das ist jeder größere Umbau ein Eingriff am offenen Herzen der Live-Datenbank.\
**Aufwand:** 2 bis 3 Wochen · **Braucht vorher:** nichts · **Blockiert:** alle Backend-Phasen

- [ ] Entscheidungen E1 bis E5 treffen
- [ ] Vollständige Sicherung der Live-Daten (Datenbank-Dump und Storage-Bucket `rating-photos`) ablegen
- [ ] **Blocker:** Fehlendes Basisschema (`members`, `meals`, `ratings`, `meal_participants`, `private.group_access`, `private.is_group_account`) aus der Live-Datenbank als erste Migration ins Repo holen
- [ ] Abgleich: Migrationen im Repo und in der Live-Datenbank stimmen überein (Migrationshistorie in Supabase)
- [ ] Supabase CLI einrichten, lokale Datenbank startet komplett aus `supabase/migrations`
- [ ] Zweites Supabase-Projekt „Staging“ für Tests und Beta anlegen
- [ ] Build-Schritt einführen (Vorschlag: Vite), damit Umgebungen (Entwicklung, Staging, Live) eigene Supabase-Adressen bekommen
- [ ] `supabase-js` und Leaflet über npm einbinden statt über CDN
- [ ] Pages-Deploy auf den gebauten Ordner umstellen, `/dev/` bleibt die Testversion
- [ ] `app.js` schrittweise in Module teilen (Anmeldung, Rotation, Bewertung, Karte, Fotos, Push, Statistik); kein Neuschreiben in einem Rutsch
- [ ] Automatischer Test der Datenbankrechte (RLS) in GitHub Actions, läuft gegen die lokale Datenbank
- [ ] Aufgabenverteilung klären: wer verantwortet Backend, App, Recht/Firma, Marketing

### Phase 1: Echte Konten

**Ziel:** Jede Person hat ein eigenes Konto, und das Backend weiß bei jeder Aktion sicher, wer sie ausführt.\
**Aufwand:** 3 bis 5 Wochen · **Braucht vorher:** Phase 0, E2; Sign in with Apple erst, wenn das Apple-Konto nach dem Test bezahlt ist · **Blockiert:** Phase 2

- [ ] Supabase Auth: Anmeldung per E-Mail-Code (6 Ziffern, in nativen Apps angenehmer als Magic Links)
- [ ] Google-Anmeldung einrichten; Sign in with Apple folgt in Phase 5, sobald das Apple-Konto nach dem Test bezahlt ist
- [ ] Eigener E-Mail-Versand über einen Anbieter mit eigener Domain (Supabase-Standardversand ist stark begrenzt)
- [ ] Schutz gegen Spam-Registrierungen (Captcha wie Cloudflare Turnstile oder hCaptcha, Rate Limits)
- [ ] Tabelle `profiles` (Anzeigename, Avatar) verknüpft mit `auth.users`
- [ ] `members` bekommt `user_id`; ein Mitglied gehört genau einem Konto
- [ ] **Blocker:** Alle RPCs leiten das handelnde Mitglied aus `auth.uid()` ab statt aus `p_member_id`; jede `SECURITY DEFINER`-Funktion einzeln prüfen
- [ ] Übergang für unsere 7: jede Person meldet sich neu an und übernimmt einmalig „ihr“ Mitglied mit einem Code
- [ ] Push-Abos an das Konto statt an das gewählte Mitglied binden
- [ ] Konto-Bildschirm: Name, E-Mail ändern, abmelden, alle Geräte abmelden
- [ ] Konto löschen (Pflicht bei Apple, Regel 5.1.1): Konto, Fotos und Push-Abos löschen; Bewertungen bleiben als „Ehemaliges Mitglied“ für die Gruppenstatistik (Entscheidung im Datenschutztext festhalten)
- [ ] Gruppen-PIN und gemeinsames Gruppenkonto abschalten, `GROUP_EMAIL` aus dem Code entfernen
- [ ] GUI-Checks auf Konten umstellen

### Phase 2: Mehrere Gruppen im Backend

**Ziel:** Beliebig viele Gruppen teilen sich eine Datenbank, und keine Gruppe sieht Daten einer anderen. Das ist der größte und riskanteste Umbau.\
**Aufwand:** 4 bis 6 Wochen · **Braucht vorher:** Phase 1, E5 · **Blockiert:** Phase 3, Beta

- [ ] Tabelle `groups` (Name, Bild, angelegt von, Einladungscode, Einstellungen)
- [ ] `members` wird zur Mitgliedschaft: `group_id`, `user_id`, Rolle (`admin`, `drawer`, `member`), aktiv, beigetreten am
- [ ] `group_id` an alle Gruppen-Tabellen: `meals`, `meal_participants`, `rotations` und alle `rotation_*`-Tabellen, `decision_rounds`, `decision_votes`, alle `rule_poll_*`-Tabellen
- [ ] Klären, was nicht zur Gruppe gehört: Merkliste (`saved_restaurants`) pro Person, Restaurant-Kontakte (`restaurant_contacts`) als gemeinsamer Zwischenspeicher, Push-Abos pro Konto
- [ ] Hilfsfunktionen `private.is_member(group_id)` und `private.has_role(group_id, rolle)`
- [ ] **Blocker:** Alle RLS-Regeln neu: `private.is_group_account()` (20 Stellen in 8 Migrationen) durch Mitgliedschaftsprüfung ersetzen
- [ ] Alle rund 67 Datenbankfunktionen bekommen die Gruppe als Parameter und prüfen Mitgliedschaft und Rolle
- [ ] Regeln, die heute global gelten, pro Gruppe: „Restaurant ist der Gruppe schon bekannt“, Statistik, Rotationen
- [ ] Storage: Fotopfade mit Gruppen-Präfix, Zugriffsregeln nach Pfad
- [ ] Cron-Jobs (Fristen, Erinnerungen) und Push-Trigger arbeiten pro Gruppe und benachrichtigen nur deren Mitglieder
- [ ] Indizes auf `group_id`, Supabase Security- und Performance-Advisor ohne Warnungen
- [ ] Datenumzug: unsere Gruppe als erste Gruppe anlegen, alle Daten zuordnen, Cerell als Admin und Ziehende; erst auf Staging proben
- [ ] **Blocker:** Automatischer Test: Mitglied von Gruppe A kann Gruppe B weder lesen noch ändern (Tabellen, Funktionen, Fotos)

### Phase 3: Gruppen in der App

**Ziel:** Nutzer gründen und verwalten Gruppen selbst, ohne dass wir etwas in der Datenbank ändern.\
**Aufwand:** 3 bis 4 Wochen · **Braucht vorher:** Phase 2, E7 · **Blockiert:** Phase 4, Beta

- [ ] Gruppe gründen: Name, Bild, Regeln mit sinnvollen Standardwerten
- [ ] Einladen per Link, Code und QR-Code; Link läuft ab, Admin kann ihn erneuern
- [ ] Beitritt über Link: Vorschau der Gruppe, dann beitreten (Anmeldung dazwischen, falls nötig)
- [ ] Gruppenwechsel, wenn man in mehreren Gruppen ist
- [ ] Mitglieder verwalten: Rollen vergeben, entfernen, Admin übertragen; Gruppe verlassen; Gruppe löschen
- [ ] Ziehen an die Rolle „Ziehende“ koppeln statt an `can_draw`; Option „jeder darf ziehen“
- [ ] Gruppeneinstellungen nach E7: Standardfrist (heute 7 Tage, 20:00), Mindestanzahl zum Start (heute 4), goldene Tickets pro Rotation (heute 1), Erinnerungszeiten (heute 2 Tage, 1 Tag, 2 Std., 1 Std., 30 Min.), Gewichte der Kategorien (heute Essen dreifach), Mehrheit für „Geht nicht“-Meldungen
- [ ] Datenbankfunktionen lesen diese Einstellungen statt fester Werte
- [ ] Sonder-Fressung in der App anlegen (Backend gibt es, Oberfläche fehlt; Entwürfe „Gruppe-Einstieg A/B/C“ liegen im Design-Canvas)
- [ ] Push-Einstellungen pro Gruppe
- [ ] GUI-Checks für Gründen, Einladen, Beitreten, Rollen

### Phase 4: Einstieg und Produktschliff

**Ziel:** Eine fremde Person versteht ohne Erklärung von uns, wie Rotation, Topf und goldenes Ticket funktionieren.\
**Aufwand:** 3 bis 4 Wochen · **Braucht vorher:** Phase 3 (teilweise parallel) · **Blockiert:** Beta

- [ ] Begrüßung in 3 bis 4 Schritten mit Pott als Erklärer (Rotation, Topf, Ziehung, goldenes Ticket)
- [ ] Erster Start: „Gruppe gründen“ oder „Einladung habe ich schon“
- [ ] Leere Zustände für neue Gruppen (keine Fressungen, keine Statistik, keine Fotos) mit klarem nächsten Schritt
- [ ] Beispielgruppe mit Testdaten zum Ausprobieren, die auch Apples Prüfer nutzen können
- [ ] Hilfe und Regeln in der App (heute nur in der README)
- [ ] Einstellungen: Konto, Gruppe, Benachrichtigungen, Rechtliches, Feedback, App-Version
- [ ] Alle Texte an einer Stelle sammeln (Vorbereitung für Englisch, E14)
- [ ] Fehler- und Offline-Zustände: kein Netz, Server nicht erreichbar, Sitzung abgelaufen
- [ ] Barrierefreiheit: VoiceOver und TalkBack, Kontraste, große Schrift, „Bewegung reduzieren“ (gibt es schon)
- [ ] Neue Bildschirme vorher im Design-Canvas entwerfen, dann bauen
- [ ] Startzeit und Bildgrößen prüfen (Ziel: App nutzbar in unter 2 Sekunden)

### Phase 5: Native App für iOS und Android

**Ziel:** Eine App aus den Stores, die sich wie eine echte App anfühlt und Apples Regel 4.2 („mehr als eine Webseite“) besteht.\
**Aufwand:** 4 bis 6 Wochen · **Braucht vorher:** E1, Phase 0; Push und Einladungslinks brauchen Phase 2 · **Blockiert:** Beta

- [ ] Capacitor einrichten (aktuelle Hauptversion), Ordner `ios/` und `android/` im Repo, vom Pages-Deploy ausgeschlossen
- [ ] Bauen für iOS klären: Mac mit Xcode oder Cloud-Build (z. B. Codemagic, GitHub Actions mit macOS)
- [ ] App-Kennung festlegen (z. B. `de.<firma>.connoisseure`), hängt an E11
- [ ] Nativer Push: APNs-Schlüssel bei Apple, Firebase-Projekt für Android; `push_subscriptions` um Plattform und Token erweitern; Edge Function `push` sendet an APNs und FCM, Web-Push bleibt für die Web-App
- [ ] Kamera und Fotomediathek nativ, mit Berechtigungstexten auf Deutsch
- [ ] Universal Links (iOS) und App Links (Android) auf eigener Domain für Einladungen und Push-Ziele wie `#details/<id>`
- [ ] Sign in with Apple und Google nativ (nicht über Browser-Weiterleitung)
- [ ] Teilen-Menü für Einladungen, Haptik bei Ziehung und Ticket, Statusleiste, Safe Areas, Splash Screen
- [ ] App-Icons in allen Größen aus `icons/logo-1024.png`, Android adaptive Icon
- [ ] Android-Zurück-Taste, Pull-to-Refresh, Tastatur-Verhalten prüfen
- [ ] Service Worker und Versionsprüfung in der nativen App abschalten (Updates kommen über den Store); Live-Updates per Capgo oder Appflow nur nach Prüfung der Store-Regeln
- [ ] Erzwungenes Update, wenn eine App-Version zu alt für das Backend ist
- [ ] Tests auf echten Geräten: älteres und neues iPhone, ein günstiges Android-Gerät
- [ ] Liste für Regel 4.2 abhaken: nativer Push, Kamera, Teilen, Haptik, Offline-Hinweis, keine sichtbaren Browser-Elemente

### Phase 6: Recht und Datenschutz

**Ziel:** Alles, was Apple, Google und die DSGVO verlangen, ist vorhanden, bevor externe Tester echte Daten eingeben.\
**Aufwand:** 2 bis 3 Wochen, parallel zu Phase 3 bis 5 · **Braucht vorher:** Firma und Domain (Phase 9), Liste aller Dienstleister (Phase 7) · **Blockiert:** externe Beta, Einreichung

- [ ] Impressum der Firma auf eigener Domain
- [ ] Datenschutzerklärung: Supabase (EU, Irland), Foto-Speicher, Apple- und Google-Push, Karten- und Suchanbieter, E-Mail-Versand, Sentry, Analytics
- [ ] Nutzungsbedingungen: Mindestalter (E13), Regeln für Fotos und Kommentare, Nutzungsrecht an hochgeladenen Fotos zur Anzeige in der Gruppe, später Abo-Bedingungen
- [ ] Auftragsverarbeitungsverträge (AVV) mit allen Dienstleistern abschließen und ablegen
- [ ] Verzeichnis der Verarbeitungstätigkeiten anlegen
- [ ] Konto löschen in der App (aus Phase 1) plus Lösch-Anfrage über eine Webseite (verlangt Google)
- [ ] Datenexport für Nutzer (Auskunft und Datenübertragbarkeit nach DSGVO)
- [ ] Nutzerinhalte nach Apple-Regel 1.2: Fotos und Kommentare melden, Nutzer blockieren, Admin entfernt Inhalte, Kontaktadresse für Meldungen, festgelegter Ablauf, wer Meldungen bearbeitet
- [ ] App-Datenschutzangaben bei Apple und Datensicherheits-Formular bei Google ausfüllen
- [ ] Privacy Manifest (`PrivacyInfo.xcprivacy`) für die App und alle eingebundenen SDKs
- [ ] Kein Tracking über Apps hinweg, daher kein ATT-Dialog; das schriftlich festhalten
- [ ] Einwilligung für Analytics, falls rechtlich nötig (E9)
- [ ] Altersfreigabe-Fragebögen bei Apple und Google (IARC)
- [ ] EU-Händlerstatus (Digital Services Act) in App Store Connect angeben
- [ ] Exportangaben zur Verschlüsselung (nur Standard-HTTPS) in App Store Connect
- [ ] Rechtstexte prüfen lassen (Anwalt oder geprüfter Generator)

### Phase 7: Betrieb, Sicherheit und Qualität

**Ziel:** Wir merken Probleme vor den Nutzern, und ein Fehler kostet keine Daten.\
**Aufwand:** 2 bis 3 Wochen, verteilt ab Phase 2 · **Braucht vorher:** E8 bis E10 · **Blockiert:** Launch

- [ ] Supabase Pro-Plan für das Live-Projekt (tägliche Backups, kein Pausieren); Health-Check-Workflow danach entfernen
- [ ] Prüfen, ob Point-in-Time-Recovery sich lohnt
- [ ] Wiederherstellung einmal üben (Backup in Staging einspielen)
- [ ] Sentry in Web-App und nativer App, mit Quellzuordnung (Source Maps)
- [ ] Analytics nach E9 mit wenigen Kennzahlen: Gruppen gegründet, Einladungen angenommen, Rotationen abgeschlossen, aktive Gruppen nach 30 Tagen
- [ ] Warnungen bei Fehlern in der Edge Function `push` und bei fehlgeschlagenen Cron-Jobs
- [ ] Karten und Suche auf den Anbieter aus E8 umstellen, API-Schlüssel auf unsere Domains und Apps beschränken
- [ ] Grenzen pro Gruppe: Anzahl und Größe der Fotos, Mitglieder pro Gruppe, Gruppen pro Person
- [ ] Sicherheits-Review aller Datenbankfunktionen und Regeln (Supabase Advisor, Code-Review, Versuch, fremde Gruppen zu lesen)
- [ ] Lasttest mit 100 simulierten Gruppen auf Staging
- [ ] Abwärtskompatibilität: alte App-Versionen bleiben im Umlauf; Datenbankänderungen so planen, dass die Vorgängerversion weiter funktioniert
- [ ] Release-Ablauf aufschreiben: Versionsnummern, Änderungsliste, Reihenfolge Migration vor App-Update
- [ ] Support: Adresse wie support@domain, Feedback-Knopf in der App, Antwortzeit festlegen

### Phase 8: Geld verdienen

**Ziel:** Ein Geschäftsmodell, das zur Gruppen-App passt und die laufenden Kosten deckt. Kann nach 1.0 kommen.\
**Aufwand:** 2 bis 3 Wochen · **Braucht vorher:** E6, Firma mit Bankkonto, Store-Verträge für kostenpflichtige Apps · **Blockiert:** nichts für 1.0

- [ ] E6 entscheiden
- [ ] Premium-Umfang festlegen; die kostenlose Version muss für eine Gruppe voll nutzbar bleiben (Ideen: mehr Fotospeicher, Fressungs-Wrapped, eigene Kategorien, Export, mehrere Gruppen)
- [ ] Preisidee prüfen: ein Gruppen-Premium, das eine Person für alle zahlt, z. B. 2,99 € im Monat oder einmalig etwa 15 € pro Gruppe; Fressungs-Wrapped als Premium-Funktion
- [ ] Wer zahlt bei „Premium pro Gruppe“: Admin, mit Hinweis an die Gruppe
- [ ] Käufe über Apple und Google abwickeln, z. B. mit RevenueCat; Status serverseitig an der Gruppe speichern
- [ ] Apple Small Business Program beantragen (15 % statt 30 % Provision)
- [ ] Preise, Testzeitraum, Bezahlbildschirm, „Käufe wiederherstellen“ (Pflicht bei Apple)
- [ ] Store-Umsätze in der Buchhaltung abbilden (mit Steuerberater)

### Phase 9: Firma und Organisation

**Ziel:** Eine Firma, die die App, den Code und die Store-Konten besitzt, mit klaren Regeln zwischen den Gründern.\
**Aufwand:** wenig Entwicklungszeit, aber 6 bis 10 Wochen Vorlauf (Notar, Register, D-U-N-S, Kontoprüfungen) · **Braucht vorher:** E3, E4, E11, E12 · **Blockiert:** Store-Konten, Rechtstexte, Einreichung. **Jetzt starten, läuft parallel zu allem.**

- [ ] **Zuerst:** Struktur der Firma grundsätzlich klären. Fünf Freunde wollen mitmachen; offen ist, wer wofür wie viele Anteile bekommt und wer was entscheidet.
  - Idee mit zwei Stufen: Bis zum Release gibt es Anteile für geleistete Arbeit (z. B. Slicing Pie mit gezählten Stunden, Cerells bisherige Arbeit als Startguthaben, fester Stichtag). Nach dem Release gibt es Gehalt für tatsächliche Arbeit, Ausschüttungen laufen nach Anteilen.
  - Jetzt im Vertrag festlegen: wer wie viele Anteile bekommt, Vesting, Leaver- und Rückkaufregeln, Entscheidungsrechte (Vorschlag: Geschäftsführung Cerell und Tom, Gehälter per Mehrheit).
  - Rechtsform (E3): Start als GbR mit schriftlichem Gesellschaftsvertrag (günstig, aber persönliche Haftung). Vor dem Store-Launch den Wechsel in eine UG prüfen (Haftung begrenzt; Apples Organisationskonto braucht eine eingetragene Firma mit D-U-N-S-Nummer). Eine UG ist keine Pflicht.
- [ ] **Tipp:** Kostenloses Erstgespräch bei der [persönlichen Gründungsberatung der IHK Hannover](https://www.ihk.de/hannover/hauptnavigation/gruendung-sicherung-nachfolge/existenzgruendung/persoenliche-beratung-der-ihk-5181836) vereinbaren, dazu die Sprechtage der NBank nutzen. Die offenen Fragen von oben als Liste mitnehmen.
- [ ] Steuerberater suchen, Rechtsform (E3) und Kosten durchsprechen
- [ ] Den endgültigen Gesellschaftsvertrag nach dem Erstgespräch von einem Anwalt aufsetzen lassen: Anteile, Vesting und Cliff, Good- und Bad-Leaver, Rückkauf, Entscheidungsrechte, Wettbewerbsverbot, Mitverkaufsrechte
- [ ] Bei einer UG: Notartermin, Eintragung ins Handelsregister, Transparenzregister
- [ ] **Blocker:** Rechte an allem bisherigen Code, Design und Logo per Vertrag auf die Firma übertragen, von allen, die beigetragen haben (auch Mitwirkende wie Tom)
- [ ] Geschäftskonto, Gewerbeanmeldung, steuerliche Erfassung beim Finanzamt
- [ ] D-U-N-S-Nummer für die Firma beantragen (kostenlos, braucht Vorlauf)
- [ ] Apple Developer Program als Organisation (99 USD pro Jahr), erst nach bestandenem Test
- [ ] Google Play Console als Organisation (25 USD einmalig), Identitätsprüfung, erst nach bestandenem Test
- [ ] Domain sichern, E-Mail-Adressen einrichten (support@, datenschutz@, hallo@)
- [ ] Markenrecherche für „Connoisseure“, danach Marke beim DPMA oder EUIPO anmelden (E11)

  Vorrecherche 14.12.2026 (Claude, keine Rechtsberatung): Ergebnis **riskant, aber nicht belegt**. Die Schreibweise „Connoisseure“ ist im Netz und in den Stores praktisch unbenutzt; connoisseure.com, .de und .app sind laut Registry-Abfrage (RDAP) nicht registriert. Hauptrisiko ist, dass „Connoisseur“ (Kenner, Feinschmecker) für eine Bewertungs-App als beschreibend gilt und eine Wortmarke abgelehnt wird. Gefundene ältere Marken: [CONNOISSEUR von Aramark](https://trademarks.justia.com/764/25/connoisseur-76425824.html) (USA, Klasse 43, aktiv) und viele „X Connoisseur“-Marken in anderen Klassen; Apps wie [Connoisseur: Learn Art History](https://apps.apple.com/us/app/connoisseur/id6505047470) in fremden Bereichen. TMview/EUIPO/DPMA/WIPO-Register und Instagram/TikTok konnten nicht automatisch abgefragt werden, das muss noch manuell passieren. Empfehlung: Domains jetzt sichern, Wort-Bild-Marke oder Zusatz (z. B. „Connoisseure – Fressung“) prüfen, vor Anmeldung Markenanwalt fragen.
- [ ] Vereinbarung mit einem Marketing-Partner, falls es einen gibt (E12)
- [ ] Buchhaltung einrichten, Belege für alle bisherigen Kosten sammeln
- [ ] Prüfen, ob eine Betriebs- oder Cyber-Haftpflicht sinnvoll ist

### Phase 10: Beta mit anderen Gruppen

**Ziel:** Mindestens drei fremde Freundesgruppen spielen eine ganze Rotation durch, ohne dass wir eingreifen müssen.\
**Aufwand:** 3 Monate Test mit der Web-App direkt nach Phase 4, danach 3 bis 4 Wochen TestFlight mit der nativen App · **Braucht vorher:** Phasen 2 bis 4 für den Test, 5 und 6 für TestFlight · **Blockiert:** Launch

- [ ] **Vorab prüfen, bevor wir Geld ausgeben:** 3 bis 5 fremde Gruppen nutzen die Web-App vom Home-Bildschirm, ohne Store. Nach 3 Monaten zählen, wie viele Gruppen noch aktiv sind (Vorschlag für die Schwelle: mindestens die Hälfte). Erst danach Store-Konten und kostenpflichtige Pläne bezahlen
- [ ] Interne Beta: unsere Gruppe auf der nativen App über TestFlight und Googles internen Test
- [ ] Umzug unserer Gruppe ins neue System (E5): Termin, Backup, Plan für den Notfall-Rückweg
- [ ] 3 bis 5 befreundete Gruppen (etwa 20 bis 40 Personen) einladen
- [ ] TestFlight für externe Tester (braucht eine Beta-Prüfung durch Apple)
- [ ] Google: geschlossener Test; bei einem Privatkonto Pflicht mit mindestens 12 Testern über 14 Tage
- [ ] Feedback-Kanal: Knopf in der App plus eine Chatgruppe mit den Testern; wöchentlich auswerten
- [ ] Go/No-Go-Kriterien: jede Testgruppe schafft eine ganze Rotation, zwei Wochen ohne kritischen Fehler, mindestens 99 % absturzfreie Sitzungen, Einladen klappt ohne Hilfe

### Phase 11: Store-Auftritt und Launch

**Ziel:** Die App ist in beiden Stores veröffentlicht, und die ersten fremden Gruppen finden sie.\
**Aufwand:** 2 bis 3 Wochen plus Puffer für 1 bis 2 Ablehnungsrunden · **Braucht vorher:** Beta bestanden, Phase 6 und 9 · **Blockiert:** –

- [ ] Store-Texte: Name, Untertitel, Beschreibung, Schlüsselwörter, Kategorie (z. B. Essen & Trinken)
- [ ] Screenshots für iPhone und Android, Feature-Grafik für Google Play; vorher entscheiden, ob es eine iPad-Version gibt (Vorschlag: nur iPhone)
- [ ] Optional: kurzes Vorschauvideo (Ziehung mit Pott)
- [ ] Landingpage auf eigener Domain mit Datenschutz, Impressum, Support und Rückfall für Einladungslinks ohne App
- [ ] Prüfhinweise für Apple: Demo-Konto in einer gefüllten Gruppe, kurze Erklärung der Rotation
- [ ] Einreichen bei Apple und Google; gestaffelte Veröffentlichung aktivieren
- [ ] Nach einer gelungenen Fressung um eine Store-Bewertung bitten (nativer Bewertungsdialog)
- [ ] Marketing-Grundlage: Instagram- und TikTok-Kanal mit Pott, Inhalte aus echten Fressungen, Pressetext
- [ ] Erste Reichweite: eigenes Umfeld, Food-Blogger und -Accounts aus der Region, Uni- und Vereinsgruppen
- [ ] Wachstum in der App: Einladungslink als Hauptweg, teilbare Bilder (Bewertung, später Wrapped)

### Phase 12: Nach dem Launch

**Ziel:** Stabil bleiben und aus echten Daten lernen, was als Nächstes kommt.

- [ ] Erste zwei Wochen täglich Fehlerberichte, Bewertungen und Support-Postfach ansehen
- [ ] Ablauf für schnelle Fehlerbehebungen (Hotfix) inklusive beschleunigter Prüfung bei Apple
- [ ] Monatlich Kennzahlen ansehen: neue Gruppen, aktive Gruppen nach 30 Tagen, abgeschlossene Rotationen
- [ ] Ideen aus der [Ideenliste](https://claude.ai/artifact/WKXvfiJQo7osWybsSov1n9) priorisieren: Kritiker-Profil, Fressungs-Wrapped, Anstupsen, Abzeichen
- [ ] Stufe 2 der Produktvision: Einzelbewertungen ohne Gruppen-Fressung, Freunde-Feed, „In den Topf werfen“ mit einem Tipp aus jeder Einzelbewertung
- [ ] Freundschaften bzw. Folgen zwischen Konten (Grundlage für den Freunde-Feed), mit Privatsphäre-Einstellung, wer meine Einzelbewertungen sieht
- [ ] Stufe 3 erst, wenn eine Stadt genug Nutzer hat: Stadt-Feed (z. B. Hannover); vorher Melden, Moderation, DSA-Meldeverfahren und rechtliche Prüfung für öffentliche Bewertungen
- [ ] Englische Version (E14), Premium (Phase 8), eigene Kategorien (E7)
- [ ] Jährliche Pflichten: Android-Ziel-API-Level, neue iOS-Version, Apple-Mitgliedschaft verlängern

## Kosten

Bis zum Launch rechnen wir mit etwa **1.500 bis 3.500 € einmalig** (vor allem Firmengründung, Rechtstexte, Marke) und danach mit **etwa 40 bis 80 € im Monat**, solange die Nutzerzahl klein ist. Alle Beträge sind ungefähr und vor dem Kauf zu prüfen.

| Posten | Kosten (ca.) | Wann |
| --- | --- | --- |
| Apple Developer Program | 99 USD pro Jahr | Phase 9 |
| Google Play Console | 25 USD einmalig | Phase 9 |
| Supabase Pro (Live-Projekt) | ab 25 USD pro Monat plus Nutzung; Staging kann im Free-Plan bleiben | Phase 7 |
| Domain | 10 bis 30 € pro Jahr | Phase 1 |
| E-Mail-Versand (Anmeldecodes) | kostenloses Kontingent, danach ab ca. 15 € pro Monat | Phase 1 |
| Karten und Suche | kostenloses Kontingent, danach nach Nutzung | Phase 7 |
| Sentry, Analytics | kostenloses Kontingent reicht anfangs | Phase 7 |
| UG-Gründung (Notar, Register) | ca. 500 bis 1.000 € plus Stammkapital | Phase 9 |
| Steuerberater | ab ca. 500 € pro Jahr | Phase 9 |
| Markenanmeldung DPMA (bis 3 Klassen) | ca. 290 € | Phase 9 |
| Rechtstexte (Anwalt oder Generator) | 0 bis 1.500 € | Phase 6 |
| Mac für iOS-Builds, falls keiner da ist | ab ca. 700 €, alternativ Cloud-Build mit kostenlosem Kontingent | Phase 5 |

## Risiken

| Risiko | Was passiert | Gegenmittel |
| --- | --- | --- |
| Apple lehnt die App als „verpackte Webseite“ ab (Regel 4.2) | Launch verschiebt sich um Wochen | Native Funktionen aus Phase 5 von Anfang an; früh eine TestFlight-Prüfung durchlaufen |
| Daten einer Gruppe sind für eine andere sichtbar | Datenschutzvorfall, Vertrauen weg | Automatische RLS-Tests als Blocker, Sicherheits-Review vor der Beta |
| Der Gruppen-Umbau beschädigt unsere Live-Daten | Fressungen oder Fotos verloren | Erst auf Staging, vorher Backup, Wiederherstellung geübt |
| Zeitplan rutscht, weil alles nebenher läuft | Motivation sinkt | Jede Phase liefert etwas Nutzbares für unsere Gruppe; einmal im Monat den Plan gemeinsam durchgehen |
| Streit zwischen Gründern | Projekt steht still | Gesellschaftervertrag mit Vesting und klaren Rollen vor der ersten großen Ausgabe |
| Name oder Marke ist schon belegt | Umbenennen kurz vor Launch | Markenrecherche jetzt, nicht in Phase 11 |
| Fotos treiben Speicher- und Datenkosten | Kosten wachsen schneller als Nutzer | Grenzen pro Gruppe, Vorschaubilder (gibt es schon), Kosten monatlich ansehen |
| Unangemessene Fotos oder Kommentare | Ablehnung im Store, Ärger | Melden, Blockieren, Moderationsablauf aus Phase 6 |
| Große Einzeldatei `app.js` macht Änderungen fehleranfällig | Mehr Fehler pro Umbau | Modulaufteilung in Phase 0, GUI-Checks bleiben Pflicht |

## Quellen und Stand

Preise und Store-Regeln sind Stand Dezember 2026 und ändern sich regelmäßig. Vor jeder Phase auf den offiziellen Seiten gegenprüfen.

- [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (Regeln 1.2 Nutzerinhalte, 4.2 Mindestfunktion, 4.8 Anmeldedienste, 5.1.1 Konto löschen)
- [Google Play: Testanforderungen für neue Privatkonten](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Supabase Preise](https://supabase.com/pricing)
- [Capacitor Push Notifications](https://capacitorjs.com/docs/apis/push-notifications)
- Repo-Stand: Branch `dev`, Commit `d584f48`; Supabase-Projekt in eu-west-1
