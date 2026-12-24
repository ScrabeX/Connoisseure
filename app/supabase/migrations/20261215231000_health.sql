-- Gesundheits-Check für die Überwachung (GitHub Actions ruft ihn ohne Anmeldung auf).
-- SECURITY INVOKER und ohne Datenzugriff: sagt nur, dass die Datenbank antwortet.
create function public.health()
returns text
language sql
stable
set search_path = ''
as $$ select 'ok'::text $$;

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated, service_role;
