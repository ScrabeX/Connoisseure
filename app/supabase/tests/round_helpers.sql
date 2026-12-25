-- Werkzeug für Tests rund um eine Runde, wird mit \ir geladen: act, refused, new_round, lots, draw, later, tick, sent
\ir helpers.sql

-- act(2, 'leave_group(…)'): U2 ruft die Funktion auf, mit den Rechten der App. refused: und bekommt genau diesen Schlüssel.
create function pg_temp.act(i int, call text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  execute 'select public.' || call into v;
  reset role; return v;
end $$;
create function pg_temp.refused(i int, call text, key text, data jsonb default null) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(i); set local role authenticated;
  perform pg_temp.expect_error('select public.' || call, key, data);
  reset role;
end $$;
-- Neue Gruppe mit U1 (Admin) bis U<n> und einer offenen Runde: v('g'), v('r')
create function pg_temp.new_round(n int, without_account int default 0, mode text default 'spontaneous') returns void language plpgsql as $$
begin
  delete from public.notifications; delete from private.attempts; delete from t where k in ('g', 'r', 'm');
  with g as (insert into public.groups (name, created_by, scheduling, min_participants) values ('Hängt nie', pg_temp.u(1), mode, 2) returning id)
  insert into t select 'g', id from g;
  insert into public.group_members (group_id, user_id, role, joined_at)
  select pg_temp.v('g'), pg_temp.u(i), case i when 1 then 'admin' else 'member' end, now() - make_interval(days => 9 - i) from generate_series(1, n) i;
  insert into public.group_members (group_id, display_name) select pg_temp.v('g'), 'Ohne ' || i from generate_series(1, without_account) i;
  insert into t values ('r', pg_temp.act(1, $c$start_rotation(pg_temp.v('g'))$c$));
end $$;
create function pg_temp.lots(variadic who int[]) returns void language sql as $$
  select pg_temp.act(i, format('submit_entry(pg_temp.v(''r''), pg_temp.v(''p%s''), ''Los'')', i)) from unnest(who) i $$;
create function pg_temp.lot(i int) returns uuid language sql security definer as $$
  select id from public.rotation_entries where rotation_id = pg_temp.v('r') and member_id = pg_temp.mem(i) $$;
-- U<i> wird ausgelost: Alle anderen setzen einmal aus. v('m') ist das Festmahl.
create function pg_temp.draw(i int) returns void language plpgsql as $$
begin
  update public.rotation_entries set sits_out_next = id <> pg_temp.lot(i) where rotation_id = pg_temp.v('r') and state = 'pot';
  delete from t where k = 'm'; insert into t values ('m', pg_temp.act(1, $c$draw_rotation(pg_temp.v('r'))$c$));
  delete from public.notifications;
end $$;
-- Die Zeit vergeht: Alles in dieser Runde liegt um p_by weiter zurück
create function pg_temp.later(p_by interval) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.rotations set submit_until = submit_until - p_by, paused_at = paused_at - p_by, paused_until = paused_until - p_by where id = pg_temp.v('r');
  update public.meal_dates set starts_at = starts_at - p_by where rotation_id = pg_temp.v('r');
  update public.meals set reserved_for = reserved_for - p_by, started_at = started_at - p_by where group_id = pg_temp.v('g');
  set local session_replication_role = origin;
end $$;
-- Eine Minute der Uhr. Sie ist niemand, also bekommen auch wirklich alle Bescheid.
create function pg_temp.tick() returns void language sql as $$
  select set_config('request.jwt.claim.sub', '', false); select private.tick() $$;
-- sent('drawn') = '123: Titel / Text' heißt: U1, U2 und U3 haben das seit dem letzten Nachsehen bekommen
create function pg_temp.sent(p_event text) returns text language sql as $$
  with n as (delete from public.notifications where event = p_event returning *)
  select string_agg(x.who || ': ' || x.title || ' / ' || x.body, E'\n' order by x.who)
    from (select string_agg(right(user_id::text, 1), '' order by user_id) as who, title, body from n group by title, body) x $$;
create function pg_temp.equal(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception '%: % statt %', what, got, want; end if;
end $$;
create function pg_temp.r() returns public.rotations language sql as $$ select r from public.rotations r where id = pg_temp.v('r') $$;
create function pg_temp.m() returns public.meals language sql as $$ select m from public.meals m where id = pg_temp.v('m') $$;
create function pg_temp.near(a timestamptz, b timestamptz, what text) returns void language plpgsql as $$
begin
  if a is null or abs(extract(epoch from a - b)) > 5 then raise exception '%: % statt %', what, a, b; end if;
end $$;

select pg_temp.as_user(1);
insert into t select 'p' || i, pg_temp.place('Ort ' || i, null, null, null, null, 'osm', 'node/' || i) from generate_series(1, 6) i;
-- add_meal_photo und add_solo_photo so, wie die App es macht: Erst lädt U<i> die beiden Dateien hoch, die im Aufruf stehen.
-- Danach sind sie wieder weg, damit ein Test, der Dateien zählt, nur seine eigenen findet.
create function pg_temp.with_files(i int, p_call text) returns text language plpgsql as $$
declare
  v_new uuid[];
  v text;
begin
  with x as (insert into storage.objects (bucket_id, name, owner_id)
             select 'photos', m[1], pg_temp.u(i)::text from regexp_matches(p_call, '((?:meals|solo)/[^'']+)', 'g') m
              where not exists (select 1 from storage.objects o where o.name = m[1]) returning id)
  select array_agg(id) into v_new from x;
  v := pg_temp.act(i, p_call);
  delete from storage.objects where id = any (v_new);
  return v;
end $$;
