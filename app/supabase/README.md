# Backend der nativen App

Eigenes Supabase-Projekt **Connoisseure-app** (`mdkgrmtobdjxtvatuirw`, eu-west-1). Völlig getrennt vom Backend der Web-App (`lgqglihtxpexuhndeimo`), das unverändert bleibt.

- **Für die App:** [API.md](API.md) sagt, welcher Screen was aufruft.
- Datenmodell und Plan: Leinwand „Datenmodell native App (ER-Diagramm)“ mit den Tafeln ER-Diagramm, Funktionen und Backend-Plan.
- Jede Änderung ist eine Migration in `migrations/`. Sie wird erst lokal getestet und dann auf das Projekt angewendet.
- Im Projekt sind automatische Rechte aus: Jede Tabelle braucht eigene `grant`s und RLS-Regeln in ihrer Migration.

## Stand

| Migration | Inhalt | Live |
| --- | --- | --- |
| `20261215150000_core_groups` | profiles (automatisch beim ersten Login), groups mit Regeln, group_members, group_invites, places, saved_places, RLS | ja, 15.12.2026 |
| `20261215150100_group_functions` | create_group, create_invite, preview_invite, join_group, revoke_invite, set_member_role, set_my_group_name, upsert_place | ja, 15.12.2026 |
| `20261215170000_ritual` | rotations, rotation_entries, draws, ticket_uses, entry_reports(+votes), meals, meal_participants, ratings, RLS (fremde Vorschläge beim Sammeln und fremde Bewertungen vor der eigenen verdeckt) | ja, 15.12.2026 |
| `20261215170100_ritual_functions` | start_rotation, submit_entry, set_entry_away (seit 23.12. weg), draw_rotation, confirm_meal, start_meal, rate_meal, finish_meal, report_entry, vote_report, replace_entry, leave_group, remove_member, delete_my_account | ja, 15.12.2026 |
| `20261215180000_photos` | Bucket rating-photos (privat), rating_photos mit Gang, add/delete_rating_photo; 3 Fotos (seit design_sync 6), mit Gruppen-Premium 10 | ja, 15.12.2026 |
| `20261215180100_guests` | guest_links, add_meal_guest, guest_meal + submit_guest_rating (ohne Anmeldung, für die Gast-Webseite); Fressung fertig, wenn alle inkl. Gäste bewertet haben | ja, 15.12.2026 |
| `20261215180200_friends_solo` | profiles.friend_code, friendships, Freunde per Code oder aus der Gruppe, Sonderfressung (save/delete_solo_rating) im Freunde-Feed | ja, 15.12.2026 |
| `20261215190000_admin_draws` | Nur Admins ziehen und starten Rotationen, Vertretung (set_deputy), can_draw entfernt | ja, 15.12.2026 |
| `20261215200000_meal_dates` | groups.scheduling (planned = Termin mit Zu-/Absage, spontaneous = einfach ziehen), meal_dates, meal_date_answers, set_meal_date, answer_meal_date, skip_drawn | ja, 15.12.2026 |
| `20261215210000_push` | push_devices, notification_prefs (global/pro Gruppe, 'all' = stumm), notifications (Postausgang + Mitteilungsliste), Trigger für alle Ritual-Ereignisse, private.tick (Auto-Start nach Frist, Erinnerungen, Tag der Fressung), claim_notifications | ja, 15.12.2026 |
| `20261215210100_push_schedule` | pg_cron + pg_net, Vault-Geheimnis push_cron_secret, Cron-Job `ritual-tick` jede Minute ruft die Edge Function `push` | ja, 15.12.2026 |
| `20261215220000_v1_gaps` | Lücken zu Version 1: set_rotation_paused, set_rotation_deadline, remove_entry, cancel_meal, withdraw_report, set_member_paused, rotation_submitters, pokes + poke_member, Bewertungs-Erinnerung im tick, Bucket avatars, set_place_contact, group_place_scores | ja, 15.12.2026 |
| `20261215230000_locale` | profiles.locale (de/en, Standard de), set_my_locale. Texte selbst bleiben Deutsch, bis die Übersetzung kommt | ja, 15.12.2026 |
| `20261215231000_health` | public.health() ohne Anmeldung, für die Überwachung | ja, 15.12.2026 |
| `20261218100000_review_fixes` | Korrekturen aus Toms Review (Kontaktdaten nur ergänzen, Avatar ersetzen, Kein Tisch setzt aus, kein Restaurant doppelt im Topf, Mitglieder ohne Konto blockieren nichts, Sonderfressungen beim Konto löschen weg, nur Aktive werden gezogen, places.created_by leer) | ja, 18.12.2026 |
| `20261220100000_design_sync` | Abgleich mit dem Design: keine Vertretung mehr, nachrückender Admin bekommt Bescheid, letzte Person geht = Gruppe weg; Topf schließt zur Frist oder per Admin (close_pot); Meldung der/des Ausgelosten gilt sofort; „länger weg bis“ (away_until, seit 23.12. weg) und „setzt aus“ auch durch Admins; Gast-Link bis nächsten Tag 12 Uhr; Gruppenbewertung im Freunde-Feed teilen (set_rating_shared); Solo mit Datum; Einladungsvorschau mit Gruppenbild; Statistik (group_member_stats, my_stats); 6 Fotos; Plädoyer max. 280 Zeichen | ja, 20.12.2026 |
| `20261222100000_review_fixes_2` | Korrekturen aus Toms zweitem Review: Push sagt „fällt aus“ statt „Stimm ab“, Termin bleibt nach Meldung offen, Runde hängt nicht, wenn der letzte Vorschlag beim Gehen rausfliegt, aktive vor pausierten Nachfolger:innen, Profil-Ø nur aus sichtbaren Besuchen, Ja der/des Ausgelosten reicht, Solo-Datum nach deutscher Zeit, Nachricht `role` abschaltbar | ja, 22.12.2026 |
| `20261223100000_decisions_2312` | Entscheidungen vom 23.12.: „länger weg“ gestrichen (away/away_until, set_entry_away weg); „Kein Tisch“/„Gibt es nicht mehr“ meldet nur die/der Ausgeloste (gilt sofort), andere nur Veto; Veto läuft höchstens 24 Std. (Cron `report-expiry`); Einladungsvorschau mit `invited_by`; Regeländerung gilt sofort, alle bekommen Bescheid (Nachricht `rules`) | ja, 23.12.2026 |
| `20261223110000_no_member_pause` | Entscheidung 23.12.: „Mitglied pausieren“ (set_member_paused, Status paused) und „setzt aus“ für andere (set_entry_sits_out) entfernt, wie im Design | ja, 23.12.2026 |
| `20261225100000_housekeeping` | Schritt 14, Sicherheitsnetz: 29 fehlende Indizes auf Fremdschlüsseln, nächtliches Aufräumen (daily_cleanup, Cron `daily-cleanup`: Zeitplaner-Protokolle nach 7, Mitteilungen nach 90 Tagen), Projektadresse aus dem Vault (function_url), rls_auto_enable nicht mehr offen, is_real_admin weg | ja, 25.12.2026 |
| `20261225110000_i18n_time` | Schritt 15, Sprache und Zeit: Fehler mit Schlüssel (`private.fail`), Texte für Push und Postfach je Sprache in `private.texts`, Zeitzone je Gruppe (`groups.timezone`), Ereignisse mit ihren endgültigen Namen, neue Wörter (Runde, Festmahl, ausgelost, Los) in allen Funktionen | ja, 25.12.2026 |
| `20261225120000_privacy` | Schritt 16, Rechte: Lose sind zu, bis sie ausgelost sind, auch für Admins; Stadt, Freundescode und Sprache in `profile_private`; Restaurants sieht nur, wer damit zu tun hat, die Tabelle liegt in `private`, `public.places` ist eine sortierte Sicht; Gast-Link nur für die Person, die einlädt; Codes aus sicherem Zufall, Bremse gegen Durchprobieren (`too_many`), keine Probeläufe; preview_invite, join_group und add_friend_by_code antworten mit einem Zustand; wer entfernt wird, kommt mit keinem alten Code zurück; ein altes Veto gilt nicht mehr; Systemspalten sind nicht lesbar (`let_app_read`) | ja, 25.12.2026 |
| `20261225130000_never_stuck` | Schritt 17, keine Runde bleibt hängen: leerer Topf pausiert die Runde (`paused_at`, `paused_until`, `pause_reason`), pause_rotation und resume_rotation statt set_rotation_paused, die Frist rückt um die Pause nach hinten; herausgenommenes Los darf neu rein; wer ausgelost ist und geht, macht den Weg für die nächste Auslosung frei; Absagen haben Grund, Person und Zeitpunkt (`cancel_drawn` ist der einzige Weg); Admins können starten; ohne Bewertung kein Abschluss; Leute ohne Konto zählen beim Veto nicht; neue Regeln gelten für die laufende Frist; Hinweise zu verstrichenem Termin und offenem Festmahl; zuerst die Runde sperren (`lock_meal`, `lock_report`), die Uhr wartet auf niemanden | ja, 25.12.2026 |
| `20261225140000_date_draw_table` | Schritt 18, Termin, Auslosung, Tisch: Antwortfrist `answer_by` (Vortag 20 Uhr), nur rechtzeitige Zusagen werden ausgelost, Zu- und Absagen gehen bis zum Start; nach Veto oder „gibt es nicht mehr“ bleiben Festmahl, Termin und ausgeloste Person, nur das Restaurant wechselt; pot_status statt rotation_submitters; confirm_meal behält den Termin, ändert die Uhrzeit und legt spontan den Termin an; Festmahle haben eine Nummer; Ergebnis jeder Abstimmung als Mitteilung | ja, 25.12.2026 |
| `20261225150000_meal_rating` | Schritt 19, Festmahl und Bewertung: eine Bewertung ist endgültig (dieselbe nochmal senden geht); jedes fertige Festmahl behält seine Gewichte (`meals.weights`), Noten rechnet nur noch `private.score`, je Festmahl in der Sicht `meal_scores`; meal_raters sagt der ganzen Gruppe, wer schon bewertet hat; start_meal nimmt Gäste gleich mit und nennt ihre Codes; `photos` statt rating_photos: am Festmahl, auch vor der Bewertung und nach dem Abschluss, oder am Sonderfestmahl, Bucket `photos`; Grenzwerte aus dem Design | ja, 25.12.2026 |
| `20261225160000_guest_code` | Schritt 20, Gast-Code: acht Zeichen statt langem Token, einmal nutzbar; guest_meal und submit_guest_rating antworten mit einem Zustand (`ok`, `used`, `closed`, `expired`, `unknown`), dieselbe Bewertung nochmal senden geht; meal_guests zeigt der Gruppe die Gäste, den Code nur ausgeloster Person, Admins und wer eingeladen hat; ein abgelaufener Gast bekommt beim erneuten Hinzufügen einen neuen Code; `guest_links` liegt in `private` | ja, 25.12.2026 |
| `20261225170000_inbox_push` | Schritt 21, Postfach und Push: Alles landet im Postfach, die 13 Schalter (`set_notification_pref`) gelten nur für den Push; `private.events` kennt zu jedem Ereignis Schalter, Symbol und Ziel in der App; `private.push_queue` hält, was noch raus muss, `private.push_receipts` die Quittungen; Push sofort über `private.push_now`, Wiederholung nach 1, 5 und 30 Minuten; Einträge mit einem Namen verschwinden mit dessen Konto; `poke_missing` stupst alle ohne Los an und ersetzt `poke_member` | ja, 25.12.2026 |
| `20261225180000_invites_members` | Schritt 22, Einladungen und Mitglieder: höchstens 50 Mitglieder je Gruppe (ohne Gäste) und 20 Gruppen je Konto (`group_full`, `too_many_groups`); die Vorschau zeigt Namen und Bilder der Mitglieder; `current_invite` gibt allen Mitgliedern den Code zum Teilen, `update_invite` ändert Dauer und Grenze einer gültigen Einladung; wer einen Platz übernimmt, heißt wie im eigenen Profil; eine neue Rolle erfährt die ganze Gruppe | ja, 25.12.2026 |
| `20261225190000_friends_feed` | Schritt 23, Freunde und Feed: Geteilt wird eine Karte (`posts`: Inhalt, Look, Foto) mit `share_rating` und `unshare_rating`, ein Sonderfestmahl legt sie gleich mit an; `feed`, `friend_profile`, `my_friends`, `friend_requests`; Freunde lesen keine Bewertungen mehr, sondern nur die Karte und genau das Foto darauf; Bescheid `friend_post`, der Push wartet eine Minute; `ratings.visibility` und `set_rating_shared` sind weg | ja, 25.12.2026 |
| `20261225200000_places` | Schritt 24, Restaurants: Stadtteil und Land; Orte von der Karte schreibt nur der Server (`save_map_place`), Orte von Hand legt `create_place` an, `upsert_place` und `set_place_contact` sind weg; `place_request` ist die Bremse der Suche (60 je Minute) und findet eigene Orte; `place_page` liefert die Seite eines Restaurants, `group_place_scores` auch Stadtteil, Stadt und Punkt; Punkt der Heimatstadt in `profile_private` | ja, 25.12.2026 |
| `20261225210000_screens` | Schritt 25, ein Aufruf pro Bildschirm: `my_groups`, `group_home` (mit `phase` und `my_part`), `rounds`, `round_page` mit Auszeichnungen, `meal_page`, `group_stats`, `group_photos`; `my_stats` behält die Besuche in Gruppen, die man verlassen hat | ja, 25.12.2026 |
| `20261225220000_live` | Schritt 26, Live-Signale: private Kanäle `group:<id>` und `user:<id>` über Realtime Broadcast, Signal ohne Inhalt (`changed`, bei einer Auslosung `drawn` mit `meal_id`), höchstens eins je Kanal und Transaktion; hören darf nur, wer dazugehört, senden niemand | ja, 25.12.2026 |
| `20261225230000_accounts` | Schritt 27, Konto: Name auch aus Google (`full_name`), Sprache aus der Anmeldung; `finish_setup` mit Zustimmung zu den Bedingungen, vorher kein Gründen, Beitreten, Befreunden und kein Sonderfestmahl (`setup_missing`); Dateien, die niemand mehr braucht, kommen in `private.file_trash`, Cron `file-cleanup` weckt alle 5 Minuten die Edge Function `cleanup`; `deleted_at` ist weg | ja, 25.12.2026 |
| `20261226100000_texts_en` | Schritt 29, Englisch: alle 53 Texte für Push und Postfach auch auf Englisch | ja, 25.12.2026 |
| `20261226110000_legacy_saved` | Schritt 30, Umzug der alten Historie: Merklisten warten in `private.legacy_saved` auf ihre Person; wer seinen Platz einlöst, bekommt auch Bewertungen, Fotos und Merkliste; längere alte Kommentare (bis 1.000 Zeichen) und Notizen (bis 280) bleiben ganz | ja, 25.12.2026 |
| `20261226120000_operations` | Schritt 31, Betrieb: `app_config` (Mindestversion, Wartungshinweis, Fassung der Bedingungen), liest die App vor der Anmeldung; `health` sagt, was klemmt (Uhr, Runde, Push, Dateien, Durchprobieren von Codes); `private.kpi_week` mit Kennzahlen je Woche ohne Namen; `private.export_user` für eine Auskunft; die alten Codes der Testgruppe gelten nicht mehr | ja, 25.12.2026 |

