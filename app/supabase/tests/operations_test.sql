-- Schritt 31: Einstellungen der App, Überwachung, Kennzahlen, Auskunft, Testgruppe. Basis: stub_supabase.sql + alle Migrationen.
\ir round_helpers.sql
update public.profile_private set setup_done_at = now();
insert into vault.secrets (name, secret) values ('project_url', 'https://test') on conflict (name) do nothing;
create function pg_temp.health(expected text, what text) returns void language plpgsql as $$
begin
  set local role anon; perform pg_temp.equal(public.health(), expected, what); reset role;
end $$;

-- app_config: ohne Anmeldung lesbar, ändern geht nur in der Datenbank
do $$ begin
  set local role anon;
  perform pg_temp.equal(public.app_config(), '{"min_version_ios": "0", "min_version_android": "0", "maintenance_de": null, "maintenance_en": null, "terms_version": "entwurf"}', 'Start');
end $$;
select pg_temp.expect_error($$update private.app_config set min_version_ios = '1.2b'$$, 'app_config_min_version_ios_check');
select pg_temp.expect_error($$update private.app_config set maintenance_de = 'Wir sind gleich zurück.'$$, 'app_config_check');
select pg_temp.expect_error($$insert into private.app_config (one) values (false)$$, 'app_config_one_check');

-- health: nennt, was klemmt
select private.cron_tick();
select pg_temp.health('ok', 'alles läuft');
update private.clock set ticked_at = now() - interval '4 minutes';
select pg_temp.health('clock_stopped', 'die Uhr steht');  -- stopped_clock_is_noticed
select private.cron_tick(); select pg_temp.health('ok', 'sie läuft wieder');
-- Eine Runde, an der die Uhr hängen bleibt
select pg_temp.new_round(3);
update public.rotations set submit_until = now() - interval '4 minutes';
select pg_temp.health('round_stuck', 'Frist vorbei, Topf noch offen');
update public.rotations set paused_at = now(), pause_reason = 'admin';
select pg_temp.health('ok', 'pausiert ist in Ordnung');
update public.rotations set paused_until = now() - interval '4 minutes';
select pg_temp.health('round_stuck', 'Pause vorbei');
update public.rotations set paused_at = null, pause_reason = null, paused_until = null, status = 'running';
select pg_temp.health('round_stuck', 'nichts mehr im Topf und trotzdem nicht vorbei');
update public.rotations set submit_until = now() + interval '1 day', status = 'collecting';
select pg_temp.health('ok', 'Runde läuft');
-- Push: niemand holt ihn ab, oder er ging trotz aller Versuche nicht raus
delete from public.notifications;
insert into public.push_devices (user_id, expo_token, platform) values (pg_temp.u(2), 'ExponentPushToken[2]', 'ios');
select private.notify(pg_temp.v('g'), 'nudged', '{}', p_actor => pg_temp.mem(1));
select pg_temp.health('ok', 'gerade erst eingereiht');
update private.push_queue set due_at = now() - interval '6 minutes';
select pg_temp.health('push_stuck', 'liegt schon sechs Minuten');
update private.push_queue set tries = 4;
select public.push_result(array(select notification_id from private.push_queue), false);
select pg_temp.health('push_failed', 'aufgegeben');
update private.clock set push_failed_at = now() - interval '25 hours';
select pg_temp.health('ok', 'einen Tag später');
-- Dateien, die sich nicht löschen lassen
insert into private.file_trash (bucket, path, tries) values ('photos', 'x', 2);
select pg_temp.health('ok', 'zwei Versuche sind normal');
update private.file_trash set tries = 3;
select pg_temp.health('files_stuck', 'drei nicht');
delete from private.file_trash;
-- Jemand probiert Codes durch. Abgebrochene Versuche stehen nicht in der Tabelle, aber die Nummern sind weg.
update private.clock set attempts_at = now() - interval '61 minutes';
select private.cron_tick();
select setval('private.attempts_id_seq', (select last_value + 1001 from private.attempts_id_seq));
update private.clock set attempts_at = now() - interval '61 minutes';
select private.cron_tick();
select pg_temp.health('guessing', 'mehr als tausend Versuche in einer Stunde');
update private.clock set attempts_at = now() - interval '61 minutes';
select private.cron_tick();
select pg_temp.health('guessing', 'steht einen Tag lang da');
update private.clock set guessing_at = now() - interval '25 hours', ticked_at = now() - interval '1 hour';
insert into private.file_trash (bucket, path, tries) values ('photos', 'x', 3);
select pg_temp.health('clock_stopped, files_stuck', 'mehreres zugleich');
delete from private.file_trash; delete from public.groups; delete from public.push_devices;

