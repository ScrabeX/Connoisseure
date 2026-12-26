# Connoisseure – App für iOS und Android

Die native App zu Connoisseure, gebaut mit [Expo](https://docs.expo.dev) (React Native, SDK 58) und TypeScript. Die Web-App im Repository-Root bleibt davon unberührt.

**Stand:** Klickbarer Prototyp des Triple-A-Designs mit rund 200 Screens. Alles sind Beispieldaten. Es gibt keine Verbindung zur Datenbank, und nach dem Neuladen fängt alles von vorne an. Nur die gewählte Darstellung (hell oder dunkel) bleibt.

## Starten

Du brauchst Node.js 22 (ab 22.13) oder 24 und auf dem Handy die App **Expo Go** (App Store oder Google Play).

```bash
cd mobile
npm install
npx expo start
```

Im Terminal erscheint ein QR-Code. Scanne ihn mit der Kamera-App (iPhone) bzw. aus Expo Go heraus (Android). Handy und Rechner müssen im selben WLAN sein. Klappt das nicht, hilft `npx expo start --tunnel`.

Mit `w` im Terminal öffnet sich der Prototyp im Browser. Änderungen am Code erscheinen sofort. Ein Neuladen erzwingst du mit `r`.

## Durchklicken

**Anmelden:** Mit Apple oder Google landest du in einem fertigen Beispielkonto mit drei Gruppen. Mit E-Mail legst du ein neues, leeres Konto an.

**Testmenü:** Der kleine Griff „Test“ am rechten Rand spielt alles, was sonst andere oder die Zeit erledigen. Du findest es auch in den Einstellungen.

- **Was als Nächstes passiert:** Die anderen werfen Lose ein, sagen zu, reservieren oder bewerten. So spielst du eine ganze Runde allein durch.
- **Zu einer Phase springen:** vom Sammeln bis „Runde durch“.
- **Du bist:** Admin oder Mitglied.
- **Verbindung:** zeigt, wie die App beim Laden, bei Fehlern und ohne Netz aussieht.
- **App abstürzen lassen:** zeigt die Seite, die bei einem Fehler erscheint.
- **Alle Screens des Designs:** öffnet jeden Screen direkt über seine Nummer, zum Beispiel B4.05.

**Codes:** Jeder Code gilt. Zum Ausprobieren der Fehler: Ein Login-Code, der auf 0 endet, ist falsch, und ein Einladungs- oder Freunde-Code, der auf Z endet, ist unbekannt.

Telefon, Karten, Website, Kamera und Teilen sind nur angedeutet, die App sagt dann, was sich dort öffnen würde.

## Prüfen

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint, inklusive Architekturregel (siehe unten)
npm test            # Logik-Tests (Ablauf einer Runde, Likes und Kommentare, Score, Aktivität, Datumsformat, Stadtplan, Karte der Restaurant-Seite, Karten zum Teilen, Herunterwischen der Blätter, Absturz-Reports ohne Persönliches) mit dem Test-Runner von Node
```

## Aufbau

```
src/
  app/          Screens. Jede Datei ist eine Route (Expo Router), _layout.tsx legt die Navigation fest.
    (tabs)/       Tab-Leiste: index = Gruppe, saved = Merkliste, feed = Feed, profile = Profil
    test.tsx      Liste aller Screens, nur im Prototyp
  home/         Startseite der Gruppe: die Hauptkarte je Phase (hero/), der Topf, Runden und Statistik
  propose/      Vorschlagen und Goldenes Ticket
  feast/        Festmahl nachlesen und teilen
  rating/       Bewerten
  map/          Der Stadtplan, in dem man wischt und zoomt, und die Restaurants darauf
  start/ groups/ friends/ places/ settings/ profile/   Bausteine der übrigen Bereiche
  sheets/       Was von unten aufgeht, und Dialoge
  components/   Das Design-System: Farben (theme.ts), Schriften (text.tsx), Knöpfe, Karten, Listen, Pott …
  demo/         Nur im Prototyp: Beispieldaten (data.ts), Zustand und Ablauf (store.ts), Testmenü, Screen-Liste (boards/)
  lib/          Reine Logik ohne UI, mit Tests
  lib/api/      Die gesamte Kommunikation mit dem Backend. Der Prototyp benutzt sie nicht.
```

Ordner in Klammern wie `(tabs)` gruppieren Screens, tauchen aber nicht in der URL auf: `src/app/(tabs)/saved.tsx` ist die Route `/saved`.

### Hell und Dunkel

Unter Profil, Einstellungen, „Darstellung“ wählt man Automatisch (wie das Handy), Hell oder Dunkel. Die Wahl bleibt nach dem Neustart erhalten.

- Farben holt jeder Baustein mit `const { colors, shadows } = useTheme()` (theme.ts), nie als Hex-Wert. Jede Rolle hat dort einen hellen und einen dunklen Wert.
- `surface` ist eine Karte, `raised` ein Blatt oder Dialog. In Blättern werden Karten von selbst heller.
- Flächen, die in beiden Darstellungen dunkel oder farbig sind (`dark`, `heroGreen`, `heroCopper`), tragen immer `onDark`.
- Was für alle gleich aussehen muss, steht in `<ThemeContext value={light}>`: Bilder zum Teilen, die Auslosung, das Goldene Ticket, die Enthüllung, Fotos im Vollbild und der Scanner. QR-Codes bleiben immer dunkel auf Weiß.
- Pott und die Stadtpläne (`assets/demo/map/dark/`) sind für den Dunkelmodus eigens gezeichnet.

### Bewegung

Neue Screens benutzen diese Bausteine aus `components/` statt eigener Animationen:

- `Press` (press.tsx): Knopf oder Karte, die unter dem Finger nachgibt.
- `Swap` (swap.tsx): tauscht Inhalt aus, zum Beispiel beim Reiter. Neues kommt von der Seite, auf der es liegt.
- `Slot` (swap.tsx): Teil einer Liste. Kommt etwas dazu oder verschwindet, rückt der Rest nach.
- `Pop` (swap.tsx): lässt ein Symbol aufploppen, etwa Haken und Lesezeichen.
- `Sheet` (overlay.tsx) und `TallSheet` (tall-sheet.tsx): Blatt von unten. Es folgt dem Finger und hat deshalb kein Kreuz. Gebaut ist das in bottom-sheet.tsx. Dreht oder scrollt im Blatt noch etwas Eigenes, kommt es in `KeepsStill`.
- `SwipeTabs` (swipe-tabs.tsx): Seiten nebeneinander, die man auch mit dem Finger wechselt.
- `useGlide` (motion.ts): lässt einen Wert gleiten statt springen, etwa die Kapsel in der Tab-Leiste.
- `once` (motion.ts): eine Bewegung mit eigenen Zwischenschritten. Ohne sie blitzt auf dem Handy kurz das Ende auf, bevor die Bewegung anfängt.

Mit „Bewegung reduzieren“ in den Einstellungen des Handys steht alles still.

Oben bleibt nirgends eine Leiste stehen: Der Kopf einer Seite und der Titel eines Blatts gehören zum Inhalt und scrollen mit weg (`Screen` und `Sheet` machen das von selbst). Unter Uhr und Batterie liegt auch keine Fläche: `TopEdge` (top-edge.tsx) lässt den Inhalt dort weich auslaufen. Scroll-Listen fangen deshalb erst unter der Statusleiste an, sonst malt iOS dort seinen eigenen Rand.

### Karten zum Teilen

`ScaledStory` (feast/story-card.tsx) zeichnet eine geteilte Bewertung, als Bild für eine Story oder als Karte im Feed. Acht Designs sind für Karten mit Foto (photo-designs.tsx), fünf für Karten ohne (plain-designs.tsx), jedes gibt es in drei Farben.

- Welche Designs und Farben es gibt und wie viel Text darauf passt, steht in feast/story.ts. Ein neues Design braucht dort eine Zeile, dazu seine Zeichnung und eine kleine Vorschau in design-tile.tsx.
- Alle Maße gelten für eine 270 breite Karte. `ScaledStory` macht sie so groß, wie sie sein soll.
- Ein Text bekommt nie einen Kasten, der niedriger ist als seine Zeile: Der Browser zeigt trotzdem alles, das iPhone schneidet ihn ab. Für große Ziffern gibt es `Digits`, für Schatten und schräge Schrift `air` (story-parts.tsx).
- Flächen und Linien auf einem schrägen Zettel brauchen `smooth`, sonst haben ihre Kanten auf dem iPhone Treppchen. Wo zwei Flächen aneinanderstoßen, überlappen sie sich um 1, sonst bleibt dort eine feine Linie.
- Das Foto füllt immer die ganze Karte, ein Design ändert nur den unteren Teil. Ohne Foto ist die Karte im Feed ein Drittel niedriger.
- Die Fotos vom Essen sind freie Bilder von Flickr (Lizenz CC BY 2.0). Wer sie gemacht hat, steht in `assets/demo/food/CREDITS.md`.

### Feed

`FeedPost` (friends/feed-post.tsx) ist ein Beitrag: wer und wann, die geteilte Karte, darunter Herz und Kommentare. Derselbe Baustein steht oben auf der Seite des Beitrags (`app/post/[id].tsx`). Likes und Kommentare liegen im Zustand je Beitrag (`reactions` in demo/store.ts), `reactionsTo` lässt dabei blockierte Leute weg. „Melden“ zeigt nur den Ablauf und verschickt nichts.

### Stadtplan

Der Plan besteht aus fertigen Bildern in `assets/demo/map/`: Hannover in vier Zoomstufen, dazu ein Stück Celle und Berlin. Gezeichnet sind sie aus freien Daten von OpenStreetMap (Lizenz ODbL, bezogen über Overture Maps). Deshalb steht auf jeder größeren Karte „© OpenStreetMap“. Die Bilder zeigt `expo-image`: Es behält sie im Speicher, darum steht die Karte im Vollbild sofort. Tippen wertet die Karte selbst aus: Es zählt das Restaurant, das dem Finger am nächsten ist. Ein kleiner Ausschnitt (`MapStill`) ist ein Bild. Mit `onOpen` lässt er sich wischen und zoomen, und ein Tipp öffnet ihn im Vollbild.

### Absturz-Reports

Stürzt ein Screen ab, fängt `ErrorBoundary` in `app/_layout.tsx` das ab und zeigt `CrashScreen` (crash-screen.tsx) statt eines weißen Bildschirms. Gemeldet wird der Fehler an [Sentry](https://sentry.io), eingerichtet in `lib/crash-reports.ts`. **Noch ist das aus:** Es fehlt das Konto, und solange `SENTRY_DSN` leer ist, wird nichts verschickt.

Mit geht: der Fehler, die Stelle im Code, Handymodell, System- und App-Version und was die App kurz davor getan hat. Nicht mit gehen Name, E-Mail, IP-Adresse, Fotos, Screenshots und Suchwörter (`lib/without-personal-data.ts`). Fehlertexte gehen immer mit, also nie Eingaben hineinschreiben.

Einschalten:

1. Konto bei Sentry anlegen, beim Anlegen der Organisation als Speicherort **EU** wählen (lässt sich später nicht ändern), dann ein Projekt für React Native.
2. Die DSN des Projekts in `lib/crash-reports.ts` eintragen. Sie ist nicht geheim.
3. Prüfen: `npx expo start --no-dev`, in Expo Go öffnen und im Testmenü „App abstürzen lassen“. Der Fehler muss bei Sentry auftauchen. Ohne `--no-dev` meldet sich die App beim Entwickeln nicht.
4. Vor dem ersten eigenen Build das Plugin `@sentry/react-native/expo` (mit `organization` und `project`) in `app.json` eintragen, in `metro.config.js` `getSentryExpoConfig` benutzen und bei EAS das geheime `SENTRY_AUTH_TOKEN` hinterlegen. Erst damit stehen in den Reports lesbare Zeilen aus unserem Code. Ohne Token bricht der Build mit dem Plugin ab.
5. In einem eigenen Build auch einen Absturz außerhalb von JavaScript prüfen (`Sentry.nativeCrash()`). Expo Go kann solche nicht melden.

### Architekturregel

Screens und Bausteine holen ihre Daten nur aus `@/demo`, vor allem mit `useGroup()` und `useDemo()`. `npm run lint` meldet jeden Import von `@supabase/...` oder `@/lib/api` als Fehler, damit der Prototyp garantiert nichts in der Datenbank ändert.

### Vom Prototyp zur echten App

1. Hooks bauen, die dieselben Daten über `src/lib/api/` laden, und damit `useGroup()` und `useDemo()` in den Screens ersetzen. Die Hooks aus dem Gerüst stehen noch in der Historie von `feat/expo-app`.
2. Was in `demo/store.ts` den Ablauf steuert (Auslosung, Veto, Abschluss einer Runde), gehört ins Backend.
3. `src/demo/`, `app/test.tsx` und den Test-Knopf in `app/_layout.tsx` löschen und in `eslint.config.js` die Regel für `@/lib/api` entfernen.

## Noch offen

- Eigene Fotos vom Essen, bis dahin stehen dort acht freie Bilder
- Echte Rechtstexte und die Übersetzung ins Englische
- Push-Nachrichten, Kamera und Teilen in echt
- Ein echter Kartendienst, denn die Bilder zeigen nur die Städte aus den Beispieldaten
- App-Icon und Splash im Connoisseure-Design
- Absturz-Reports einschalten, sobald es das Sentry-Konto gibt (siehe oben)
- Store-Builds mit EAS (Bundle-ID, Signierung)