Die Schritte 17 bis 31 sind live in vier Teilen eingespielt, in der Liste der Migrationen im Projekt heißen sie `never_stuck`, `steps_18_to_20`,
`steps_21_to_24` und `steps_25_to_31`. Inhalt und Reihenfolge sind die der Dateien hier.

Entscheidungen (15.12.): nur die 4 festen Kategorien; wer geht oder sein Konto löscht, bleibt in Bewertungen als "Gelöschter User"; Zieh-Raum kommt später.

## Fehler, Texte und Zeit

- **Fehler** gehen nur über `private.fail`, nie über `raise exception`:

  ```sql
  perform private.fail('too_many_photos', 'Mehr als {max} Fotos gehen nicht.', jsonb_build_object('max', v_limit));
  ```

  Ein Schlüssel steht für eine Ursache und hat überall denselben Satz. In der App kommt der Schlüssel als `error.hint` an,
  der deutsche Satz als `error.message`, die Werte als JSON-Text in `error.details`. Die Liste aller Schlüssel ist
  `types/errors.ts`, und jeder muss in einem Test vorkommen, sonst wird `run.sh` rot. Eigene Regeln der Tabellen
  (`check`, Rechte) melden sich ohne Schlüssel: Die App prüft Längen und Bereiche deshalb selbst und zeigt sonst einen
  allgemeinen Satz.
