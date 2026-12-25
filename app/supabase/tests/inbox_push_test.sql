-- Schritt 21: Alles landet im Postfach, die Schalter gelten nur für den Push, und ein Push geht nicht verloren.
\ir helpers.sql
create function pg_temp.queued(p_user int) returns bigint language sql as $$
  select count(*) from private.push_queue q join public.notifications n on n.id = q.notification_id where n.user_id = pg_temp.u(p_user) $$;
-- Eine Mitteilung an U2, einfach so
create function pg_temp.send(p_event text, p_params jsonb default '{}') returns uuid language plpgsql as $$
begin
  perform private.notify_user(pg_temp.u(2), pg_temp.v('g'), p_event, p_params);
  return (select id from public.notifications where user_id = pg_temp.u(2) order by created_at desc, id limit 1);
end $$;
create function pg_temp.clear() returns void language sql as $$ delete from public.notifications; delete from net.calls $$;

set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Runde Sache'));
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select public.register_push_device('ExponentPushToken[zwei]', 'ios');
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select public.register_push_device('ExponentPushToken[drei]', 'android');
select pg_temp.as_user(4); select public.join_group(pg_temp.s('inv'));
reset role;
select vault.create_secret('https://test.supabase.co', 'project_url');

-- switch_matrix: Hauptschalter, stumme Gruppe, Thema in der Gruppe und Thema allgemein in allen 36 Kombinationen, für ein
-- normales Thema und für „Topf zu“, das von allein aus ist. Im Postfach steht es jedes Mal.
do $$
declare
  v record;
  v_expected boolean;
begin
  for v in select * from (values ('round_started', 'round_starts', true), ('pot_closed', 'pot_closed', false)) e (event, topic, normal),
                    unnest(array[true, false]) main, unnest(array[false, true]) muted,
                    unnest(array[null, true, false]) in_group, unnest(array[null, true, false]) in_general loop
    delete from public.notification_prefs;
    perform pg_temp.clear();
    insert into public.notification_prefs (user_id, group_id, topic, enabled)
    select pg_temp.u(2), x.group_id, x.topic, x.enabled
      from (values (null::uuid, 'all', v.main), (pg_temp.v('g'), 'all', not v.muted), (pg_temp.v('g'), v.topic, v.in_group), (null, v.topic, v.in_general)) x (group_id, topic, enabled)
     where x.enabled is not null;
    v_expected := case when not v.main then false when v.muted then false when v.in_group is not null then v.in_group
                       when v.in_general is not null then v.in_general else v.normal end;
    perform pg_temp.send(v.event, '{"number": 1}');
    assert (select count(*) from public.notifications) = 1, format('immer im Postfach: %s', v);
    assert pg_temp.queued(2) = v_expected::int, format('Push falsch, erwartet %s: %s', v_expected, v);
  end loop;
end $$;
delete from public.notification_prefs;
select pg_temp.clear();

-- Die Schalter der App. Was keinen eigenen Schalter hat, hört nur auf den Hauptschalter und „stumm“. Pause und Weiter stehen nur im Postfach.
set role authenticated;
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.set_notification_pref('role', false)$$, 'notification_prefs_topic_check');
select public.set_notification_pref('all', false, pg_temp.v('g'));
reset role;
select pg_temp.send('role'), pg_temp.send('drawn', '{"name": "Bea"}');
do $$ begin
  assert (select count(*) from public.notifications) = 2, 'stumme Gruppe: im Postfach (muted_group_still_in_inbox)';
  assert pg_temp.queued(2) = 0, 'stumme Gruppe: kein Push';
end $$;
set role authenticated;
select public.set_notification_pref('all', true, pg_temp.v('g'));
reset role;
select pg_temp.clear();
select pg_temp.send('role'), pg_temp.send('round_paused', '{"number": 1}'), pg_temp.send('round_resumed', '{"number": 1}');
do $$ begin
  assert pg_temp.queued(2) = 1, 'neue Rolle als Push, Pause und Weiter nicht';
end $$;
select pg_temp.clear();

