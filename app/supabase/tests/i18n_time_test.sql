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
-- Vergleicht alle Mitteilungen seit dem letzten Aufruf: je Text eine Zeile „Ereignis an Personen: Titel / Text“
create function pg_temp.expect_sent(expected text) returns void language plpgsql security definer as $$
declare
  v_got text;
begin
  select string_agg(format('%s an %s: %s / %s', event, who, title, body), E'\n' order by event, title, body) into v_got
    from (select event, title, body, string_agg(right(user_id::text, 1), '' order by user_id) as who
            from public.notifications group by event, title, body) n;
  if v_got is distinct from expected then
    raise exception E'erwartet:\n%\nbekommen:\n%', expected, v_got;
  end if;
  delete from public.notifications;
end $$;

-- Jedes Ereignis, das sich abschalten lässt, hat einen deutschen Text (every_event_has_german_text)
do $$
declare
  v text := (select string_agg(event, ', ')
               from (select (regexp_matches(pg_get_constraintdef(oid), '''(\w+)''', 'g'))[1] as event
                       from pg_constraint where conname = 'notification_prefs_event_check') e
              where event <> 'all'
                and not exists (select 1 from private.texts t where t.locale = 'de' and (t.key = event or starts_with(t.key, event || '_'))));
begin
  assert v is null, 'ohne deutschen Text: ' || v;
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
select pg_temp.expect_sent('round_started an 234: Runde 1 startet / Wirf bis Fr., 11. Dez., 20:00 ein Restaurant in den Topf.');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Bella'), 'b');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Cala'), 'c');
select public.poke_member(pg_temp.v('r'), pg_temp.mem(4));
select pg_temp.expect_sent('nudged an 4: U3 hat dich angestupst / Du hast noch keinen Vorschlag im Topf.');
reset role;
do $$
declare
  v record;
  v_until timestamptz;
begin
  for v in select * from (values ('47:59', 'in 2 Tagen'), ('23:59', 'morgen'), ('1:59', 'in 2 Stunden'), ('0:59', 'in einer Stunde'), ('0:29', 'in 30 Minuten')) x (rest, title) loop
    update public.rotations set submit_until = now() + v.rest::interval, reminders_sent = '{}' returning submit_until into v_until;
    perform private.tick();
    perform pg_temp.expect_sent(format('deadline_reminder an 14: Topf schließt %s / Dein Vorschlag fehlt noch. Frist: %s.', v.title, private.when_text(v_until, 'Europe/Berlin', 'de')));
  end loop;
end $$;
set role authenticated;
select pg_temp.as_user(1);
select public.close_pot(pg_temp.v('r'));
select pg_temp.expect_sent('pot_closed an 1234: Der Topf ist zu / Alle Vorschläge sind drin. Bald wird ausgelost.');
insert into t values ('d', public.set_meal_date(pg_temp.v('r'), '2099-12-18 18:30+00'));
select pg_temp.expect_sent('date_set an 234: Termin steht fest / Fr., 18. Dez., 19:30. Bist du dabei?');
select pg_temp.as_user(2); select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(1); insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 2: Du bist ausgelost / Dein Vorschlag Bella ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 134: U2 ist ausgelost / U2 organisiert das nächste Festmahl: Bella.');
select pg_temp.as_user(2); select public.confirm_meal(pg_temp.v('m'), '2099-12-18 18:30+00');
select pg_temp.expect_sent('table_confirmed an 134: Der Tisch steht / Bella, Fr., 18. Dez., 19:30.');
reset role;
update public.meals set status = 'planned';
select public.confirm_meal(pg_temp.v('m'));
select pg_temp.expect_sent('table_confirmed an 134: Der Tisch steht / Bella. Bis bald!');
update public.meals set reserved_for = now() + interval '2 hours';
select private.tick();
select pg_temp.expect_sent(format('feast_day an 1234: Heute ist Festmahl / Bella, %s Uhr.', to_char(reserved_for at time zone 'Europe/Berlin', 'HH24:MI')))
  from public.meals;