- **Mitteilungen** gehen nur über `private.notify` (Gruppe) oder `private.notify_user` (eine Person). Der Text steht in
  `private.texts`, eine Zeile je Sprache (Deutsch und Englisch, mit denselben Platzhaltern, sonst wird `run.sh` rot). Der Schlüssel heißt wie das Ereignis, eigene Fassungen heißen
  `<ereignis>_<fassung>` und kommen als `p_text`. In Gruppen kommt `{group}` von allein dazu, `{time}` wird passend zu
  Sprache und Zeitzone geschrieben. Fehlt eine Sprache, gilt Deutsch.
- **Zeit**: „Heute“ ist `private.local_day(gruppe)`, „20 Uhr dort“ ist `private.local_time(gruppe, tag, '20:00')`. Nie
  Berlin fest hinschreiben. Neue Gruppen beginnen damit; die App trägt gleich nach `create_group` die Zeitzone des
  Handys ein (`update groups set timezone`). Ein Sonderfestmahl hat keine Gruppe: Da schickt die App den Tag des Handys.
- **Die Uhr** (`private.tick`, jede Minute) nimmt jede Gruppe für sich. Geht bei einer etwas schief, steht der Grund als
  Warnung im Protokoll der Datenbank, und alle anderen bekommen trotzdem, was fällig ist.
