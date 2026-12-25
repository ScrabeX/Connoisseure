-- Gemeinsames für die Tests, einbinden mit \ir helpers.sql: sechs Personen U1 bis U6, ein Merkzettel t und kurze Helfer.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test', jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 6) i;

-- Merkzettel: insert into t values ('g', ...), danach v('g') als uuid oder s('g') als Text
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;
create function pg_temp.v(key text) returns uuid language sql as $$ select v::uuid from t where k = key $$;
create function pg_temp.s(key text) returns text language sql as $$ select v from t where k = key $$;

-- u(2) ist die id von U2, as_user(2) meldet U2 an, mem(2) ist U2 als Mitglied der Gruppe v('g')
create function pg_temp.u(i int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.as_user(i int) returns void language sql as $$ select set_config('request.jwt.claim.sub', pg_temp.u(i)::text, false) $$;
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
