-- Zieht die Historie der Web-App in die native App um, einmal und in einem Stück: Stimmt am Ende etwas nicht, bleibt alles, wie es war.
-- Ablauf: README, Abschnitt „Umzug der alten Historie“.
create function pg_temp.place_key(x jsonb) returns text language sql as $$
  select lower(regexp_replace(btrim(x ->> 'restaurant_name'), '\s+', ' ', 'g')) || '|' || lower(btrim(x ->> 'place')) $$;

create function pg_temp.import_legacy(d jsonb, p_group_name text) returns jsonb language plpgsql as $import$
declare
  v_group uuid;
  v jsonb;
begin
  if exists (select 1 from public.group_members where legacy_member_id in (select (x ->> 'id')::uuid from jsonb_array_elements(d -> 'members') x)) then
    raise exception using errcode = '22000', message = 'Diese Gruppe ist schon umgezogen.';
  elsif jsonb_path_exists(d, '$.meals[*] ? (@.status != "completed" && @.status != "cancelled")') or jsonb_path_exists(d, '$.rotation_entries[*] ? (@.state == "drawn" || @.state == "replace")') then
    raise exception using errcode = '22000', message = 'Ein Festmahl ist noch offen. Schließt es erst ab.';
  end if;

  -- Restaurants: gleicher Name und gleiche Adresse sind dasselbe. Mit OpenStreetMap-Nummer ist es derselbe Ort, den auch die Suche findet.
  create temp table old_places on commit drop as
    with named as (
      select pg_temp.place_key(x) as key,
             btrim(x ->> 'restaurant_name') as name, btrim(x ->> 'place') as place, src.rank, x.pos,
             coalesce((x ->> 'latitude')::float8, substring(x ->> 'maps_url' from '[?&]mlat=(-?[0-9.]+)')::float8) as lat,
             coalesce((x ->> 'longitude')::float8, substring(x ->> 'maps_url' from '[?&]mlon=(-?[0-9.]+)')::float8) as lng
        from (values (1, 'meals'), (2, 'rotation_entries'), (3, 'saved_restaurants')) src (rank, list), jsonb_array_elements(coalesce(nullif(d -> src.list, 'null'), '[]')) with ordinality x (x, pos)
    ), one as (
      select key, (array_agg(name order by rank, pos))[1] as name, (array_agg(place order by rank, pos))[1] as place,
             (array_agg(lat order by rank, pos) filter (where lat is not null and lng is not null))[1] as lat, (array_agg(lng order by rank, pos) filter (where lat is not null and lng is not null))[1] as lng
        from named group by key
    )
    select one.*, c.x as contact, null::uuid as id, null::jsonb as place_json from one
      left join lateral (select x from jsonb_array_elements(coalesce(nullif(d -> 'restaurant_contacts', 'null'), '[]')) x where x ->> 'place_key' = one.key limit 1) c on true;
  -- Alte Adressen stehen in einer Zeile: „Straße 1, 30167 Stadt, Land“ oder „Name, [1,] Straße, Stadtteil, Bezirk, Stadt, Region …, Land“.
  -- Was in keine der beiden Formen passt, bleibt ganz als Adresse stehen.
  update old_places o set place_json = jsonb_strip_nulls(jsonb_build_object('name', o.name, 'lat', o.lat, 'lng', o.lng, 'phone', o.contact ->> 'phone', 'website', o.contact ->> 'website',
      'opening_hours', o.contact ->> 'opening_hours', 'country', case when o.place like '%, Deutschland' then 'DE' end)
    || case when o.place ~ '^.+, \d{5} [^,]+' then jsonb_build_object('address', substring(o.place from '^(.+?), \d{5} '), 'city', substring(o.place from ', \d{5} ([^,]+)'))
            when p.parts[1] = o.name and p.region > 4 + p.n then jsonb_build_object('address', concat_ws(' ', p.parts[2 + p.n], case when p.n = 1 then p.parts[2] end),
              'district', p.parts[3 + p.n], 'city', p.parts[p.region - 1])
            else jsonb_build_object('address', o.place) end)
    from (select key, string_to_array(place, ', ') as parts, case when split_part(place, ', ', 2) ~ '^\d+\s?[a-z]?$' then 1 else 0 end as n,
                 (select min(i) from unnest(string_to_array(place, ', ')) with ordinality u (part, i) where part ~ '^(Region|Landkreis) ') as region from old_places) p where p.key = o.key;
  update old_places set id = public.save_map_place(contact ->> 'osm_ref', place_json) where contact ->> 'osm_ref' ~ '^(node|way|relation)/[0-9]+$';
  update old_places set id = gen_random_uuid() where id is null;
  insert into private.places (id, provider, name, address, district, city, country, lat, lng, phone, website, opening_hours)
  select o.id, 'manual', r.name, r.address, r.district, r.city, r.country, r.lat, r.lng, r.phone, r.website, r.opening_hours
    from old_places o, jsonb_populate_record(null::private.places, o.place_json) r where not exists (select 1 from private.places p where p.id = o.id);

  -- Gruppe und Mitglieder, noch ohne Konto. Personen, Festmahle, Runden und Lose behalten ihre alte Nummer.
  insert into public.groups (name, created_at) select p_group_name, min((x ->> 'created_at')::timestamptz) from jsonb_array_elements(d -> 'members') x returning id into v_group;
  insert into public.group_members (id, legacy_member_id, group_id, display_name, role, status, joined_at, left_at)
  select (x ->> 'id')::uuid, (x ->> 'id')::uuid, v_group, case when (x ->> 'is_active')::boolean then btrim(x ->> 'display_name') else 'Gelöschter User' end,
         case when (x ->> 'can_draw')::boolean and (x ->> 'is_active')::boolean then 'admin' else 'member' end,
         case when (x ->> 'is_active')::boolean then 'active' else 'left' end, (x ->> 'created_at')::timestamptz, case when not (x ->> 'is_active')::boolean then now() end
    from jsonb_array_elements(d -> 'members') x;

  insert into public.rotations (id, group_id, number, status, submit_until, created_at, started_at, finished_at, paused_at, pause_reason)
  select (x ->> 'id')::uuid, v_group, (x ->> 'number')::integer, x ->> 'status', coalesce((x ->> 'submit_until')::timestamptz, now() + interval '7 days'), (x ->> 'created_at')::timestamptz,
         (x ->> 'started_at')::timestamptz, (x ->> 'finished_at')::timestamptz, case when p.paused then now() end, case when p.paused then 'admin' end
    from jsonb_array_elements(d -> 'rotations') x, lateral (select (x ->> 'paused')::boolean and x ->> 'status' <> 'finished' as paused) p;
  -- Zwei gleiche Vorschläge in einer Runde gibt es hier nicht mehr: Der jüngere fällt heraus. Auch, was jemand beim Gehen im Topf ließ.
  -- „late“ heißt in der Web-App: setzt bei der nächsten Auslosung aus.
  insert into public.rotation_entries (id, rotation_id, member_id, place_id, note, state, sits_out_next, submitted_at, updated_at)
  select (x ->> 'id')::uuid, (x ->> 'rotation_id')::uuid, (x ->> 'member_id')::uuid, o.id, coalesce(nullif(btrim(x ->> 'note'), ''), '–'),
         case when x ->> 'state' = 'pot' and g.status = 'left' then 'dropped'
              when x ->> 'state' = 'pot' and row_number() over (partition by x ->> 'rotation_id', o.id order by (x ->> 'state' = 'dropped' or g.status = 'left'), (x ->> 'state' = 'pot'), (x ->> 'submitted_at')::timestamptz) > 1
              then 'dropped' else x ->> 'state' end,
         coalesce((x ->> 'away')::boolean, false) or coalesce((x ->> 'late')::boolean, false), (x ->> 'submitted_at')::timestamptz, (x ->> 'submitted_at')::timestamptz
    from jsonb_array_elements(d -> 'rotation_entries') x join old_places o on o.key = pg_temp.place_key(x) join public.group_members g on g.id = (x ->> 'member_id')::uuid;

  insert into public.ticket_uses (rotation_id, member_id, reason, used_at)
  select (x ->> 'rotation_id')::uuid, (x ->> 'member_id')::uuid, case when (x ->> 'late')::boolean then 'late' else 'change' end, (x ->> 'ticket_used_at')::timestamptz
    from jsonb_array_elements(d -> 'rotation_entries') x where x ->> 'ticket_used_at' is not null;

  insert into public.meals (id, group_id, rotation_id, number, entry_id, place_id, host_member_id, status, reserved_for, created_at, confirmed_at, started_at, completed_at, weights)
  select (x ->> 'id')::uuid, v_group, e.rotation_id, case when e.id is not null then row_number() over (partition by e.rotation_id order by (x ->> 'started_at')::timestamptz) end, e.id, o.id,
         case when not (x ->> 'is_neutral')::boolean then (x ->> 'creator_member_id')::uuid end, 'completed', (x ->> 'started_at')::timestamptz, (x ->> 'created_at')::timestamptz,
         (x ->> 'confirmed_at')::timestamptz, (x ->> 'started_at')::timestamptz, (x ->> 'completed_at')::timestamptz, '{3,1,1,1}'
    from jsonb_array_elements(d -> 'meals') x join old_places o on o.key = pg_temp.place_key(x)
    left join (select (y ->> 'meal_id')::uuid as meal_id, r.id, r.rotation_id from jsonb_array_elements(d -> 'rotation_entries') y join public.rotation_entries r on r.id = (y ->> 'id')::uuid) e on e.meal_id = (x ->> 'id')::uuid
   where x ->> 'status' = 'completed';
  insert into public.meal_participants (meal_id, member_id)
  select m.id, p.member_id from public.meals m join (select (x ->> 'meal_id')::uuid as meal_id, (x ->> 'member_id')::uuid as member_id from jsonb_array_elements(d -> 'meal_participants') x
    union select (x ->> 'meal_id')::uuid, (x ->> 'member_id')::uuid from jsonb_array_elements(d -> 'ratings') x) p on p.meal_id = m.id where m.group_id = v_group;
  insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment, rated_at, updated_at)
  select m.id, (x ->> 'member_id')::uuid, m.place_id, (x ->> 'food')::numeric, (x ->> 'service')::numeric, (x ->> 'ambience')::numeric, (x ->> 'value_for_money')::numeric,
         coalesce(nullif(btrim(x ->> 'comment'), ''), '–'), (x ->> 'rated_at')::timestamptz, (x ->> 'rated_at')::timestamptz
    from jsonb_array_elements(d -> 'ratings') x join public.meals m on m.id = (x ->> 'meal_id')::uuid;
  insert into private.legacy_saved (member_id, place_id, note, created_at)
  select distinct on (member_id, o.id) g.id, o.id, nullif(btrim(x ->> 'note'), ''), (x ->> 'created_at')::timestamptz
    from jsonb_array_elements(d -> 'saved_restaurants') x join old_places o on o.key = pg_temp.place_key(x)
    join public.group_members g on g.id = (x ->> 'member_id')::uuid and g.status = 'active', lateral (select g.id as member_id) k
   order by member_id, o.id, btrim(x ->> 'note') = '' nulls last, (x ->> 'created_at')::timestamptz;

  -- Ist kein Los mehr übrig, ist die Runde vorbei. Die Web-App merkt das erst, wenn sie jemand öffnet.
  perform private.refresh_rotation(id) from public.rotations where group_id = v_group and status = 'running';

  -- Fotos: erst der Eintrag, dann kopiert die Function die Dateien. Fehlt die alte Vorschau, dient das Bild selbst als Vorschau.
  create temp table old_photos on commit drop as
    select gen_random_uuid() as id, (x ->> 'meal_id')::uuid as meal_id, (x ->> 'member_id')::uuid as member_id, (x ->> 'rated_at')::timestamptz as rated_at, x ->> 'photo_path' as path,
           coalesce((select (f ->> 'thumb')::boolean from jsonb_array_elements(d -> 'photos') f where f ->> 'path' = x ->> 'photo_path'), false) as thumb
      from jsonb_array_elements(d -> 'ratings') x where x ->> 'photo_path' is not null;
  insert into public.photos (id, meal_id, member_id, path, thumb_path, created_at)
  select id, meal_id, member_id, format('meals/%s/%s.jpg', meal_id, id), format('meals/%s/%s_t.jpg', meal_id, id), rated_at from old_photos;

  -- Je Person ein Code für ihren Platz, einmal nutzbar, 90 Tage gültig
  insert into public.group_invites (group_id, claims_member_id, max_uses, expires_at) select v_group, id, 1, now() + interval '90 days' from public.group_members where group_id = v_group and status = 'active';

  -- Prüfung: Es ist genauso viel da wie vorher, und jede einzelne Bewertung stimmt
  select jsonb_object_agg(what, jsonb_build_array(n_old, n_new)) into v from (values
    ('Mitglieder', jsonb_array_length(d -> 'members'), (select count(*) from public.group_members where group_id = v_group)),
    ('Runden', jsonb_array_length(d -> 'rotations'), (select count(*) from public.rotations where group_id = v_group)),
    ('Lose', jsonb_array_length(d -> 'rotation_entries'), (select count(*) from public.rotation_entries e join public.rotations r on r.id = e.rotation_id where r.group_id = v_group)),
    ('Festmahle', (select count(*) from jsonb_array_elements(d -> 'meals') x where x ->> 'status' = 'completed'), (select count(*) from public.meals where group_id = v_group)),
    ('Bewertungen', jsonb_array_length(d -> 'ratings'), (select count(*) from public.ratings r join public.meals m on m.id = r.meal_id join jsonb_array_elements(d -> 'ratings') x
        on (x ->> 'meal_id')::uuid = m.id and (x ->> 'member_id')::uuid = r.member_id and (x ->> 'rated_at')::timestamptz = r.rated_at and coalesce(nullif(btrim(x ->> 'comment'), ''), '–') = r.comment
       and round(((x ->> 'food')::numeric * 3 + (x ->> 'service')::numeric + (x ->> 'ambience')::numeric + (x ->> 'value_for_money')::numeric) / 6, 6) = round(private.score(r.food, r.service, r.ambience, r.value, m.weights), 6)
       where m.group_id = v_group)),
    ('Fotos', (select count(*) from jsonb_array_elements(d -> 'ratings') x where x ->> 'photo_path' is not null), (select count(*) from public.photos p join public.meals m on m.id = p.meal_id where m.group_id = v_group)),
    ('Merklisten', (select count(distinct (x ->> 'member_id', o.id)) from jsonb_array_elements(d -> 'saved_restaurants') x join old_places o on o.key = pg_temp.place_key(x)
        where exists (select 1 from public.group_members g where g.id = (x ->> 'member_id')::uuid and g.status = 'active')),
      (select count(*) from private.legacy_saved s join public.group_members g on g.id = s.member_id where g.group_id = v_group))) c (what, n_old, n_new);
  if exists (select 1 from jsonb_each(v) where value -> 0 <> value -> 1) then
    raise exception using errcode = '22000', message = 'Nicht alles ist angekommen: ' || v;
  end if;

  return jsonb_build_object('group_id', v_group, 'counts', v,
    'codes', (select jsonb_agg(jsonb_build_object('name', g.display_name, 'code', i.code) order by g.joined_at) from public.group_invites i join public.group_members g on g.id = i.claims_member_id where i.group_id = v_group),
    -- Früher zählte die Note der Person nicht, die das Restaurant vorgeschlagen hatte. Jetzt zählen alle.
    'scores', (select jsonb_agg(jsonb_build_object('place', p.name, 'old', s.old, 'new', s.new) order by m.started_at) from public.meals m join private.places p on p.id = m.place_id,
      lateral (select round(avg(private.score(r.food, r.service, r.ambience, r.value, m.weights)), 2) as new,
                      round(avg(private.score(r.food, r.service, r.ambience, r.value, m.weights)) filter (where r.member_id is distinct from m.host_member_id), 2) as old from public.ratings r where r.meal_id = m.id) s
      where m.group_id = v_group),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('from', case when k.t and o.thumb then regexp_replace(o.path, '\.jpg$', '-thumb.jpg') else o.path end, 'to', case when k.t then p.thumb_path else p.path end)), '[]')
      from old_photos o join public.photos p using (id), (values (false), (true)) k (t)));
end $import$;