- **Zwei zugleich**: Alles, was eine Runde, ihre Lose oder ihr Festmahl ändert, sperrt zuerst die Runde (`refresh_rotation`,
  `lock_meal`, `lock_report`, bei Mitgliedern und Rollen `lock_group`) und liest erst dann. So blockieren sich zwei Leute nie
  gegenseitig. `never_stuck_test.sql` ruft jede dieser Funktionen auf, während eine andere Verbindung die Runde festhält: Neue
  gehören dort in die Liste. Die Uhr wartet nicht, sie überspringt (`skip locked`) und ist eine Minute später dran.
- **Ein ausgelostes Festmahl** löst nur `private.cancel_drawn` auf: Es kümmert sich um Los, Termin, Abstimmung und Bescheid.
  Wann gegessen wird, steht in `meals.reserved_for`; `meal_dates` ist die Abstimmung dazu.

## Wer sieht was

`tests/privacy_test.sql` spielt sieben Personen (fremd, angefragt, befreundet, gegangen, Mitglied, ausgelost, Admin) und sagt
für jede Tabelle und jede Lese-Funktion, was sie sehen. Neue Tabellen und Lese-Funktionen brauchen dort eine Zeile, sonst ist
der Test rot. Die Grundsätze:

- **Lose** sind zu, bis sie ausgelost sind, auch für Admins. Wer schon eingeworfen hat, sagt `pot_status`, mit
  `entry_id`: So nimmt ein Admin ein Los heraus, ohne es zu sehen. „Hat schon jemand vorgeschlagen“ erfährt nur, wer selbst
  einwerfen darf, und erst beim Speichern. Wer daneben rät, hat sein Los also geändert: höchstens 20 Mal in
  24 Stunden, und ist der Topf zu, nur mit einem Goldenen Ticket.
- **Restaurants** sieht nur, wer damit zu tun hat (`private.my_places`). Wer etwas wann angelegt hat, steht nirgends und zeigt
  sich auch nicht an der Reihenfolge, das würde Lose verraten, die noch zu sind. Deshalb liegt die Tabelle in `private`, und die
  App liest die Sicht `public.places`, sortiert nach `id`. Funktionen nehmen `private.places`. Vorschlagen, merken und bewerten
  geht mit allem, was man sieht, und mit Orten aus OSM (`private.can_use_place`).
- **Spalten** gibt eine Migration mit `select private.let_app_read('public.tabelle')` frei, nie mit `grant select on tabelle`:
  Sonst sind auch die Systemspalten lesbar, und an `xmax` einer Zeile sieht man, dass gerade etwas Neues auf sie zeigt. Nach
  jeder neuen Spalte nochmal aufrufen.
- **Antworten** kann der Absender zur Bedingung machen: Eine Anfrage darf nach dem Aufruf noch scheitern (Filter oder Umwandlung
  auf dem Ergebnis), dann ist alles zurückgerollt. Deshalb kommt `place_taken` erst beim Speichern (`deferrable`), und die
  Auslosung antwortet nur mit einer Nummer, nie mit einem Namen.
