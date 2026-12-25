-- Sprache und Zeit: Fehler mit Schlüssel, Texte je Sprache, Zeitzone je Gruppe. Basis: stub_supabase.sql + alle Migrationen.
\ir helpers.sql
-- Schlüssel, Satz und Werte eines Fehlers
create function pg_temp.error_of(sql text) returns text[] language plpgsql as $$
declare
  v_key text;
  v_text text;
  v_data text;
begin
  execute sql;
  return null;
exception when others then
  get stacked diagnostics v_key = pg_exception_hint, v_text = message_text, v_data = pg_exception_detail;
  return array[v_key, v_text, v_data];
end $$;
-- Vergleicht alle Mitteilungen seit dem letzten Aufruf: je Text eine Zeile „Ereignis an Personen (ids): Titel / Text“.
-- In Klammern steht, was die App zum Öffnen bekommt, mit den Namen vom Merkzettel t.
insert into t select 'U' || i, pg_temp.u(i) from generate_series(1, 6) i;
create function pg_temp.expect_sent(expected text) returns void language plpgsql security definer as $$
declare
  v_got text;
begin
  assert not exists (select 1 from public.notifications
                      where data ->> 'event' is distinct from event or data ->> 'group_id' is distinct from group_id::text), 'Ereignis und Gruppe in data';
  select string_agg(format('%s an %s%s: %s / %s', event, who, ids, title, body), E'\n' order by event, title, body) into v_got
    from (select event, title, body, ids, string_agg(right(user_id::text, 1), '' order by user_id) as who
            from public.notifications,
                 lateral (select ' (' || string_agg(d.key || ' ' || coalesce(t.k, '?'), ', ' order by d.key) || ')' as ids
                            from jsonb_each_text(data - 'event' - 'group_id' - 'target') d left join t on t.v = d.value) x
           group by event, title, body, ids) n;
  if v_got is distinct from expected then
    raise exception E'erwartet:\n%\nbekommen:\n%', expected, v_got;
  end if;
  delete from public.notifications;
end $$;
-- Eine Zeitzone, in der es gerade p_time ist. So eine nimmt keine Gruppe an, hier ist dafür kurz der Trigger aus.
create function pg_temp.zone_at(p_time time) returns text language sql as $$
  select 'XXX' || date_trunc('second', now() at time zone 'UTC' - p_time)::time
$$;

-- Jedes Ereignis hat einen deutschen Text (every_event_has_german_text)
do $$
declare
  v text := (select string_agg(event, ', ') from private.events
              where not exists (select 1 from private.texts t where t.locale = 'de' and (t.key = event or starts_with(t.key, event || '_'))));
begin
  assert v is null, 'ohne deutschen Text: ' || v;
end $$;
-- Jeder Text steht in beiden Sprachen da und nutzt in beiden dieselben Platzhalter (no_text_without_english)
do $$
declare
  v text := (select string_agg(coalesce(de.key, en.key), ', ')
               from (select * from private.texts where locale = 'de') de full join (select * from private.texts where locale = 'en') en using (key)
              where de.key is null or en.key is null or (de.body = '') <> (en.body = '')
                 or array(select distinct m[1] from regexp_matches(concat(de.title, ' ', de.body), '\{(\w+)\}', 'g') m order by 1)
                    <> array(select distinct m[1] from regexp_matches(concat(en.title, ' ', en.body), '\{(\w+)\}', 'g') m order by 1));
begin
  assert v is null, 'nicht in beiden Sprachen gleich: ' || v;
end $$;

-- Datum und Uhrzeit: alle Monate und Wochentage auf Deutsch, dazu Englisch
do $$ begin
  assert (select string_agg(private.when_text(make_timestamptz(2027, m, 18, 19, 5, 0, 'Europe/Berlin'), 'Europe/Berlin', 'de'), ' | ' order by m)
            from generate_series(1, 12) m)
    = 'Mo., 18. Jan., 19:05 | Do., 18. Feb., 19:05 | Do., 18. März, 19:05 | So., 18. Apr., 19:05 | Di., 18. Mai, 19:05 | Fr., 18. Juni, 19:05 | '
   || 'So., 18. Juli, 19:05 | Mi., 18. Aug., 19:05 | Sa., 18. Sept., 19:05 | Mo., 18. Okt., 19:05 | Do., 18. Nov., 19:05 | Sa., 18. Dez., 19:05', 'Deutsch';
  assert private.when_text('2027-12-05 18:30+00', 'Europe/London', 'en') = 'Sun, 5 Dec, 18:30', 'Englisch, Londoner Zeit';
