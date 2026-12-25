-- Sprache je Person und health(). Basis: stub_supabase.sql + alle Migrationen.
\ir helpers.sql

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
\echo 'ALLE TESTS OK'