- **Stadt, Freundescode und Sprache** stehen in `profile_private`, denn `profiles` liest die ganze Gruppe.
- **Codes** kommen aus `private.random_code`. Geht einer nicht, ist das kein Fehler, sondern eine Antwort mit `state`, denn ein
  Fehler würde auch den gezählten Versuch zurückrollen. Nach 20 falschen in einer Stunde kommt `slow_down`
  (`private.too_many`). Probeläufe (`Prefer: tx=rollback`) sind aus demselben Grund aus. Wer entfernt wurde, kommt mit keinem
  Code zurück, den die Person kannte: Der Link der Gruppe gilt dann nicht mehr, und die persönlichen enden, sobald jemand die
  Admin-Rolle verliert.

## Noten und Fotos

- **Eine Note** rechnet nur `private.score`. Läuft das Festmahl, zählen die heutigen Gewichte der Gruppe, danach die, die beim
  Abschluss galten. `meal_scores` gibt je Festmahl `score` (mit Gästen, das ist die Gruppennote) und `member_score` (ohne, so
  rechnen alle Statistiken über Personen). Wer die Bewertungen noch nicht sehen darf, bekommt keine Zeile.
- **Ein Foto hochladen:** Die App denkt sich eine uuid aus, lädt Bild und Vorschau in den Bucket `photos` nach
  `meals/<Festmahl>/<uuid>.jpg` und `…/<uuid>_t.jpg` (oder `solo/<Sonderfestmahl>/…`, auch `.webp`) und ruft dann
  `add_meal_photo` oder `add_solo_photo` auf. Kam die Antwort nicht an, einfach nochmal aufrufen. Antwort
  `photo_missing`: Die Dateien fehlen (nach 24 Stunden ohne Eintrag räumt der Server sie weg), neu hochladen. Löschen: `delete_photo`,
  die Dateien räumt der Server weg.

## Bildschirme

- **Lage der Gruppe:** `private.group_state` rechnet einmal für Startseite und Gruppenliste aus, wo die Gruppe steht (`phase`), bis
  wann (`due_at`) und was die Person zu tun hat (`my_part`). Alle Werte stehen in `types/values.ts`. Ein ausgelostes Festmahl geht vor,
  auch in einer Pause. `date_needed` heißt: kein Termin, oder niemand mit Los kann an dem Tag (dann ist `date` gefüllt).
- **`group_home` und `meal_page`** laufen mit den Rechten der Person. Fremde Lose und Noten vor der eigenen Bewertung fehlen dort von
  selbst. Alles über viele Festmahle prüft einmal die Mitgliedschaft und nimmt nur fertige Festmahle (`private.done_meals`).
- **`score` und `member_score`:** Gäste zählen in der Note eines Festmahls mit, in Ranglisten und Auszeichnungen nicht. Sortiert wird nach `member_score`.
- **Auszeichnungen** gehen bei Gleichstand an alle. Ein Schlusslicht gibt es nur, wenn ein anderes Festmahl besser war.

## Live

- Die App hört auf `group:<id>` der offenen Gruppe und auf `user:<eigene id>` (beide mit `private: true`). Bei jedem Signal lädt sie den
  Bildschirm neu, der gerade offen ist. `drawn` startet die Auslosung auf allen Handys, das Ergebnis steht in `group_home`.
- **Im Signal steht nichts,** nur bei `drawn` die Nummer des Festmahls. Wer sein Los tauscht, löst keins aus.
- Neue Tabellen, deren Änderung man live sehen soll, bekommen den Trigger `live`. Seine Angaben sind Spalten, die niemand sieht.
- Steht im Protokoll `WarnSendingBroadcastMessage: no partition of relation "messages"`, hört gerade niemand zu: Die Ablage für den Tag legt
  Supabase erst an, wenn sich eine App verbindet. Verloren geht nichts, die Aktion selbst läuft durch.

## Feed

- **Wer welchen Beitrag sieht,** steht nur an einer Stelle, in `private.seen_posts`: man selbst und bestätigte Freunde, aus einem
  Festmahl erst nach dem Abschluss. Feed, Freundesprofil, Restaurants, Fotos und der Bescheid fragen alle dort.
- **Auf der Karte** steht nur, was geteilt ist: `rating` = Note und Kommentar, `detail` = Note und Einzelnoten, `plea` = nur das
  eigene Plädoyer (ohne Note, und nur bei der ausgelosten Person). Der Look `photo` braucht ein Foto, ohne wird daraus `green`.
  Beim Ändern gibt man das Foto immer mit an, sonst ist es weg.
- **Weiterblättern:** `feed` mit `shared_at` und `post_id` des letzten Beitrags aufrufen, bis nichts mehr kommt.
- **Zurücknehmen** löscht auch den Bescheid bei den Freunden, das Ende einer Freundschaft ebenso. Ändern zieht den Text nach. Der Push dazu wartet eine Minute (`private.events.push_delay`).

## Testen

Die Tests brauchen nur ein normales Postgres 17 und kein Supabase:

```sh
tests/run.sh               # alle
tests/run.sh push groups   # nur diese
```

`run.sh` spielt `tests/stub_supabase.sql` (Attrappen für Supabase) und alle Migrationen in eine leere Datenbank und gibt
jeder Testdatei eine eigene Kopie davon. GitHub macht dasselbe bei jedem Pull Request, der hier etwas ändert
(`.github/workflows/backend-tests.yml`).