set role authenticated;
select public.start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);
select pg_temp.expect_sent('feast_started an 1234: Das Festmahl läuft / Bella: Guten Appetit! Vergiss nicht zu bewerten.');
reset role;
update public.meals set started_at = now() - interval '13 hours';
select private.tick();
select pg_temp.expect_sent('rating_missing an 1234: Deine Bewertung fehlt noch / Wie war es bei Bella?');
set role authenticated;
select public.finish_meal(pg_temp.v('m'));
select pg_temp.expect_sent('feast_closed an 1234: Festmahl abgeschlossen / Bella: Die Noten sind aufgedeckt.');
select pg_temp.as_user(1);
update public.groups set scheduling = 'spontaneous';
select pg_temp.expect_sent('rules an 234: Neue Regeln / U1 hat die Regeln von Runde Sache geändert. Sie gelten ab sofort.');
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 3: Du bist ausgelost / Dein Vorschlag Cala ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 124: U3 ist ausgelost / U3 organisiert das nächste Festmahl: Cala.');
insert into t select 'e', entry_id from public.meals where id = pg_temp.v('m2');
select pg_temp.as_user(4); select public.withdraw_report(public.report_entry(pg_temp.v('e'), 'veto'));
select pg_temp.expect_sent('veto_started an 123: U4 legt ein Veto ein / Es geht um Cala. Stimm in den nächsten 24 Stunden ab.');
select pg_temp.as_user(3); select public.report_entry(pg_temp.v('e'), 'no_table');
select pg_temp.expect_sent('meal_cancelled an 124: Cala fällt aus / Dort ist kein Tisch frei. Es wird neu ausgelost.');
select pg_temp.as_user(1);
insert into t values ('m3', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_sent(E'drawn an 3: Du bist ausgelost / Dein Vorschlag Cala ist dran. Kümmer dich um den Tisch.\n'
  || 'drawn an 124: U3 ist ausgelost / U3 organisiert das nächste Festmahl: Cala.');
select pg_temp.as_user(3); select public.report_entry(pg_temp.v('e'), 'closed');
select pg_temp.expect_sent('meal_cancelled an 124: Cala fällt aus / Das Restaurant gibt es nicht mehr. Es wird neu ausgelost.');
insert into t select 'code', friend_code from public.profiles where id = pg_temp.u(3);
select pg_temp.as_user(5); select public.add_friend_by_code(pg_temp.s('code'));
select pg_temp.expect_sent('friend_request an 3: U5 möchte mit dir befreundet sein / ');
select pg_temp.as_user(3); select public.answer_friend(pg_temp.u(5), true);
select pg_temp.expect_sent('friend_accepted an 5: Du und U3 seid jetzt befreundet / ');
select pg_temp.as_user(1); select public.leave_group(pg_temp.v('g'));
select pg_temp.expect_sent('role an 2: Du bist jetzt Admin / In Runde Sache gibt es keinen anderen Admin mehr. Du bist am längsten dabei.');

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
insert into private.texts (key, locale, title, body) values ('date_set', 'en', 'Date is set', '{time}. Are you in?');
update public.profiles set locale = 'en' where id = pg_temp.u(3);
update public.group_members set display_name = '{time}' where id = pg_temp.mem(4);
select private.notify(pg_temp.v('g'), 'date_set', jsonb_build_object('time', '2027-12-18 18:30+00'::timestamptz));
select pg_temp.expect_sent(E'date_set an 3: Date is set / Sat, 18 Dec, 19:30. Are you in?\n'
  || 'date_set an 24: Termin steht fest / Sa., 18. Dez., 19:30. Bist du dabei?');
select private.notify(pg_temp.v('g'), 'round_started', jsonb_build_object('number', 7, 'time', '2027-12-18 18:30+00'::timestamptz), p_members => array[pg_temp.mem(3)]);
select pg_temp.expect_sent('round_started an 3: Runde 7 startet / Wirf bis Sa., 18. Dez., 19:30 ein Restaurant in den Topf.');
select private.notify(pg_temp.v('g'), 'nudged', jsonb_build_object('name', private.member_name(pg_temp.mem(4)), 'time', now()), p_members => array[pg_temp.mem(3)]);
select pg_temp.expect_sent('nudged an 3: {time} hat dich angestupst / Du hast noch keinen Vorschlag im Topf.');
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
update public.meals set status = 'planned', reserved_for = now() + interval '2 hours', day_reminder_sent = false where id = pg_temp.v('m3');
select private.tick();
select pg_temp.expect_sent(format('feast_day an 234: Heute ist Festmahl / Cala, %s Uhr.', to_char(reserved_for at time zone 'Europe/London', 'HH24:MI')))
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

    insert into public.meals (group_id, place_id, host_member_id, status) values (pg_temp.v('g'), public.upsert_place('Dora'), pg_temp.mem(2), 'running') returning id into v_meal;
    insert into public.meal_participants (meal_id, member_id) values (v_meal, pg_temp.mem(2));
    perform public.add_meal_guest(v_meal, 'Gast');
    select expires_at at time zone v_zone into v_guest from public.guest_links where meal_id = v_meal;
    assert v_guest = (now() at time zone v_zone)::date + 1 + time '12:00', format('Gast-Link in %s: %s', v_zone, v_guest);
  end loop;
end $$;

-- Sonderfestmahl ohne Gruppe: Heute gilt überall auf der Welt, erst ein Tag weiter ist die Zukunft
set role authenticated;
select public.save_solo_rating(public.upsert_place('Solo'), 4, 4, 4, 4, 'x', 'private', null, (now() at time zone 'Pacific/Kiritimati')::date);
select pg_temp.expect_error($$select public.save_solo_rating(public.upsert_place('Solo'), 4, 4, 4, 4, 'x', 'private', null, (now() at time zone 'Pacific/Kiritimati')::date + 1)$$, 'date_in_future');
reset role;
\echo 'ALLE TESTS OK'