end $$;

-- Gruppe mit U1 bis U4, U1 ist Admin
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Runde Sache'));
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(4); select public.join_group(pg_temp.s('inv'));

-- Jede Mitteilung einmal, so wie sie ankommt. Lose haben nur U2 (Bella) und U3 (Cala).
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g'), '2099-12-11 19:00+00'));
select pg_temp.expect_sent('round_started an 234 (rotation_id r): Runde 1 startet / Wirf bis Fr., 11. Dez., 20:00 ein Restaurant in den Topf.');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), pg_temp.place('Bella'), 'b');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), pg_temp.place('Cala'), 'c');
select public.poke_missing(pg_temp.v('r'));
select pg_temp.expect_sent('nudged an 14 (rotation_id r): U3 hat dich angestupst / Du hast noch keinen Vorschlag im Topf.');
reset role;
select set_config('request.jwt.claim.sub', '', false);
-- Tage zählt der Kalender: Kurz nach Mitternacht ist die Frist in 24 Stunden noch heute und die in 48 Stunden schon morgen
update public.groups set reminder_offsets = reminder_offsets || interval '6 hours', min_participants = 3;
select pg_temp.expect_sent('rules an 1234: Neue Regeln / Ein Admin hat die Regeln von Runde Sache geändert. Sie gelten ab sofort.');
alter table public.groups disable trigger check_timezone;
do $$
declare
  v record;
  v_until timestamptz;
begin
  for v in select * from (values
      ('12:00'::time, '47:59', 'in 2 Tagen'), ('12:00', '23:59', 'morgen'), ('00:00', '47:59', 'morgen'), ('00:00', '23:59', 'in 24 Stunden'),
      ('12:00', '5:59', 'in 6 Stunden'), ('12:00', '1:59', 'in 2 Stunden'), ('12:00', '0:59', 'in einer Stunde'), ('12:00', '0:29', 'in 30 Minuten')
    ) x (local, rest, title) loop
    update public.groups set timezone = pg_temp.zone_at(v.local);
    update public.rotations set submit_until = now() + v.rest::interval, reminders_sent = '{}' returning submit_until into v_until;
    delete from public.notifications;  -- „Neue Frist“, siehe never_stuck_test.sql
    perform private.tick();
    perform pg_temp.expect_sent(format('deadline_reminder an 14 (rotation_id r): Topf schließt %s / Dein Vorschlag fehlt noch. Frist: %s.',
      v.title, private.when_text(v_until, pg_temp.zone_at(v.local), 'de')));
  end loop;
end $$;
update public.groups set timezone = 'Europe/Berlin';
delete from public.notifications;
alter table public.groups enable trigger check_timezone;
set role authenticated;
select pg_temp.as_user(1);
select public.close_pot(pg_temp.v('r'));
select pg_temp.expect_sent('pot_closed an 1234 (rotation_id r): Der Topf ist zu / Alle Vorschläge sind drin. Bald wird ausgelost.');
insert into t values ('d', public.set_meal_date(pg_temp.v('r'), '2099-12-18 18:30+00'));
select pg_temp.expect_sent('date_set an 234 (date_id d, rotation_id r): Termin steht fest / Fr., 18. Dez., 19:30. Bist du dabei?');
select pg_temp.as_user(2); select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(1); insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 2 (meal_id m): Du bist ausgelost / Dein Vorschlag Bella ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 134 (meal_id m): U2 ist ausgelost / U2 organisiert das nächste Festmahl: Bella.');
select pg_temp.as_user(2); select public.confirm_meal(pg_temp.v('m'), '2099-12-18 18:30+00');
select pg_temp.expect_sent('table_confirmed an 134 (meal_id m): Der Tisch steht / Bella, Fr., 18. Dez., 19:30.');
reset role;
update public.meals set reserved_for = now() + interval '2 hours';
select private.tick();
select pg_temp.expect_sent(format('feast_day an 1234 (meal_id m): Heute ist Festmahl / Bella, %s Uhr.', to_char(reserved_for at time zone 'Europe/Berlin', 'HH24:MI')))
  from public.meals;