Neue Tests heißen `tests/<name>_test.sql`, beginnen mit `\ir helpers.sql` (Personen U1 bis U6, `as_user`, `expect_error`) und
hören mit `\echo 'ALLE TESTS OK'` auf. Fehlt die Zeile, gilt der Test als kaputt.

`tests/restore_test.sh` übt den Ernstfall: große Testgruppe sichern, in eine leere Datenbank zurückspielen, jede Tabelle vergleichen.

`node tests/api_test.mjs` ruft jede Funktion der App einmal über die echte Schnittstelle auf (PostgREST 14.5 wie live, Pfad in
`POSTGREST`) und prüft, dass `API.md` vollständig ist. `seed/last.sql` legt dafür eine Gruppe mit 500 Festmahlen an, damit misst `screens_test.sql` auch das Tempo.

`permissions_test.sql` prüft Grundregeln für alles, was es gibt und noch dazukommt: RLS auf jeder Tabelle, keine lesbaren
Systemspalten, fester `search_path` in jeder Funktion, ohne Anmeldung nur `app_config`, `guest_meal`, `submit_guest_rating` und `health`,
kein Fremdschlüssel ohne Index, Fehler nur mit Schlüssel, keine alten Wörter, keine feste Zeitzone, keine Codes aus
`random()` und keine Probeläufe.

`errors_test.sql` geht einmal von der Gründung bis zum Ende einer Runde und versucht überall, was dort gerade nicht geht:
Jeder Fehler muss den wahren Grund nennen.

`groups_test.sql` prüft unter anderem, dass Gruppe A nichts von Gruppe B sieht, dass nur Admins einladen und Rollen vergeben, dass die Merkliste privat ist und dass ein importiertes Mitglied per persönlicher Einladung übernommen werden kann.

## Edge Function `push`

Quelle: `functions/push/` (`index.ts` nimmt den Aufruf an, `send.ts` verschickt). Live mit Verify JWT aus; schützt sich selbst
über den Header `x-push-secret` (Abgleich mit dem Vault per `check_push_secret`). Nur `SUPABASE_URL` und `SUPABASE_SECRET_KEYS`
sind nötig, die setzt Supabase selbst. `EXPO_ACCESS_TOKEN` kommt als Secret dazu, sobald im Expo-Projekt „Enhanced Security“ an ist.

So läuft ein Push: `private.notify` schreibt ins Postfach und, wenn der Schalter an ist und es ein Gerät gibt, in
`private.push_queue`. `private.push_now` ruft gleich danach die Function, höchstens einmal je Transaktion; `ritual-tick` schaut jede
Minute nach, ob etwas liegen geblieben ist. Was älter als eine Stunde, abgelaufen oder schon gelesen ist, geht nicht mehr raus.
Alle 15 Minuten fragt `push-receipts` die Quittungen ab und löscht Geräte, auf denen die App nicht mehr ist.
Tests gegen nachgebaute Server: `npx deno@2 test --allow-net=127.0.0.1 app/supabase/functions`.

Ein neues Ereignis braucht eine Zeile in `private.events`, einen deutschen und einen englischen Text in `private.texts` und danach
neue Typen.
Steht darin `{name}`, sagt `p_actor`, wessen Name das ist.

Die Datenbank ruft sie unter der Adresse auf, die im Vault als `project_url` liegt. Die trägt man je Projekt einmal ein.
Fehlt sie, gehen keine Push raus, alles andere läuft:

```sql
select vault.create_secret('https://<projekt>.supabase.co', 'project_url');
```

## Edge Function `places`

Quelle: `functions/places/` (`index.ts` nimmt den Aufruf an, `places.ts` antwortet, `geoapify.ts` ist der Kartendienst). Verify JWT ist
aus: Die Anmeldung prüft die Datenbank beim ersten Aufruf (`place_request`), dort sitzt auch die Bremse. Das Secret `GEOAPIFY_KEY`
gehört in die Function, nie in die App. Solange es fehlt oder der Dienst nicht antwortet, sucht die Function nur in den eigenen
Restaurants und sagt `source: 'own'` dazu. Aufruf: `supabase.functions.invoke('places', { body })`.

| `body` | Antwort |
| --- | --- |
| `{ action: 'search', q, lat?, lng?, lang }` ab 3 Zeichen | `{ source: 'map' \| 'own', places }`, nach Entfernung zum Standort oder zur Heimatstadt. Ein Ort hat `ref` (von der Karte) oder `place_id` (schon bekannt). |
| `{ action: 'pick', ref, lang }` | `{ place }` mit `id`, Telefon, Webseite und Öffnungszeiten (OSM-Format). Erst mit der `id` kann man vorschlagen, merken, bewerten. |
| `{ action: 'locate', address, city }` | `{ point }` mit Stadtteil und Koordinaten für `create_place`, oder `null` |
| `{ action: 'city', q }` ab 2 Zeichen | `{ cities }` für `home_city`, `home_lat`, `home_lng` |

Fehler: 400 `invalid_value`, 401 `not_signed_in`, 404 `place_not_found`, 429 `slow_down`, 502 `map_unavailable`. Die App sucht erst
300 Millisekunden nach dem letzten Tippen, denn kostenlos sind 3.000 Anfragen am Tag. Ein Zwischenspeicher fehlt mit Absicht: Wie
schnell eine Antwort kommt, würde verraten, dass jemand das Restaurant gerade gesucht hat. Wo Ergebnisse stehen, gehört
„Powered by Geoapify“ und „© OpenStreetMap“ dazu.

