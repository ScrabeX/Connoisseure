-- Push und Fristen. Basis: stub_supabase.sql + alle Migrationen (eigene Daten).
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test', jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 5) i;
create temp table t (k text primary key, v text);
grant all on t to authenticated;
create function pg_temp.u(i int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.as_user(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pg_temp.u(i)::text, false) $$;
create function pg_temp.v(key text) returns uuid language sql as $$ select v::uuid from t where k = key $$;
create function pg_temp.n(i int, ev text) returns bigint language sql as $$
  select count(*) from public.notifications where user_id = pg_temp.u(i) and event = ev $$;
grant execute on all functions in schema pg_temp to authenticated;

set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Push'));
update public.groups set scheduling = 'spontaneous';
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group((select v from t where k='inv'));
select public.register_push_device('ExponentPushToken[abc]', 'ios');
select public.register_push_device('ExponentPushToken[abc]', 'ios');  -- doppelt ist ok
select pg_temp.as_user(3); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(4); select public.join_group((select v from t where k='inv'));
select public.set_notification_pref('rotation_started', false);        -- U4 will das nicht
select public.set_notification_pref('all', false, pg_temp.v('g'));     -- U4 schaltet die Gruppe stumm ...
select public.set_notification_pref('deadline_reminder', true, pg_temp.v('g')); -- ... außer Erinnerungen
insert into t select 'p' || i, public.upsert_place('Ort ' || i, null, 'Hannover', null, null, 'manual', null)
  from generate_series(1, 4) i;

select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g')));
reset role;
do $$ begin
  assert (select count(*) from public.push_devices) = 1, 'ein Gerät';
  assert pg_temp.n(1, 'rotation_started') = 0, 'wer startet, bekommt nichts';
  assert pg_temp.n(2, 'rotation_started') = 1 and pg_temp.n(3, 'rotation_started') = 1, 'andere bekommen Start';
  assert pg_temp.n(4, 'rotation_started') = 0, 'U4 hat es ausgeschaltet';
end $$;
set role authenticated;
select pg_temp.as_user(2);
do $$ begin assert (select count(*) from public.notifications) = 1, 'nur eigene Mitteilungen sichtbar'; end $$;
select public.mark_notifications_read();
select pg_temp.as_user(1); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p1'), 'Pizza');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p2'), 'Sushi');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p3'), 'Thai');

-- Frist in 1:50 h: 2-Tage-, 1-Tag- und 2-Stunden-Erinnerung sind fällig, nur die letzte wird geschickt
reset role;
update public.rotations set submit_until = now() + interval '110 minutes';
select private.tick();
do $$ begin
  assert pg_temp.n(4, 'deadline_reminder') = 1, 'U4 fehlt noch: genau eine Erinnerung';
  assert (select title from public.notifications where event = 'deadline_reminder') = '⏰ Noch 2 Stunden', 'Text';
  assert pg_temp.n(1, 'deadline_reminder') + pg_temp.n(2, 'deadline_reminder') = 0, 'wer abgegeben hat, nicht';
  assert (select cardinality(reminders_sent) from public.rotations) = 3, '3 als erledigt markiert';
end $$;
select private.tick();
do $$ begin assert (select count(*) from public.notifications where event = 'deadline_reminder') = 1, 'nicht doppelt'; end $$;

-- Frist vorbei: Rotation startet von selbst. Ohne hinterlegte Adresse (frische Umgebung) geht kein Push raus ...
update public.rotations set submit_until = now() - interval '1 minute';
set client_min_messages = error;  -- hier warnt cron_tick zu Recht
select private.cron_tick();
reset client_min_messages;
do $$ begin
  assert (select status from public.rotations) = 'running', 'startet nach Frist';
  assert pg_temp.n(1, 'rotation_closed') = 1 and pg_temp.n(4, 'rotation_closed') = 0, 'Topf zu (U4 stumm)';
  assert not exists (select 1 from net.calls), 'ohne Adresse kein Aufruf';
end $$;
-- ... mit Adresse genau an dieses Projekt
select vault.create_secret('https://test.supabase.co', 'project_url');
select private.cron_tick();
do $$ begin
  assert (select string_agg(url, ',') from net.calls) = 'https://test.supabase.co/functions/v1/push', 'Edge Function aufgerufen';
  assert (select headers->>'x-push-secret' from net.calls) = private.push_secret(), 'mit Geheimnis';
  assert public.check_push_secret(private.push_secret()) and not public.check_push_secret('falsch'), 'Prüfung';
  assert (select count(*) from cron.job where jobname = 'ritual-tick') = 1, 'Cron-Job angelegt';
end $$;

-- Ziehen: Gezogener bekommt eigenen Text, die anderen den allgemeinen
set role authenticated;
select pg_temp.as_user(1); select public.draw_rotation(pg_temp.v('r'));
reset role;
do $$
declare v_host uuid := (select u.user_id from public.meals m join public.group_members u on u.id = m.host_member_id);
begin
  assert (select count(*) from public.notifications where event = 'drawn') = 3, 'drawn an U1-U3 (U4 stumm)';
  assert (select title from public.notifications where event = 'drawn' and user_id = v_host) like '🎉%', 'Gezogener';
end $$;

-- Tag der Fressung: 3 Stunden vorher eine Erinnerung
update public.meals set reserved_for = now() + interval '2 hours';
select private.tick(); select private.tick();
do $$ begin assert (select count(*) from public.notifications where event = 'meal_day') = 3, 'Tag-Erinnerung einmal'; end $$;

-- Abholen für die Edge Function: nur service_role, jede Mitteilung genau einmal
set role authenticated;
do $$ begin
  perform public.claim_notifications();
  raise exception 'claim darf nicht gehen';
exception when insufficient_privilege then null;
end $$;
set role service_role;
do $$
declare v_all int := (select count(*) from public.notifications where sent_at is null);
begin
  assert (select count(*) from public.claim_notifications(1000)) = v_all and v_all > 0, 'alle abgeholt';
  assert (select count(*) from public.claim_notifications(1000)) = 0, 'nichts doppelt';
end $$;

-- Freunde
reset role;
insert into t select 'code', friend_code from public.profiles where id = pg_temp.u(1);
set role authenticated;
select pg_temp.as_user(5);
select public.add_friend_by_code((select v from t where k = 'code'));
reset role;
do $$ begin assert pg_temp.n(1, 'friend') = 1, 'Anfrage gemeldet'; end $$;
set role authenticated;
select pg_temp.as_user(1); select public.answer_friend(pg_temp.u(5), true);
reset role;
do $$ begin assert pg_temp.n(5, 'friend') = 1, 'Annahme gemeldet'; end $$;
\echo 'ALLE TESTS OK'
