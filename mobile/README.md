# Connoisseure – App für iOS und Android

Die native App zu Connoisseure, gebaut mit [Expo](https://docs.expo.dev) (React Native, SDK 58) und TypeScript. Die Web-App im Repository-Root bleibt davon unberührt. Beide nutzen dasselbe Supabase-Backend.

**Stand:** Gerüst. Echt sind Anmeldung (Gruppen-PIN), Vorname wählen, Profil (Vorname wechseln, Abmelden) und der Tab **Historie**. Alle anderen Screens sind Platzhalter, die beschreiben, was dort hinkommt.

## Starten

Du brauchst Node.js 20 oder neuer und auf dem Handy die App **Expo Go** (App Store oder Google Play).

```bash
cd mobile
npm install
npx expo start
```

Im Terminal erscheint ein QR-Code. Scanne ihn mit der Kamera-App (iPhone) bzw. aus Expo Go heraus (Android). Handy und Rechner müssen im selben WLAN sein. Klappt das nicht, hilft `npx expo start --tunnel`.

Änderungen am Code erscheinen sofort auf dem Handy. Ein Neuladen erzwingst du mit `r` im Terminal.

## Prüfen

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint, inklusive Architekturregel (siehe unten)
npm test            # Logik-Tests (Score, Aktivität, Datumsformat) mit dem Test-Runner von Node
```

## Aufbau

```
src/
  app/          Screens. Jede Datei ist eine Route (Expo Router), _layout.tsx legt die Navigation fest.
    _layout.tsx   Root: Login → Vorname wählen → App (Stack.Protected)
    login.tsx, member.tsx
    (tabs)/       Tab-Leiste: index = Fressung, history = Historie, saved = Merkliste, stats = Statistik
    (modals)/     Alles, was als Blatt von unten aufgeht: Profil, Bewerten, Live-Ziehung …
    meal/[id].tsx Details einer Fressung ([id] ist ein Parameter in der URL)
  components/   UI-Bausteine ohne Datenabruf (Button, Avatar, ScoreBadge, HistoryCard …) und die Farben
  hooks/        Datenabruf für Screens: useMembers(), useMeals() … (TanStack Query)
  lib/api/      Die gesamte Kommunikation mit dem Backend: getMeals(), signInWithGroupPin() …
  lib/          Reine Logik ohne Backend und ohne UI (Score-Berechnung, Datumsformate) mit Tests
  store/        Zustand, der nur auf dem Gerät lebt: welcher Vorname gewählt ist (Zustand + AsyncStorage)
```

Ordner in Klammern wie `(tabs)` gruppieren Screens, tauchen aber nicht in der URL auf: `src/app/(tabs)/history.tsx` ist die Route `/history`.

### So fließen die Daten

```
Screen (app/)  →  Hook (hooks/)  →  API-Funktion (lib/api/)  →  Supabase
  zeigt an        cacht, lädt neu     kennt Tabellen und Felder
```

Beispiel: `src/app/(tabs)/history.tsx` ruft `useMeals()` auf. Der Hook fragt über TanStack Query `getMeals()` aus `lib/api/meals.ts` ab. Den Cache teilen sich alle Screens: Nutzen zwei Screens `useMembers()`, wird trotzdem nur einmal geladen. Runterziehen lädt neu.

### Architekturregel

Screens, Komponenten und Hooks sprechen **nie direkt mit Supabase**, sondern nur über Funktionen aus `@/lib/api`. Wechseln wir später zu einem eigenen Backend, tauschen wir nur `src/lib/api/` aus. Die Datenformen in `lib/api/types.ts` bleiben dabei gleich.

`npm run lint` setzt die Regel durch: Ein Import von `@supabase/...` außerhalb von `src/lib/api/` ist ein Fehler.

### Anmeldung

Wie in der Web-App teilt sich die Gruppe ein Supabase-Konto. Der Gruppen-PIN ist sein Passwort. Die Sitzung bleibt auf dem Gerät gespeichert (AsyncStorage) und erneuert sich selbst. Wer man ist, wählt man danach nur lokal über den Vornamen (`store/current-member.ts`).

## Einen Screen umbauen

1. Fehlt eine Backend-Funktion, schreib sie in `src/lib/api/` und exportiere sie in `index.ts`.
2. Leg dazu einen Hook in `src/hooks/` an (`useQuery` zum Lesen, `useMutation` zum Ändern).
3. Ersetze im Screen `<Placeholder … />` durch echte Komponenten. Vorlage: `src/app/(tabs)/history.tsx`.

## Noch offen

- Alle Platzhalter-Screens (Fressung mit Rotation, Merkliste, Statistik, Karte, Fotos, Details, alle Dialoge)
- Neues Mitglied eintragen, Prüfung, ob das gemerkte Mitglied noch aktiv ist
- Push-Nachrichten (Expo Push statt Web-Push, braucht Änderungen am Backend)
- Schriften (Bricolage Grotesque, Inter, Fraunces), App-Icon und Splash im Connoisseure-Design
- Store-Builds mit EAS (Bundle-ID, Signierung)
