-- Schritt 9: Lücken zu Version 1. Basis: stub_supabase.sql + alle Migrationen (eigene Daten).
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test',
       jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 6) i;
create temp table t (k text primary key, v text);
grant all on t to authenticated;
create function pg_temp.u(i int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.as_user(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pg_temp.u(i)::text, false) $$;
create function pg_temp.v(key text) returns uuid language sql as $$ select v::uuid from t where k = key $$;
create function pg_temp.mem(i int) returns uuid language sql as $$
  select id from public.group_members where user_id = pg_temp.u(i) and group_id = pg_temp.v('g') $$;
create function pg_temp.expect_error(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(needle in sqlerrm) = 0 then raise exception 'falscher Fehler: % (erwartet %)', sqlerrm, needle; end if;
    return;
  end;
  raise exception 'kein Fehler bei: %', sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

set role authenticated;
select pg_temp.as_user(1);
select public.set_my_locale('en');
reset role;
do $$ begin assert (select locale from public.profiles where id = pg_temp.u(1)) = 'en', 'Sprache gesetzt'; end $$;
set role authenticated;
select pg_temp.as_user(2);
do $$ begin assert (select locale from public.profiles where id = pg_temp.u(2)) = 'de', 'Standard Deutsch'; end $$;
select pg_temp.expect_error($$select public.set_my_locale('fr')$$, 'Unbekannte Sprache');
set role anon;
do $$ begin assert public.health() = 'ok', 'health ohne Anmeldung'; end $$;
select 'LOCALE-TESTS OK';