## Konto

Neue Konten bekommen ihren Namen aus `display_name`, `full_name` oder `name` der Anmeldung, die Sprache aus `locale`. Danach zeigt die
App den Namen zum Bestätigen und die Bedingungen und ruft `finish_setup(p_name, p_terms_version)` auf.

- Edge Function `delete-account` (`functions/delete-account/`, Verify JWT aus, die Anmeldung prüft Supabase Auth):
  `supabase.functions.invoke('delete-account', { body: { apple_code } })`. `apple_code` gibt es nur bei Apple-Konten, die App holt ihn
  direkt vorher frisch. Antwort `{ state: 'deleted', apple }`: `none` (kein Apple-Konto), `revoked` (Verbindung gelöst) oder `manual`
  (hat nicht geklappt, das Konto ist trotzdem weg: Die App zeigt, wie man die Verbindung in den iPhone-Einstellungen löst). Secrets:
  `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (Inhalt der .p8-Datei), `APPLE_CLIENT_ID`.
- Edge Function `cleanup` (`functions/cleanup/`, Verify JWT aus, Header `x-push-secret` wie `push`, keine eigenen Secrets) löscht, was
  in `private.file_trash` liegt. Hinein kommen gelöschte Fotos, ersetzte Bilder, die Bilder gelöschter Konten und Gruppen und nachts
  alles, was seit 24 Stunden ohne Eintrag herumliegt. Was nicht klappt, kommt später wieder dran.
- `templates/code.html` ist die Mail mit dem Code, in beiden Sprachen. Sie braucht einen eigenen Mail-Dienst. Im Dashboard: 6 Ziffern,
  600 Sekunden gültig, 30 Sekunden Abstand.

## Umzug der alten Historie

Einmal von Hand, am Stichtag, mit Zugriff auf beide Datenbanken. Kein Festmahl darf offen sein.

1. Im alten Projekt `import/export.sql` ausführen, das Ergebnis ist ein JSON. Fehlt einem Restaurant die OpenStreetMap-Nummer, kann man sie
   unter `restaurant_contacts` dazuschreiben (`place_key`, `osm_ref`), dann findet die Suche später denselben Ort.
2. Im neuen Projekt `import/import.sql` und danach `select pg_temp.import_legacy($json$…$json$, '<Name der Gruppe>');`, beides in einem Aufruf.
   Erst zur Probe mit `begin; … rollback;`. Das Skript zählt am Ende nach und vergleicht jede Bewertung. Stimmt etwas nicht, bleibt alles,
   wie es war. Auch zu lange alte Texte melden sich so. Antwort: `codes` (je Person ein Code für ihren Platz, 90 Tage), `scores` (alte und neue Note), `photos`.
3. Fotos innerhalb eines Tages: `import/sign-photos` im alten und `import/copy-photos` im neuen Projekt als Edge Function anlegen
   (Verify JWT aus), `photos` an die erste, deren Antwort an die zweite schicken, beide danach löschen.
4. Jede Person löst ihren Code ein, bevor sie über einen normalen Link beitritt. Dann gehören ihr die alten Bewertungen, Fotos und Merkliste.
   Die Vorschau zeigt den Namen des Platzes: Wer den falschen einlöst, bekommt alles von jemand anderem, das lässt sich nur von Hand trennen.

Früher zählte die Note der Person nicht mit, die das Restaurant vorgeschlagen hatte. Jetzt zählen alle, dadurch ändern sich alte Noten
um höchstens ein Zehntel. Die Gruppe beginnt mit „erst ein Termin, dann auslosen“, Admins können das in den Regeln ändern.

## Typen und Testdaten

- `types/database.ts`: erzeugte TypeScript-Typen (Tabellen, Funktionen) für `createClient<Database>()` in der Expo-App.
  Nach jeder Migration alles Erzeugte neu schreiben, das geht lokal und bevor sie live ist:
  `npm ci --prefix types && node types/generate.mjs`. Vergisst man es, wird der Pull Request rot.
- `types/answers.ts`: was die Bildschirm-Aufrufe liefern, von Hand gepflegt. Der Test der Schnittstelle vergleicht echte Antworten damit.
- `types/errors.ts`: alle Schlüssel für Fehler mit ihrem deutschen Satz, erzeugt.
- `types/functions.sql`: Quelltext aller Funktionen, wie er heute ist, erzeugt. Zum Nachlesen und damit ein Pull Request
  zeigt, was sich an einer Funktion wirklich ändert.
- `types/events.ts`: alle Ereignisse im Postfach mit Schalter, Symbol und Ziel, erzeugt aus `private.events`.
- `types/values.ts`: erlaubte Werte der Textspalten (status, role, ...) und der Antworten mit `state`, von Hand gepflegt.
- `seed/testgruppe.sql`: „Testgruppe“ mit 7 erfundenen Personen ohne Konto, 10 ausgedachten Restaurants in Hannover, 11 Festmahlen
  und Bewertungen; Runde 2 läuft gerade. Erneut ausführen setzt sie zurück. Die Antwort nennt je Person einen Code: Mit eigenem Konto
  anmelden, Code eingeben, dann gehört einem die Person samt Verlauf. Die Codes gehören nicht ins Repo, es ist öffentlich.

## Betrieb

### Einstellungen der App

`app_config()` liest die App bei jedem Start, noch vor der Anmeldung. Geändert wird sie im SQL-Editor:

```sql
update private.app_config set min_version_ios = '1.2', min_version_android = '1.2';            -- ältere Versionen zeigen „Bitte aktualisieren“
update private.app_config set maintenance_de = 'Wir bauen um, bis 18 Uhr.', maintenance_en = 'Back at 6 pm.';  -- null, null schaltet wieder ein
update private.app_config set terms_version = '2027-03';                                       -- alle stimmen beim nächsten Start neu zu
```

Der Wartungshinweis hält nur die App auf, nicht die Datenbank.

### Überwachung

`.github/workflows/app-health.yml` fragt alle drei Stunden den Login-Dienst und `health()`. Bei Fehler schickt GitHub eine Mail. Zeitpläne
starten nur, was auf `main` liegt.

### Wenn etwas klemmt

| `health` sagt | Heißt | Was tun |
| --- | --- | --- |
| gar nichts | Projekt schläft (Gratis-Tarif, 7 Tage Ruhe) oder Supabase hat eine Störung | Dashboard öffnen und „Restore“, sonst status.supabase.com |
| `clock_stopped` | Der Zeitplaner steht: keine Fristen, keine Erinnerungen, keine Push | `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;` Läuft gar nichts, im Dashboard neu starten. |
| `round_stuck` | Eine Runde hängt nach ihrer Frist oder hat weder Los noch Festmahl | Logs der Datenbank: Die Uhr nennt Gruppe und Fehler. Bis dahin kann ein Admin die Runde pausieren. |
| `push_stuck` | Push warten länger als 5 Minuten | Fehlt `project_url` im Vault? Logs der Function `push` |
| `push_failed` | Push wurden in den letzten 24 Stunden nach 4 Versuchen aufgegeben | Logs der Function `push`, meist der Expo-Zugang. Im Postfach stehen sie trotzdem. |
| `files_stuck` | Dateien lassen sich nicht löschen | Logs der Function `cleanup`, `select * from private.file_trash where tries >= 3;` |
| `guessing` | Mehr als 1.000 Codes in einer Stunde probiert | Logs der Schnittstelle nach IP-Adressen ansehen, dort sperren. Ein Treffer ist selbst dann praktisch ausgeschlossen. |

**Schlüssel in falschen Händen:** Datenbank-Passwort und geheime Schlüssel im Dashboard neu ausstellen, danach die Secrets bei GitHub. Den Header
der Edge Functions erneuert `select vault.update_secret(id, encode(extensions.gen_random_bytes(32), 'hex')) from vault.secrets where name = 'push_cron_secret';`.

### Sichern und zurückholen

`.github/workflows/app-backup.yml` läuft sonntags: Datenbank (90 Tage) und Fotos (30 Tage), beide verschlüsselt. Welche Secrets er braucht, steht oben in
der Datei. Neue Tabellen in `private` mit Daten von Personen gehören in `ops/backup.sh` und in den Vergleich in `tests/restore_test.sh`.

Zurückholen in ein leeres Projekt, erst die Datenbank, dann die Fotos:

1. Alle Migrationen einspielen, die Edge Functions anlegen, im Vault `project_url` eintragen (siehe `push`).
2. `gpg -d app-DATUM.dump.gpg > app.dump && ops/restore.sh "<Datenbank-Adresse>" app.dump`. Geht etwas schief, bleibt das Projekt leer.
3. `gpg -d photos-DATUM.tar.gpg | tar -x`, dann mit den S3-Schlüsseln des neuen Projekts `aws s3 sync files/photos s3://photos` und
   `aws s3 sync files/avatars s3://avatars`.
