-- Schritt 7b: Jede Minute private.tick() per pg_cron; gibt es neue Mitteilungen, stößt pg_net die
-- Edge Function "push" an. Das Geheimnis für den Aufruf liegt nur im Vault (push_cron_secret);
-- die Function prüft es per check_push_secret, es verlässt die Datenbank also nur im Header.
-- (lokal in den Tests gibt es beide nicht; dort ersetzt tests/stub_supabase.sql sie)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end;
$$;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_cron_secret');
  end if;
end;
$$;

create function private.push_secret()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'
$$;
revoke all on function private.push_secret() from public, anon, authenticated;

create function public.check_push_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_secret is not null and p_secret = private.push_secret()
$$;
revoke all on function public.check_push_secret(text) from public, anon, authenticated;
grant execute on function public.check_push_secret(text) to service_role;

create function private.cron_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.tick() > 0 then
    perform net.http_post(
      url := 'https://mdkgrmtobdjxtvatuirw.supabase.co/functions/v1/push',
      body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', private.push_secret()),
      timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.cron_tick() from public, anon, authenticated;

select cron.schedule('ritual-tick', '* * * * *', 'select private.cron_tick()');
