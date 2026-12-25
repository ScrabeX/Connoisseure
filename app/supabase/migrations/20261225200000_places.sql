-- Schritt 24: Restaurants, Suche und Karte. Orte von der Karte schreibt nur noch der Server (Function „places“), Orte von Hand
-- gehören der Person, die sie anlegt. Dazu Stadtteil und Land, die Seite eines Restaurants und die Bremse für die Suche.

-- 1. Orte
alter table private.places
  add column district text check (char_length(district) <= 120),
  add column country text check (country ~ '^[A-Z]{2}$');
create or replace view public.places with (security_invoker = true) as
  select id, name, address, city, lat, lng, provider, provider_ref, phone, website, opening_hours, district, country from private.places order by id;
select private.let_app_read('private.places'), private.let_app_read('public.places');
drop function public.upsert_place(text, text, text, double precision, double precision, text, text);
drop function public.set_place_contact(uuid, text, text, text);

-- Nur für die Function „places“: legt einen Ort von der Karte an oder frischt ihn auf. p_ref ist die Nummer bei OSM, z. B. node/123.
create function public.save_map_place(p_ref text, p_place jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v private.places := jsonb_populate_record(null::private.places, p_place);
  v_id uuid;
begin
  if (p_ref ~ '^(node|way|relation)/[0-9]+$') is not true then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "ref"}');
  end if;
  insert into private.places as p (provider, provider_ref, name, address, district, city, country, lat, lng, phone, website, opening_hours)
  values ('osm', p_ref, left(btrim(v.name), 160), nullif(left(btrim(v.address), 300), ''), nullif(left(btrim(v.district), 120), ''),
          nullif(left(btrim(v.city), 120), ''), case when v.country ~ '^[A-Z]{2}$' then v.country end, v.lat, v.lng,
          case when char_length(btrim(v.phone)) between 3 and 40 then btrim(v.phone) end,
          case when btrim(v.website) ~* '^https?://' and char_length(btrim(v.website)) <= 500 then btrim(v.website) end,
          nullif(left(btrim(v.opening_hours), 500), ''))
  on conflict (provider, provider_ref) where provider_ref is not null do update
     set name = excluded.name, address = coalesce(excluded.address, p.address), district = coalesce(excluded.district, p.district),
         city = coalesce(excluded.city, p.city), country = coalesce(excluded.country, p.country), lat = coalesce(excluded.lat, p.lat),
         lng = coalesce(excluded.lng, p.lng), phone = coalesce(excluded.phone, p.phone), website = coalesce(excluded.website, p.website),
         opening_hours = coalesce(excluded.opening_hours, p.opening_hours)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.save_map_place(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_map_place(text, jsonb) to service_role;

create function public.create_place(p_name text, p_address text default null, p_city text default null, p_phone text default null, p_website text default null,
  p_lat double precision default null, p_lng double precision default null, p_district text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  -- Dasselbe nochmal gesendet, weil die Antwort nicht ankam: derselbe Ort
  select p.id into v_id from private.place_owners o join private.places p on p.id = o.place_id
   where o.user_id = auth.uid() and (p.name, p.address, p.city) is not distinct from (btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_city), ''))
   limit 1;
  if v_id is null then
    insert into private.places (provider, name, address, district, city, phone, website, lat, lng)
    values ('manual', btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_district), ''), nullif(btrim(p_city), ''),
            nullif(btrim(p_phone), ''), nullif(btrim(p_website), ''), p_lat, p_lng)
    returning id into v_id;
    insert into private.place_owners (place_id, user_id) values (v_id, auth.uid());
  end if;
  return v_id;
end;
$$;
revoke all on function public.create_place(text, text, text, text, text, double precision, double precision, text) from public, anon;
grant execute on function public.create_place(text, text, text, text, text, double precision, double precision, text) to authenticated, service_role;

-- 2. Punkt der Heimatstadt, danach sortiert die Suche. Die App setzt ihn zusammen mit home_city.
alter table public.profile_private add column home_lat double precision check (home_lat between -90 and 90),
  add column home_lng double precision check (home_lng between -180 and 180),
  add constraint profile_private_home_check check ((home_lat is null) = (home_lng is null));
select private.let_app_read('public.profile_private');
grant update (home_lat, home_lng) on public.profile_private to authenticated;