-- Kennzahlen: G1 isst in zwei Wochen, G2 in einer. Keine Namen.
create temp table g as select * from (values ('00000000-0000-4000-8000-000000000201'::uuid, 'G1'), ('00000000-0000-4000-8000-000000000202'::uuid, 'G2')) x (id, name);
insert into public.groups (id, name) select id, name from g;
insert into public.group_members (id, group_id, display_name) select ('00000000-0000-4000-8000-00000000030' || n)::uuid, id, 'P' || n from g, generate_series(1, 4) n where (n <= 2) = (name = 'G1');
insert into public.meals (group_id, place_id, status, started_at, completed_at, weights)
select g.id, pg_temp.v('p1'), 'completed', d, d, '{1,1,1,1}' from (values ('G1', '2026-11-03 20:00+00'::timestamptz), ('G1', '2026-11-10 20:00+00'), ('G2', '2026-11-11 20:00+00')) x (name, d) join g using (name);
insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
select m.id, gm.id, m.place_id, 4, 4, 4, 4, 'x' from public.meals m join public.group_members gm on gm.group_id = m.group_id;
insert into public.rotations (group_id, number, status, submit_until, finished_at) select id, 1, 'finished', '2026-11-01', '2026-11-10 21:00+00' from g where name = 'G1';
do $$ begin
  perform pg_temp.equal((select string_agg(format('%s: %s aktiv, %s wieder, %s Runden, %s Festmahle, %s', week, active_groups, returning_groups, finished_rounds, feasts, ratings_per_feast), E'\n' order by week) from private.kpi_week),
    E'2026-11-02: 1 aktiv, 0 wieder, 0 Runden, 1 Festmahle, 2.0\n2026-11-09: 2 aktiv, 1 wieder, 1 Runden, 2 Festmahle, 2.0', 'Kennzahlen');
end $$;

-- Auskunft: alles, was zu U2 gehört, und nichts über den Empfang anderer
delete from public.groups; delete from public.notifications;
select pg_temp.new_round(3);
select pg_temp.lots(2);
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values (pg_temp.u(1), pg_temp.u(2), pg_temp.u(2), 'accepted', now());
insert into public.saved_places (user_id, place_id, note) values (pg_temp.u(2), pg_temp.v('p2'), 'unbedingt hin');
insert into public.push_devices (user_id, expo_token, platform) values (pg_temp.u(2), 'ExponentPushToken[2]', 'ios');
insert into storage.objects (bucket_id, name, owner_id) values ('avatars', pg_temp.u(2) || '/a.jpg', pg_temp.u(2)::text), ('avatars', pg_temp.u(3) || '/b.jpg', pg_temp.u(3)::text);
delete from public.notifications;
select pg_temp.act(2, $$poke_missing(pg_temp.v('r'))$$);
do $$
declare v jsonb := private.export_user(pg_temp.u(2));
begin
  perform pg_temp.equal((select string_agg(key, ', ' order by key) from jsonb_each(v)),
    'auth.users, private.attempts.user_id, public.friendships.requested_by, public.friendships.user_b, public.group_members.user_id, public.pokes.from_member, public.profile_private.user_id, public.profiles.id, public.push_devices.user_id, public.rotation_entries.member_id, public.saved_places.user_id, storage.objects', 'was es gibt');
  assert v #>> '{public.saved_places.user_id,0,note}' = 'unbedingt hin' and v #>> '{storage.objects,0}' = 'avatars/' || pg_temp.u(2) || '/a.jpg' and jsonb_array_length(v -> 'storage.objects') = 1, 'Inhalt';
  assert private.export_user(gen_random_uuid()) = '{}', 'unbekanntes Konto';
end $$;
select pg_temp.as_user(1); set role authenticated;
select pg_temp.expect_error($$select private.export_user(pg_temp.u(2))$$, 'permission denied');
select pg_temp.expect_error($$select * from private.kpi_week$$, 'permission denied');
reset role;

-- Die Testgruppe lässt sich einspielen, zweimal hintereinander, und die Codes stehen nirgends im Repo
delete from public.groups;
\ir ../seed/testgruppe.sql
\ir ../seed/testgruppe.sql
do $$ begin
  perform pg_temp.equal((select count(*) from public.group_invites where claims_member_id is not null and private.invite_open(group_invites)), 7::bigint, 'sieben Plätze');
  assert (select count(*) from public.meals where status = 'completed') >= 10, 'mit Geschichte';
end $$;
select private.cron_tick(); select pg_temp.health('ok', 'auch damit läuft alles');

select 'ALLE TESTS OK';