-- Ein unbekanntes Ereignis fällt sofort auf, und jedes hat Symbol, Ziel und einen erlaubten Schalter
select pg_temp.expect_error($$select private.notify_user(pg_temp.u(2), null, 'gibt_es_nicht')$$, 'no rows');
do $$
declare v text;
begin
  select string_agg(event, ', ') into v from private.events where emoji = '' or target = '';
  assert v is null, 'ohne Symbol oder Ziel: ' || v;
  select string_agg(distinct key, ', ') into v from private.texts where not exists (select 1 from private.events e where key = e.event or starts_with(key, e.event || '_'));
  assert v is null, 'Text ohne Ereignis: ' || v;
  assert (select array_agg(distinct topic order by topic) from private.events where topic is not null)
    = (select array_agg(x[1] order by x[1]) from pg_constraint, regexp_matches(pg_get_constraintdef(oid), '''(\w+)''', 'g') x
        where conname = 'notification_prefs_topic_check' and x[1] <> 'all'), 'Schalter und Ereignisse passen nicht zusammen';
end $$;

-- one_push_call_per_transaction: Zwei Mitteilungen in einem Rutsch, ein Aufruf. Ohne Gerät gar keiner.
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g'), now() + interval '30 hours'));
reset role;
do $$ begin
  assert (select count(*) from public.notifications) = 3, 'U2, U3 und U4 im Postfach';
  assert pg_temp.queued(2) + pg_temp.queued(3) = 2 and pg_temp.queued(4) = 0, 'Push nur, wer ein Gerät hat';
  assert (select string_agg(url, ',') from net.calls) = 'https://test.supabase.co/functions/v1/push', 'genau ein Aufruf, sofort';
  assert (select headers ->> 'x-push-secret' from net.calls) = private.push_secret(), 'mit Geheimnis';
  assert (select bool_and(data ->> 'target' = 'home' and data ->> 'rotation_id' = pg_temp.s('r')) from public.notifications), 'Ziel und Runde';
end $$;
select pg_temp.clear();
select private.notify_user(pg_temp.u(4), pg_temp.v('g'), 'role');
do $$ begin assert not exists (select 1 from net.calls), 'ohne Gerät kein Aufruf'; end $$;
select pg_temp.clear();

-- So holt die Edge Function ab: fertig zum Verschicken, mit Symbol, Gruppe, Zahl der ungelesenen und Ablauf
select pg_temp.send('round_started', jsonb_build_object('number', 7, 'time', now() + interval '2 hours'));
update public.notifications set created_at = created_at - interval '1 minute';
select pg_temp.send('rules', '{"name": "Bea"}');
set role service_role;
create temp table got as select * from public.claim_notifications();
do $$ begin
  assert (select title || ' / ' || split_part(body, ' bis', 1) from got where data ->> 'event' = 'round_started') = '🍲 Runde 7 startet / Runde Sache · Wirf', 'Symbol davor, Gruppe dabei';
  assert (select body from got where data ->> 'event' = 'rules') = 'Bea hat die Regeln von Runde Sache geändert. Sie gelten ab sofort.', 'Gruppe nicht doppelt';
  assert (select bool_and(tokens = array['ExponentPushToken[zwei]'] and badge = 2 and data ->> 'notification_id' = id::text) from got), 'Gerät, Zahl, id';
  assert (select expires_at - now() between interval '119 minutes' and interval '2 hours' from got where data ->> 'event' = 'round_started'), 'läuft mit der Frist ab';
  assert (select expires_at - now() between interval '1439 minutes' and interval '1 day' from got where data ->> 'event' = 'rules'), 'sonst nach einem Tag';
  assert not exists (select 1 from public.claim_notifications()), 'nichts doppelt';
end $$;
reset role;

-- Bricht die Function ab, ist nach 2 Minuten der nächste dran. Lehnt der Push-Dienst ab: nach 1, 5 und 30 Minuten noch einmal, dann ist Schluss.
do $$
declare
  v_id uuid := (select id from got where data ->> 'event' = 'rules');
  v_wait interval;
