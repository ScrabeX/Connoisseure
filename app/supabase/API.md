# Das Backend für die App

Für alle, die die Screens in `mobile/` ans echte Backend anschließen. Wie es innen gebaut ist, steht in [README.md](README.md).
Jede Funktion hier gibt es, `tests/api_test.mjs` vergleicht die Liste mit dem Backend.

## Was die App mitnimmt

| Datei | Wofür |
| --- | --- |
| `types/database.ts` | `createClient<Database>()`: alle Tabellen und Funktionen mit Namen und Angaben |
| `types/answers.ts` | was die Bildschirm-Aufrufe liefern, wo `database.ts` nur `Json` sagt |
| `types/values.ts` | erlaubte Werte wie `phase`, `my_part` und `state` |
| `types/errors.ts` | alle Fehler mit ihrem deutschen Satz |
| `types/events.ts` | alle Mitteilungen mit Schalter, Emoji und dem Screen, der beim Antippen aufgeht |

```ts
const { data, error } = await supabase.rpc("group_home", { p_group: id })
const home = data as Answers["group_home"]
```

Adresse `https://mdkgrmtobdjxtvatuirw.supabase.co`, Schlüssel ist der öffentliche (`sb_publishable_…`, steht in `app-health.yml`). Der geheime
Schlüssel gehört nie in die App.

## Regeln, die überall gelten

- **Ein Bildschirm, ein Aufruf.** Danach nur noch neu laden, wenn ein Live-Signal kommt oder die App wieder nach vorn geholt wird.
- **Fehler:** `error.hint` ist der Schlüssel aus `errors.ts`, `error.message` der deutsche Satz, `error.details` die Werte für `{max}` und Co. als JSON-Text.
  Für Englisch übersetzt die App nach dem Schlüssel. Kommt kein bekannter Schlüssel, zeigt sie einen allgemeinen Satz.
- **Codes sind kein Fehler:** `preview_invite`, `join_group`, `add_friend_by_code` und `guest_meal` antworten mit `state` (`values.ts`).
- **Nochmal senden schadet nicht:** Bewertung, Foto und Sonderfestmahl nehmen eine Nummer (uuid), die sich die App ausdenkt, oder erkennen dieselbe Eingabe wieder.
- **Zeiten** kommen als Zeitpunkt. Gezeigt werden sie in der Zeitzone der Gruppe (`timezone`), Tage (`day`) sind schon umgerechnet.
- **Verdecktes fehlt einfach:** fremde Lose, und Noten vor der eigenen Bewertung. Die App muss nichts ausblenden.

## Start der App

1. `app_config()`, auch ohne Anmeldung. Ist die eigene Version kleiner als `min_version_ios` oder `min_version_android`, nur noch „Bitte aktualisieren“
   zeigen (Zahlen zwischen den Punkten vergleichen, nicht den Text). Steht etwas in `maintenance_de` und `maintenance_en`, nur das zeigen.
2. Anmelden über Supabase Auth: Mail-Code, Google, auf dem iPhone auch Apple. Dabei `locale` (`de` oder `en`) in den Angaben mitschicken.
3. `profile_private` lesen. Ist `setup_done_at` leer oder `terms_version` anders als in `app_config`: Name bestätigen, Bedingungen zeigen, `finish_setup`.
   Vorher sagen Gründen, Beitreten, Freunde und Sonderfestmahl `setup_missing`.
4. `my_groups()`. Leer: „Ohne Gruppe“. Sonst die zuletzt offene Gruppe mit `group_home`.
5. Hat die Person Push erlaubt: `register_push_device` bei jedem Start. Abmelden mit `signOut({ scope: "local" })`, vorher `unregister_push_device`.

`group_home.phase` sagt, wo die Gruppe steht, `my_part`, was die Person zu tun hat, `due_at`, bis wann. Alle Lagen stehen in `values.ts` unter `homePhase` und `myPart`.

## Live

```ts
await supabase.realtime.setAuth()
supabase.channel(`group:${id}`, { config: { private: true } })
  .on("broadcast", { event: "changed" }, reload)
  .on("broadcast", { event: "drawn" }, ({ payload }) => playDraw(payload.meal_id))
  .subscribe()
```

`group:<Gruppe>` für die offene Gruppe, `user:<eigene Nummer>` für Postfach, Freunde und die eigenen Gruppen. Im Signal steht nichts, die App lädt den offenen
Bildschirm neu. Bei `drawn` läuft die Auslosung auf allen Handys an, das Ergebnis steht in `group_home`.

## Bilder

- **Fotos** (Bucket `photos`, privat, JPEG oder WebP, höchstens 5 MB): uuid ausdenken, `meals/<Festmahl>/<uuid>.jpg` und die Vorschau `…/<uuid>_t.jpg` hochladen, dann
  `add_meal_photo`. Beim Sonderfestmahl `solo/<Bewertung>/…` und `add_solo_photo`. Anzeigen mit `createSignedUrls`. Löschen mit `delete_photo`.
- **Profil- und Gruppenbild** (Bucket `avatars`, öffentlich, höchstens 2 MB): nach `<eigene Nummer>/<uuid>.jpg` oder `groups/<Gruppe>/<uuid>.jpg` hochladen, jedes Mal mit neuer uuid, dann
  `avatar_path` in `profiles` oder `groups` eintragen. Das alte Bild räumt der Server weg.

## Welcher Screen ruft was auf

„Function“ heißt Edge Function: `supabase.functions.invoke(…)`, genau beschrieben in der README. Groß- und Kleinschreibung wie hier.

