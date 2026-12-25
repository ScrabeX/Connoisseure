-- Gemeinsames für die Tests, einbinden mit \ir helpers.sql: sechs Personen U1 bis U6, ein Merkzettel t und kurze Helfer.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test', jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 6) i;
update public.profile_private set setup_done_at = now();  -- Profil angelegt, wie nach finish_setup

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

-- Restaurants für Tests: mit Provider 'osm' so, wie die Function „places“ sie anlegt, sonst von Hand
create function pg_temp.place(p_name text, p_address text default null, p_city text default null, p_lat double precision default null, p_lng double precision default null,
  p_provider text default 'manual', p_provider_ref text default null) returns uuid language sql security definer as $$
  select case p_provider when 'osm' then public.save_map_place(p_provider_ref, jsonb_build_object('name', p_name, 'address', p_address, 'city', p_city, 'lat', p_lat, 'lng', p_lng))
              else public.create_place(p_name, p_address, p_city, p_lat => p_lat, p_lng => p_lng) end $$;

-- Erwartet einen Fehler. Unsere eigenen haben einen Schlüssel (private.fail), der muss genau stimmen, und wenn data dabeisteht,
-- auch die Werte. Bei Fehlern von Postgres selbst (Rechte, check) reicht ein Stück der Meldung.
create function pg_temp.expect_error(sql text, expected text, data jsonb default null) returns void language plpgsql as $$
declare
  v_state text;
  v_text text;
  v_key text;
  v_data text;
begin
  -- „immediate“: was erst beim Speichern geprüft wird, gleich prüfen
  begin execute sql; set constraints all immediate; exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_text = message_text, v_key = pg_exception_hint, v_data = pg_exception_detail;
    if v_state = 'P0001' and v_key = expected and (data is null or v_data::jsonb = data) then return; end if;
    if v_state <> 'P0001' and position(expected in v_text) > 0 then return; end if;
    raise exception 'falscher Fehler: % (% %), erwartet % %', v_text, v_key, v_data, expected, data;
  end;
  raise exception 'kein Fehler bei: %', sql;
end $$;