4. Einmal `select public.health();`, dann der App die neue Adresse geben. Alle melden sich neu an.

Nur der erste Teil lässt sich ohne echtes Projekt üben, das macht `tests/restore_test.sh` bei jedem Pull Request.

### Kennzahlen und Auskunft

- `select * from private.kpi_week;` zeigt je Woche aktive und wiederkehrende Gruppen, fertige Runden, Festmahle und Bewertungen je Festmahl.
- `select private.export_user('<Konto>');` liefert alles, was zu einem Konto gehört. Vor dem Verschicken prüfen, dass die Anfrage von der Adresse des
  Kontos kommt.

### Welche Daten wo und wie lange

| Daten | Wo | Wie lange |
| --- | --- | --- |
| Konto (Mail-Adresse, Name, Bild), Freunde, Merkliste, Geräte für Push | Supabase, Irland | bis das Konto gelöscht wird |
| Festmahle und Bewertungen in Gruppen | Supabase | solange es die Gruppe gibt, nach dem Löschen des Kontos ohne Namen („Gelöschter User“) |
| Fotos vom Festmahl | Supabase | bis jemand sie löscht oder es die Gruppe nicht mehr gibt, nach dem Löschen des Kontos ohne Namen |
| Postfach | Supabase | 90 Tage |
| Protokoll der Anmeldungen | Supabase | 30 Tage |
| Versuche mit Codes | Supabase | 1 Tag |
| Inhalt einer Push | Expo, Apple, Google | nur zum Zustellen |
| Suchbegriff und ungefährer Standort bei der Suche nach Restaurants | Geoapify | nur für die Antwort, ohne Konto |
| Backups | GitHub, verschlüsselt | Datenbank 90 Tage, Fotos 30 Tage. So lange steckt auch ein gelöschtes Konto noch darin. |
