-- Nächtliches Aufräumen. Basis: stub_supabase.sql + alle Migrationen (eigene Daten).
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'u1@test');

-- Der Cron-Job läuft einmal nachts und räumt auf: Protokolle nach 7 Tagen, Mitteilungen nach 90
insert into cron.job_run_details (command, start_time) values
  ('alt', now() - interval '7 days 1 minute'), ('neu', now() - interval '6 days');
insert into public.notifications (user_id, event, title, body, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'friend', 'alt', '', now() - interval '90 days 1 minute'),
  ('00000000-0000-0000-0000-000000000001', 'friend', 'neu', '', now() - interval '89 days');
do $$ begin
  execute (select command from cron.job where jobname = 'daily-cleanup' and schedule = '17 3 * * *');
  assert (select string_agg(command, ',') from cron.job_run_details) = 'neu', 'Protokolle nach 7 Tagen weg';
  assert (select string_agg(title, ',') from public.notifications) = 'neu', 'Mitteilungen nach 90 Tagen weg';
end $$;
do $$ begin raise exception 'Absichtlich kaputt: Beweis, dass der Pull Request rot wird'; end $$;
\echo 'ALLE TESTS OK'