begin
  assert (select bool_and(due_at between now() + interval '119 seconds' and now() + interval '2 minutes') from private.push_queue), '2 Minuten gesperrt';
  perform public.push_result(array(select id from got where id <> v_id), true, '{"karte-1": "ExponentPushToken[zwei]"}');
  assert pg_temp.queued(2) = 1, 'verschickt ist erledigt';
  assert (select token from private.push_receipts) = 'ExponentPushToken[zwei]', 'Quittung gemerkt';
  foreach v_wait in array array['1 minute', '5 minutes', '30 minutes']::interval[] loop
    perform public.push_result(array[v_id], false);
    assert (select due_at = now() + v_wait from private.push_queue where notification_id = v_id), 'nächster Versuch nach ' || v_wait;
    assert not exists (select 1 from public.claim_notifications()), 'vorher nicht';
    update private.push_queue set due_at = now();
    assert exists (select 1 from public.claim_notifications()), 'dann wieder';
  end loop;
  perform public.push_result(array[v_id], false);
  assert pg_temp.queued(2) = 0, 'nach vier Versuchen ist Schluss';
  assert (select count(*) from public.notifications) = 2, 'im Postfach bleibt alles';
end $$;
select pg_temp.clear();

-- stale_push_stays_in_inbox: zu alt, abgelaufen oder schon gelesen geht nicht mehr raus
insert into t values ('alt', pg_temp.send('rules', '{"name": "Bea"}')), ('abgelaufen', pg_temp.send('rules', '{"name": "Bea"}')),
  ('gelesen', pg_temp.send('rules', '{"name": "Bea"}')), ('frisch', pg_temp.send('rules', '{"name": "Bea"}'));
do $$
declare v uuid[] := array(select id from public.notifications);
begin
  update public.notifications set created_at = now() - interval '61 minutes' where id = v[1];
  update private.push_queue set expires_at = now() where notification_id = v[2];
  update public.notifications set read_at = now() where id = v[3];
  insert into public.notifications (user_id, event, title, body) values (pg_temp.u(4), 'role', 'x', 'y');
  insert into private.push_queue (notification_id, expires_at) select id, now() + interval '1 day' from public.notifications where user_id = pg_temp.u(4);
  assert (select array_agg(id) from public.claim_notifications()) = v[4:4], 'nur die frische';
  assert pg_temp.queued(4) = 0, 'das Gerät ist inzwischen weg';
  assert pg_temp.queued(2) = 1 and (select count(*) from public.notifications) = 5, 'die anderen stehen nur noch im Postfach';
end $$;
select pg_temp.clear();

-- Die Uhr ist das Netz darunter: Was fällig ist, stößt sie an. Quittungen fragt ein eigener Takt nach 15 Minuten ab.
select pg_temp.send('rules', '{"name": "Bea"}');
delete from net.calls;
select private.cron_tick();
do $$ begin assert (select count(*) from net.calls where body = '{}') = 1, 'fällig: ein Aufruf'; end $$;
update private.push_queue set due_at = now() + interval '1 minute';
delete from net.calls;
select private.cron_tick();
do $$ begin assert not exists (select 1 from net.calls), 'noch nicht fällig: keiner'; end $$;
select private.cron_receipts();
do $$ begin
  assert not exists (select 1 from net.calls), 'Quittung noch zu jung';
  assert not exists (select 1 from public.claim_receipts()), 'auch nicht zum Abholen';
  assert (select array_agg(schedule order by jobname) from cron.job where jobname in ('push-receipts', 'ritual-tick')) = '{*/15 * * * *,* * * * *}', 'Takte';
end $$;
update private.push_receipts set sent_at = now() - interval '15 minutes', check_at = now();
insert into private.push_receipts (ticket_id, token, sent_at, check_at) values
  ('karte-2', 'ExponentPushToken[drei]', now() - interval '15 minutes', now()), ('karte-alt', 'ExponentPushToken[drei]', now() - interval '25 hours', now());
select private.cron_receipts();
do $$ begin
  assert (select body from net.calls) = '{"receipts": true}', 'Quittungen abfragen';
  assert (select array_agg(x order by x) from public.claim_receipts() x) = '{karte-1,karte-2}', 'die alten kennt Expo nicht mehr';
  assert not exists (select 1 from public.claim_receipts()), 'erst später wieder';
  -- U3 hat sich nach dem Push neu gemeldet, das Gerät lebt also
  update public.push_devices set last_seen_at = now() - interval '1 hour' where user_id = pg_temp.u(2);
  perform public.receipts_result('{karte-1,karte-2}', '{karte-1,karte-2}');
  assert (select array_agg(expo_token) from public.push_devices) = '{ExponentPushToken[drei]}', 'abgemeldetes Gerät ist weg';
  assert not exists (select 1 from private.push_receipts), 'Quittungen erledigt';
  perform public.push_result('{}', true, '{}', '{ExponentPushToken[drei]}');
  assert not exists (select 1 from public.push_devices), 'auch gleich beim Verschicken';