| Screens | Lesen | Schreiben |
| --- | --- | --- |
| B2.01–06d Willkommen, Anmelden, Code | `app_config` | Supabase Auth |
| B2.07–07c Profil anlegen | Function `places` (`city`) | `finish_setup`, Bild in `avatars` |
| B2.08, B3.09 Ohne Gruppe, Gruppenwechsel | `my_groups` | |
| B2.09–10f Einladung | `preview_invite` | `join_group` |
| B2.11–12b Gruppe gründen, Regeln | | `create_group`, danach Tabelle `groups` ändern, auch `timezone` |
| B2.13 Leute einladen | `current_invite` | Admins: `create_invite`, `update_invite` |
| B2.14–15b Profil | `my_stats`, Tabelle `profile_private` | Tabellen `profiles`, `profile_private` |
| B2.16–19 Einstellungen, Push, Sprache | Tabelle `notification_prefs` | `set_notification_pref`, `set_my_locale` |
| B2.20 Konto | Supabase Auth | Abmelden: `unregister_push_device` |
| B2.21, B2.23–24 Hilfe, Rechtliches | Webseite, Mail | |
| B2.22–22d Postfach | Tabelle `notifications` | `mark_notifications_read`, `answer_friend` |
| B2.25–27 Konto löschen | | Function `delete-account` |
| B3.01–08 Startseite in allen Lagen | `group_home` | `poke_missing`, `answer_meal_date`, `resume_rotation` |
| B3.11–12 Suchen, von Hand anlegen | Function `places` (`search`, `pick`, `locate`), Tabelle `saved_places` | `create_place` |
| B3.13–16c Plädoyer, Einwurf, Ändern, Ticket | `group_home` | `submit_entry` |
| B3.17–19 Frist, Pause, Neue Runde | `group_home` | `set_rotation_deadline`, `pause_rotation`, `resume_rotation`, `start_rotation` |
| B3.20–21 Termin | `group_home` | `set_meal_date`, `answer_meal_date` |
| B3.22 Live-Auslosung | `pot_status` | `draw_rotation` |
| B3.23–24b Ausgelost, Tisch | `group_home`, `place_page` | `confirm_meal` |
| B3.25–28c Ich kann nicht, Geht nicht, Ersatz | `group_home` | `skip_drawn`, `report_entry`, `vote_report`, `withdraw_report`, `replace_entry` |
| B4.01–04d Beginnen, Gäste, Abschließen | `group_home`, `meal_guests` | `start_meal`, `add_meal_guest`, `finish_meal`, Admins: `cancel_meal` |
| B4.05–06c Bewerten, Aufdecken | `meal_page`, `meal_raters` | `rate_meal`, `add_meal_photo` |
| B4.07–07f Teilen | `meal_page` | `share_rating`, `unshare_rating` |
| B4.08–09 Details, Foto | `meal_page` | `add_meal_photo`, `delete_photo` |
| B4.10–12c Gast, auf der Webseite | `guest_meal` | `submit_guest_rating` |
| B5.01–01g Runden, Karte, Fotos | `rounds`, `round_page`, `group_place_scores`, `group_photos` | |
| B5.02–02b Restaurant | `place_page` | Tabelle `saved_places` |
| B5.03–03b Statistik | `group_stats`, je Person `group_member_stats` | |
| B5.04–04e Merkliste | Tabelle `saved_places` | Tabelle `saved_places` |
| B5.05–07b Feed, Freunde | `feed`, `my_friends`, `friend_requests`, `friend_profile` | `add_friend_by_code`, `add_friend_from_group`, `answer_friend` |
| B5.08–10b Sonderfestmahl | `feed`, Tabelle `ratings` | `save_solo_rating`, `add_solo_photo`, `delete_solo_rating` |
| B6.01–03b Gruppe einrichten | Tabelle `groups` | Tabelle `groups`, Bild in `avatars` |
| B6.04–05c Einladungen | Tabelle `group_invites` | `create_invite`, `update_invite`, `revoke_invite` |
| B6.06–06k Mitglieder | Tabelle `group_members` | `set_member_role`, `remove_member` |
| B6.07–07d Regeln | Tabelle `groups` | Tabelle `groups` |
| B6.08–08d Runde verwalten | `pot_status` | `close_pot`, `remove_entry` |
| B6.09–09c Gruppe verlassen | | `leave_group` |

Ohne Screen: `set_my_group_name` (eigener Name in einer Gruppe). Nicht für die App: `health` (Überwachung), `place_request` und `delete_my_account` (rufen die
Functions `places` und `delete-account` auf).

## Reihenfolge beim Anschließen

Anmelden und Gruppe → Einwerfen und Auslosen → Festmahl und Bewerten → Postfach → Restaurants → Feed → Statistik → Rest. Je Screen einmal Laden, Leer,
Fehler und offline mit dem echten Backend ansehen. Fertig ist es, wenn `@/demo` in `mobile/src` nicht mehr vorkommt und zwei echte Handys eine ganze Runde spielen.

Für die Prüfer von Apple und Google gibt es zum Schluss ein Konto mit Passwort in einer gefüllten Gruppe. Das Passwortfeld zeigt die App nur bei dieser Adresse,
denn einen Mail-Code können Prüfer nicht abholen.

## Das macht die App allein

Das Kartenbild (auf Android braucht Google Karten einen Schlüssel), Kalender-Eintrag, Anrufen, Route, Karte teilen als Bild, Entwürfe und die angefangene Bewertung bei
schlechtem Netz, Countdown, Zahlen- und Datumsformat, der QR-Code, „Rückgängig“ nach dem Löschen (erst abschicken, wenn der Hinweis weg ist), die Liste „Empfohlenes
Regelwerk“ und der Hinweis „Ohne Vorschlag mitessen“.
