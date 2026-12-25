-- Große Testgruppe für Messungen: 10 Leute, 50 fertige Runden mit je 10 Festmahlen (500 Festmahle, 5.000 Noten, 1.500 Fotos),
-- dazu eine laufende Runde mit verdeckten Losen und einem ausgelosten Festmahl. Nur für lokale Datenbanken, nie live.
-- Danach steht in t: last = Gruppe, last_r = eine fertige Runde, last_m = ein Festmahl daraus. Anmelden als last1@test bis last10@test.
create temp table if not exists t (k text primary key, v text);
insert into auth.users (id, email, raw_user_meta_data)
select gen_random_uuid(), 'last' || i || '@test', jsonb_build_object('display_name', 'Last ' || i) from generate_series(1, 10) i;

do $$
declare
  g uuid := gen_random_uuid();
  m uuid[];
  u uuid[];
begin
  set local session_replication_role = replica;  -- ohne Auslöser und Bescheide
  insert into public.groups (id, name, created_by) values (g, 'Großer Topf', (select id from auth.users where email = 'last1@test'));
  insert into public.group_members (group_id, user_id, role, joined_at)
  select g, id, case email when 'last1@test' then 'admin' else 'member' end, now() - interval '9 years' from auth.users where email like 'last%@test';
  select array_agg(gm.id order by a.email), array_agg(a.id order by a.email) into m, u from public.group_members gm join auth.users a on a.id = gm.user_id where gm.group_id = g;

  create temp table big on commit drop as
  select r, n, gen_random_uuid() as rotation, gen_random_uuid() as entry, gen_random_uuid() as meal, gen_random_uuid() as place,
         now() - make_interval(days => (51 - r) * 60 - n * 6) as at
    from generate_series(1, 51) r, generate_series(1, 10) n;
  update big b set rotation = (select x.rotation from big x where x.r = b.r and x.n = 1);
  insert into private.places (id, name, address, city, district, lat, lng, provider, provider_ref)
  select place, 'Lokal ' || r || '/' || n, 'Straße ' || n, 'Hannover', 'Linden', 52.3 + r * 0.001, 9.7 + n * 0.001, 'osm', 'node/9' || r || '0' || n from big;
  insert into public.rotations (id, group_id, number, status, submit_until, created_by, created_at, started_at, finished_at)
  select rotation, g, r, case when r = 51 then 'running' else 'finished' end, at, m[1], at - interval '7 days', at, case when r < 51 then at + interval '55 days' end from big where n = 1;
  insert into public.rotation_entries (id, rotation_id, member_id, place_id, note, state)
  select entry, rotation, m[n], place, 'Plädoyer ' || r || '/' || n, case when r < 51 then 'done' when n = 1 then 'drawn' else 'pot' end from big;
  insert into public.meals (id, group_id, rotation_id, number, place_id, entry_id, host_member_id, status, reserved_for, created_at, started_at, completed_at, weights)
  select meal, g, rotation, n, place, entry, m[n], case when r < 51 then 'completed' else 'planned' end, case when r < 51 then at else now() + interval '3 days' end, at,
         case when r < 51 then at end, case when r < 51 then at + interval '3 hours' end, case when r < 51 then '{3,1,1,1}'::smallint[] end
    from big where r < 51 or n = 1;
  insert into public.meal_participants (meal_id, member_id) select meal, m[p] from big, generate_series(1, 10) p where r < 51;
  insert into public.ratings (meal_id, member_id, user_id, place_id, food, service, ambience, value, comment, rated_at)
  select meal, m[p], u[p], place, 1 + (r + p) % 5, 1 + (n + p) % 5, 1 + (r * n) % 5, 1 + (r + n + p) % 5, 'Kommentar ' || p, at from big, generate_series(1, 10) p where r < 51;
  insert into public.photos (id, meal_id, member_id, user_id, path, thumb_path, created_at)
  select id, meal, m[p], u[p], 'meals/' || meal || '/' || id || '.jpg', 'meals/' || meal || '/' || id || '_t.jpg', at
    from (select big.*, p, gen_random_uuid() as id from big, generate_series(1, 3) p where r < 51) x;
  insert into t select 'last', g union all select 'last_r', rotation from big where r = 25 and n = 1 union all select 'last_m', meal from big where r = 25 and n = 5;
end $$;