end $$;
select pg_temp.clear();

-- Das alles ist nur für die Edge Function
set role authenticated;
select pg_temp.expect_error('select ' || f, 'permission denied') from unnest(array['public.claim_notifications()', 'public.push_result(''{}'', true)',
  'public.claim_receipts()', 'public.receipts_result(''{}'', ''{}'')']) f;

-- poke_missing: ein Knopf für alle ohne Los, jede Person einmal je Runde und Absender:in
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Cala'), 'c');
do $$ begin
  perform pg_temp.as_user(3);
  assert public.poke_missing(pg_temp.v('r')) = 3, 'U1, U2 und U4';
  assert public.poke_missing(pg_temp.v('r')) = 0, 'nicht zweimal';
  perform pg_temp.as_user(1);
  assert public.poke_missing(pg_temp.v('r')) = 2, 'U1 stupst U2 und U4 an, sich selbst nicht';
end $$;
reset role;
do $$ begin
  assert (select string_agg(right(user_id::text, 1) || title, ', ' order by user_id, title) from public.notifications)
    = '1U3 hat dich angestupst, 2U1 hat dich angestupst, 2U3 hat dich angestupst, 4U1 hat dich angestupst, 4U3 hat dich angestupst', 'Texte';
end $$;

-- deleted_actor_leaves_no_trace: Wessen Name im Text steht, dessen Einträge gehen mit dem Konto. Andere bleiben.
do $$ begin
  assert (select count(*) from public.notifications where actor_id = pg_temp.u(3)) = 3, 'von U3';
  perform private.notify(pg_temp.v('g'), 'role', p_actor => pg_temp.mem(3));
  assert (select count(*) from public.notifications where event = 'role' and actor_id is null) = 4, 'ohne Namen im Text gehört es niemandem';
  delete from auth.users where id = pg_temp.u(3);
  assert not exists (select 1 from public.notifications where title || body like '%U3%'), 'keine Spur';
  assert (select count(*) from public.notifications where event = 'nudged') = 2, 'die von U1 bleiben';
end $$;
select pg_temp.clear();

-- text_in_my_language: Titel und Text stehen in der Sprache der Empfänger:in da
insert into private.texts (key, locale, title, body) values ('rules', 'en', 'New rules', '{name} changed the rules of {group}.');
update public.profile_private set locale = 'en' where user_id = pg_temp.u(2);
select private.notify(pg_temp.v('g'), 'rules', p_actor => pg_temp.mem(1));
do $$ begin
  assert (select string_agg(right(user_id::text, 1) || ' ' || title, ', ' order by user_id) from public.notifications) = '1 Neue Regeln, 2 New rules, 4 Neue Regeln', 'Sprache';
  assert (select body from public.notifications where user_id = pg_temp.u(2)) = 'U1 changed the rules of Runde Sache.', 'Name kommt von selbst';
end $$;
select pg_temp.clear();

-- Der Hinweis zum Tag des Festmahls geht nicht an die, die abgesagt haben, und er verfällt mit der Uhrzeit des Festmahls
set role authenticated;
select pg_temp.as_user(1); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Alba'), 'a');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Bella'), 'b');
select public.register_push_device('ExponentPushToken[zwei]', 'ios');
select pg_temp.as_user(1);
select public.close_pot(pg_temp.v('r'));
insert into t values ('d', public.set_meal_date(pg_temp.v('r'), now() + interval '3 days'));
select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(2); select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(1); insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
reset role;
select pg_temp.as_user(4);
set role authenticated; select public.answer_meal_date(pg_temp.v('d'), false); reset role;
update public.meals set reserved_for = now() + interval '2 hours', status = 'confirmed', confirmed_at = now();
select pg_temp.clear();
select private.tick();
do $$ begin
  assert (select string_agg(right(user_id::text, 1), '' order by user_id) from public.notifications where event = 'feast_day') = '12', 'nur wer nicht abgesagt hat';
  assert (select expires_at = (select reserved_for from public.meals) from private.push_queue), 'verfällt mit dem Festmahl';
end $$;
\echo 'ALLE TESTS OK'