-- Die Function „places“ ruft das zuerst auf, mit der Anmeldung der Person: zählt für die Bremse (60 je Minute, 100 Mal auswählen am
-- Tag) und gibt bei „search“ die Orte dazu, die diese Person ohnehin sieht. Zu Orten, die sie nicht sieht, sagt es nichts.
create function public.place_request(p_action text, p_q text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if (p_action in ('search', 'pick', 'locate', 'city')) is not true then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "action"}');
  end if;
  if private.too_many('places', 60, '1 minute') or p_action = 'pick' and private.too_many('place_pick', 100, '1 day') then
    return '{"state": "slow_down"}';
  end if;
  insert into private.attempts (user_id, kind) select auth.uid(), 'places' union all select auth.uid(), 'place_pick' where p_action = 'pick';
  if p_action <> 'search' then
    return '{"state": "ok"}';
  end if;
  return (select jsonb_build_object('state', 'ok', 'lat', home_lat, 'lng', home_lng, 'places', (
      select coalesce(jsonb_agg(x), '[]') from (
        select id as place_id, name, address, district, city, lat, lng, provider is distinct from 'osm' as manual from private.places
         where id in (select private.my_places()) and strpos(lower(name), lower(btrim(p_q))) > 0
         order by name, id limit 20) x))
    from public.profile_private where user_id = auth.uid());
end;
$$;
revoke all on function public.place_request(text, text) from public, anon;
grant execute on function public.place_request(text, text) to authenticated, service_role;

-- 3. Alles für die Seite eines Restaurants. Note und Besuche nur aus der angegebenen Gruppe und nur von fertigen Festmahlen.
create function public.place_page(p_group uuid, p_place uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with done as (
    select m.*, r.number as round from public.meals m left join public.rotations r on r.id = m.rotation_id
     where m.group_id = p_group and private.is_member(p_group) and m.place_id = p_place and m.status = 'completed'
  ), notes as (
    select x.*, private.score(x.food, x.service, x.ambience, x.value, d.weights) as score from done d join public.ratings x on x.meal_id = d.id
  )
  select jsonb_build_object('id', p.id, 'name', p.name, 'address', p.address, 'district', p.district, 'city', p.city, 'country', p.country,
           'lat', p.lat, 'lng', p.lng, 'manual', p.provider is distinct from 'osm', 'phone', p.phone, 'website', p.website, 'opening_hours', p.opening_hours,
           'saved', s.id is not null, 'note', s.note)
      || (select jsonb_build_object('score', round(avg(score), 2), 'ratings', count(*), 'scores', case when count(*) > 0 then
            jsonb_build_array(round(avg(food), 2), round(avg(service), 2), round(avg(ambience), 2), round(avg(value), 2)) end) from notes)
      || jsonb_build_object('visits', (select coalesce(jsonb_agg(jsonb_build_object(
           'meal_id', d.id, 'number', d.number, 'round', d.round, 'day', private.local_day(d.group_id, d.started_at), 'host', private.member_name(d.host_member_id),
           'score', (select round(avg(score), 2) from notes where meal_id = d.id),
           'quote', (select jsonb_build_object('text', comment, 'by', private.member_name(member_id)) from notes where meal_id = d.id order by score desc, rated_at, id limit 1),
           'photos', (select coalesce(jsonb_agg(f), '[]') from (select path, thumb_path from public.photos where meal_id = d.id order by created_at, id limit 3) f))
           order by d.started_at desc, d.id), '[]') from done d))
    from private.places p left join public.saved_places s on s.place_id = p.id and s.user_id = auth.uid()
   where p.id = p_place and private.can_use_place(p.id)
$$;
revoke all on function public.place_page(uuid, uuid) from public, anon;
grant execute on function public.place_page(uuid, uuid) to authenticated, service_role;

-- 4. Liste, Karte und Top 3 der Gruppe aus einer Abfrage, und der Stadtteil auf der Karte im Feed. Neue Spalten in der Antwort gehen
--    nur mit neu anlegen.
do $$
declare
  v_scores text := pg_get_functiondef('public.group_place_scores(uuid, uuid)'::regprocedure);
  v_feed text := pg_get_functiondef('public.feed(timestamptz, uuid, integer, uuid)'::regprocedure);
begin
  drop function public.group_place_scores(uuid, uuid);
  drop function public.feed(timestamptz, uuid, integer, uuid);
  execute replace(replace(replace(v_scores, 'last_visit timestamp with time zone)', 'last_visit timestamp with time zone, district text, city text, lat double precision, lng double precision)'),
    'max(r.completed_at)', 'max(r.completed_at), p.district, p.city, p.lat, p.lng'), 'group by r.place_id, p.name', 'group by r.place_id, p.id');
  execute replace(replace(v_feed, 'place_city text,', 'place_city text, place_district text,'), 'pl.city,', 'pl.city, pl.district,');
end $$;
revoke all on function public.group_place_scores(uuid, uuid), public.feed(timestamptz, uuid, integer, uuid) from public, anon;
grant execute on function public.group_place_scores(uuid, uuid), public.feed(timestamptz, uuid, integer, uuid) to authenticated, service_role;