set role authenticated;
-- U1 ist nicht dabei: Start und fehlende Bewertung gehen nur an die anderen, das Ende an alle
select public.start_meal(pg_temp.v('m'), array[pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);
select pg_temp.expect_sent('feast_started an 234 (meal_id m): Das Festmahl läuft / Bella: Guten Appetit! Vergiss nicht zu bewerten.');
reset role;
update public.meals set started_at = now() - interval '13 hours';
select private.tick();
select pg_temp.expect_sent('rating_missing an 234 (meal_id m): Deine Bewertung fehlt noch / Wie war es bei Bella?');
set role authenticated;
select public.rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'gut'); select public.finish_meal(pg_temp.v('m'));
select pg_temp.expect_sent('feast_closed an 1234 (meal_id m): Festmahl abgeschlossen / Bella: Gruppennote 4,0. Die Noten sind aufgedeckt.');
select pg_temp.as_user(1);
update public.groups set scheduling = 'spontaneous';
select pg_temp.expect_sent('rules an 234: Neue Regeln / U1 hat die Regeln von Runde Sache geändert. Sie gelten ab sofort.');
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 3 (meal_id m2): Du bist ausgelost / Dein Vorschlag Cala ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 124 (meal_id m2): U3 ist ausgelost / U3 organisiert das nächste Festmahl: Cala.');
insert into t select 'e', entry_id from public.meals where id = pg_temp.v('m2');
select pg_temp.as_user(4); insert into t values ('veto', public.report_entry(pg_temp.v('e'), 'veto')); select public.withdraw_report(pg_temp.v('veto'));
select pg_temp.expect_sent('veto_started an 123 (report_id veto): U4 legt ein Veto ein / Es geht um Cala. Stimm in den nächsten 24 Stunden ab.');
select pg_temp.as_user(3); insert into t values ('kein Tisch', public.report_entry(pg_temp.v('e'), 'no_table'));
select pg_temp.expect_sent('meal_cancelled an 124 (meal_id m2): Cala fällt aus / Dort ist kein Tisch frei. Es wird neu ausgelost.');
select pg_temp.as_user(1);
insert into t values ('m3', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 3 (meal_id m3): Du bist ausgelost / Dein Vorschlag Cala ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 124 (meal_id m3): U3 ist ausgelost / U3 organisiert das nächste Festmahl: Cala.');
select pg_temp.as_user(3); insert into t values ('zu', public.report_entry(pg_temp.v('e'), 'closed'));
select pg_temp.expect_sent('place_closed an 124 (meal_id m3): Cala gibt es nicht mehr / U3 sucht ein neues Restaurant aus.');
insert into t select 'code', friend_code from public.profile_private where user_id = pg_temp.u(3);
select pg_temp.as_user(5); select public.add_friend_by_code(pg_temp.s('code'));
select pg_temp.expect_sent('friend_request an 3 (user_id U5): U5 möchte mit dir befreundet sein / ');
select pg_temp.as_user(3); select public.answer_friend(pg_temp.u(5), true);
select pg_temp.expect_sent('friend_accepted an 5 (user_id U3): Du und U3 seid jetzt befreundet / ');
select pg_temp.as_user(1); select public.leave_group(pg_temp.v('g'));
select pg_temp.expect_sent(E'role an 2: Du bist jetzt Admin / In Runde Sache gibt es keinen anderen Admin mehr. Du bist am längsten dabei.\n'
  || 'role an 34: U2 ist jetzt Admin / ');

-- Fehler: Schlüssel für die App, deutscher Satz als Ersatz, Werte als JSON (error_has_key)
select pg_temp.as_user(2);
do $$ begin
  assert pg_temp.error_of($q$select public.close_pot(pg_temp.v('r'))$q$) = array['pot_closed', 'Der Topf ist schon zu.', '{}'], 'Schlüssel und Satz';
  assert pg_temp.error_of($q$select public.set_my_locale('fr')$q$) = array['invalid_value', 'Dieser Wert geht nicht.', '{"field": "locale"}'], 'mit Wert';
  assert pg_temp.error_of($q$update public.groups set timezone = 'Mars/Olympus'$q$) = array['invalid_value', 'Dieser Wert geht nicht.', '{"field": "timezone"}'], 'unbekannte Zeitzone';
end $$;
reset role;
do $$ begin
  assert pg_temp.error_of($q$select private.fail('x', '{max} von {name}', '{"max": 40, "name": "{max}"}')$q$)
    = array['x', '40 von {max}', '{"max": 40, "name": "{max}"}'], 'Werte kommen genau einmal in den Satz';
end $$;

-- Jede Person bekommt ihre Sprache samt Datum. Fehlt der Text dort, gilt Deutsch. Fehlt er ganz, steht der Schlüssel da.
delete from private.texts where key = 'round_started' and locale = 'en';
update public.profile_private set locale = 'en' where user_id = pg_temp.u(3);
update public.group_members set display_name = '{time}' where id = pg_temp.mem(4);
select private.notify(pg_temp.v('g'), 'date_set', jsonb_build_object('time', '2027-12-18 18:30+00'::timestamptz));
select pg_temp.expect_sent(E'date_set an 24: Termin steht fest / Sa., 18. Dez., 19:30. Bist du dabei?\n'
  || 'date_set an 3: The date is set / Sat, 18 Dec, 19:30. Are you in?');
select private.notify(pg_temp.v('g'), 'round_started', jsonb_build_object('number', 7, 'time', '2027-12-18 18:30+00'::timestamptz), p_members => array[pg_temp.mem(3)]);
select pg_temp.expect_sent('round_started an 3: Runde 7 startet / Wirf bis Sa., 18. Dez., 19:30 ein Restaurant in den Topf.');
select private.notify(pg_temp.v('g'), 'nudged', jsonb_build_object('time', now()), p_members => array[pg_temp.mem(3)], p_actor => pg_temp.mem(4));
select pg_temp.expect_sent('nudged an 3: {time} nudged you / Your pick isn’t in the pot yet.');
select private.notify_user(pg_temp.u(5), null, 'friend_request', p_text => 'gibt_es_nicht');
select pg_temp.expect_sent('friend_request an 5: gibt_es_nicht / ');

-- 20 Uhr bleibt 20 Uhr, auch über die Zeitumstellung (summer_time)
do $$ begin
  assert private.local_time(pg_temp.v('g'), '2027-03-25', '20:00') = '2027-03-25 19:00+00', 'Winterzeit';
  assert private.local_time(pg_temp.v('g'), '2027-04-01', '20:00') = '2027-04-01 18:00+00', 'Sommerzeit';
end $$;

-- Nur Admins ändern die Zeitzone, und niemand bekommt deswegen eine Mitteilung über neue Regeln
set role authenticated;
select pg_temp.as_user(3); update public.groups set timezone = 'Europe/London';
do $$ begin assert (select timezone from public.groups) = 'Europe/Berlin', 'Mitglied ändert nichts'; end $$;
select pg_temp.as_user(2); update public.groups set timezone = 'Europe/London';
do $$ begin assert (select timezone from public.groups) = 'Europe/London', 'Admin darf'; end $$;
select pg_temp.expect_sent(null);
select pg_temp.expect_error('select * from private.texts', 'permission denied');
-- Ab jetzt stehen in den Mitteilungen die Zeiten von dort
reset role;
select private.notify(pg_temp.v('g'), 'date_set', jsonb_build_object('time', '2027-12-18 18:30+00'::timestamptz), p_members => array[pg_temp.mem(2)]);
select pg_temp.expect_sent('date_set an 2: Termin steht fest / Sa., 18. Dez., 18:30. Bist du dabei?');
update public.rotation_entries set state = 'drawn' where state = 'replace';
update public.meals set status = 'planned', reserved_for = now() + interval '2 hours', day_reminder_sent = false where id = pg_temp.v('m3');
select private.tick();
select pg_temp.expect_sent(format(E'feast_day an 24 (meal_id m3): Heute ist Festmahl / Cala, %1$s Uhr.\nfeast_day an 3 (meal_id m3): It’s feast day / Cala, %1$s.', to_char(reserved_for at time zone 'Europe/London', 'HH24:MI')))
  from public.meals where id = pg_temp.v('m3');

-- Frist und Gast-Link rechnen mit dem Kalender der Gruppe (deadline_is_local).
-- Kiritimati und Pago Pago haben nie dasselbe Datum, also hat immer mindestens eine ein anderes als der Server.
do $$
declare
  v_zone text;
  v_until timestamp;
  v_guest timestamp;
  v_meal uuid;
begin
  foreach v_zone in array array['Europe/London', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'] loop
    update public.rotations set status = 'finished';
    update public.groups set timezone = v_zone;
    perform public.start_rotation(pg_temp.v('g'));
    select submit_until at time zone v_zone into v_until from public.rotations where status = 'collecting';
    assert v_until = (now() at time zone v_zone)::date + 7 + time '20:00', format('Frist in %s: %s', v_zone, v_until);

    insert into public.meals (group_id, place_id, host_member_id, status) values (pg_temp.v('g'), pg_temp.place('Dora'), pg_temp.mem(2), 'running') returning id into v_meal;
    insert into public.meal_participants (meal_id, member_id) values (v_meal, pg_temp.mem(2));
    perform public.add_meal_guest(v_meal, 'Gast');
    select expires_at at time zone v_zone into v_guest from private.guest_links where meal_id = v_meal;
    assert v_guest = (now() at time zone v_zone)::date + 1 + time '12:00', format('Gast-Link in %s: %s', v_zone, v_guest);
  end loop;
end $$;

-- Klappt bei einer Gruppe etwas nicht, bekommen die anderen trotzdem alles, und sie selbst holt es nach, sobald es wieder
-- geht (one_broken_group_stops_nobody). Kaputt heißt hier: Ihre Mitteilungen lassen sich nicht speichern.
select pg_temp.as_user(6);
do $$
declare
  v_name text;
  v_g uuid;
  v_me uuid;
  v_meal uuid;
begin
  foreach v_name in array array['kaputt', 'heil'] loop
    v_g := public.create_group(v_name);
    v_me := (select id from public.group_members where group_id = v_g);
    insert into public.rotations (group_id, number, submit_until) values (v_g, 1, now() + interval '59 minutes');
    insert into public.meals (group_id, place_id, host_member_id, reserved_for) values (v_g, pg_temp.place('Heute'), v_me, now() + interval '2 hours');
    insert into public.meals (group_id, place_id, host_member_id, status, started_at) values (v_g, pg_temp.place('Gestern'), v_me, 'running', now() - interval '13 hours') returning id into v_meal;
    insert into public.meal_participants (meal_id, member_id) values (v_meal, v_me);
  end loop;
end $$;
delete from public.notifications;
create function pg_temp.sent_to_u6() returns text language sql as $$
  with gone as (delete from public.notifications where user_id = pg_temp.u(6) returning event, group_id)
  select string_agg(g.name || ' ' || n.event, ', ' order by g.name, n.event) from gone n join public.groups g on g.id = n.group_id
$$;
insert into t values ('kaputt?', 'ja');
create function pg_temp.break_group() returns trigger language plpgsql as $$ begin
  if pg_temp.s('kaputt?') = 'ja' then raise exception 'kaputt'; end if;
  return new;
end $$;
select format('create trigger break_group before insert on public.notifications for each row when (new.group_id = %L) execute function pg_temp.break_group()', id)
  from public.groups where name = 'kaputt' \gexec
set client_min_messages = error;
do $$ begin
  perform private.tick();
  assert pg_temp.sent_to_u6() = 'heil deadline_reminder, heil feast_day, heil rating_missing', 'Erinnerungen der heilen Gruppe';
  update t set v = 'nein' where k = 'kaputt?';
  perform private.tick();
  assert pg_temp.sent_to_u6() = 'kaputt deadline_reminder, kaputt feast_day, kaputt rating_missing', 'Erinnerungen nachgeholt';
  update t set v = 'ja' where k = 'kaputt?';
  update public.rotations set submit_until = now() where group_id in (select id from public.groups where name in ('heil', 'kaputt'));
  perform private.tick();
  assert pg_temp.sent_to_u6() = 'heil pot_empty', 'Topf der heilen Gruppe';
  update t set v = 'nein' where k = 'kaputt?';
  perform private.tick();
  assert pg_temp.sent_to_u6() = 'kaputt pot_empty', 'Topf nachgeholt';
end $$;
reset client_min_messages;

-- Sonderfestmahl ohne Gruppe: Heute gilt überall auf der Welt, erst ein Tag weiter ist die Zukunft
set role authenticated;
select public.save_solo_rating(pg_temp.place('Solo'), 4, 4, 4, 4, 'x', 'private', null, (now() at time zone 'Pacific/Kiritimati')::date);
select pg_temp.expect_error($$select public.save_solo_rating(pg_temp.place('Solo'), 4, 4, 4, 4, 'x', 'private', null, (now() at time zone 'Pacific/Kiritimati')::date + 1)$$, 'date_in_future');
reset role;
\echo 'ALLE TESTS OK'
