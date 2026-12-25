-- Schritt 19: Festmahl und Bewertung. Eine Bewertung ist endgültig, fertige Noten behalten ihre Gewichte, Fotos gehören zum
-- Festmahl statt zur Bewertung (Cerell, 25.12.), und die Grenzwerte sind die aus dem Design.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

-- 1. Grenzwerte

alter table public.profiles drop constraint profiles_display_name_check,
  add constraint profiles_display_name_check check (char_length(btrim(display_name)) between 1 and 30);
alter table public.group_members drop constraint group_members_display_name_check,
  add constraint group_members_display_name_check check (char_length(btrim(display_name)) between 1 and 30);
alter table public.saved_places drop constraint saved_places_note_check,
  add constraint saved_places_note_check check (char_length(note) <= 140);
alter table public.group_invites drop constraint group_invites_max_uses_check,
  add constraint group_invites_max_uses_check check (max_uses between 1 and 99);
alter table public.groups drop constraint groups_default_deadline_days_check, drop constraint groups_weight_food_check,
  drop constraint groups_weight_service_check, drop constraint groups_weight_ambience_check, drop constraint groups_weight_value_check,
  add constraint groups_default_deadline_days_check check (default_deadline_days between 1 and 30),
  add constraint groups_reminder_offsets_check check (reminder_offsets <@
    array['3 days', '2 days', '1 day', '6 hours', '2 hours', '1 hour', '30 minutes']::interval[]),
  add constraint groups_weights_check check (weight_food between 0 and 5 and weight_service between 0 and 5
    and weight_ambience between 0 and 5 and weight_value between 0 and 5
    and weight_food + weight_service + weight_ambience + weight_value > 0);
alter table public.ratings drop constraint ratings_food_check, drop constraint ratings_service_check,
  drop constraint ratings_ambience_check, drop constraint ratings_value_check, drop constraint ratings_comment_check,
  add constraint ratings_food_check check (food between 0.5 and 5 and food * 2 = trunc(food * 2)),
  add constraint ratings_service_check check (service between 0.5 and 5 and service * 2 = trunc(service * 2)),
  add constraint ratings_ambience_check check (ambience between 0.5 and 5 and ambience * 2 = trunc(ambience * 2)),
  add constraint ratings_value_check check (value between 0.5 and 5 and value * 2 = trunc(value * 2)),
  add constraint ratings_comment_check check (char_length(btrim(comment)) between 1 and 500);

select pg_temp.patch('private.handle_new_user()', $$nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), '')$$,
                     $$nullif(btrim(left(btrim(new.raw_user_meta_data ->> 'display_name'), 30)), '')$$);
select pg_temp.patch('public.create_invite(uuid, integer, integer, uuid)', 'p_valid_days integer DEFAULT 14', 'p_valid_days integer DEFAULT 7');

-- 2. Noten. Beim Abschluss merkt sich das Festmahl die Gewichte, danach ändert keine neue Regel mehr eine alte Note.

alter table public.meals add column weights smallint[];  -- Essen, Service, Ambiente, Preis
update public.meals m set weights = array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value]
  from public.groups g where g.id = m.group_id and m.status = 'completed';
alter table public.meals add constraint meals_weights_check check (cardinality(weights) = 4 and (status <> 'completed' or weights is not null));
select private.let_app_read('public.meals');

select pg_temp.patch('private.complete_meal(uuid)', $$set status = 'completed', completed_at = now()$$, $$set status = 'completed', completed_at = now(),
         weights = (select array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value] from public.groups g where g.id = group_id)$$);

create function private.score(p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_weights smallint[]) returns numeric
language sql immutable parallel safe set search_path = '' as $$
  select (p_food * p_weights[1] + p_service * p_weights[2] + p_ambience * p_weights[3] + p_value * p_weights[4])
         / (p_weights[1] + p_weights[2] + p_weights[3] + p_weights[4])
$$;
revoke all on function private.score(numeric, numeric, numeric, numeric, smallint[]) from public, anon;
grant execute on function private.score(numeric, numeric, numeric, numeric, smallint[]) to authenticated, service_role;

-- Gruppennote je Festmahl, mit und ohne Gäste. Liest mit den Rechten der App: Wer die Bewertungen noch nicht sehen darf, bekommt
-- keine Zeile. Solange es läuft, ist es der Zwischenstand mit den heutigen Gewichten.
create view public.meal_scores with (security_invoker = true) as
select m.id as meal_id, round(avg(x.score), 2) as score, round(avg(x.score) filter (where gm.role <> 'guest'), 2) as member_score,
       count(*)::integer as ratings, (count(*) filter (where gm.role = 'guest'))::integer as guests
  from public.meals m
  join public.groups g on g.id = m.group_id
  join public.ratings r on r.meal_id = m.id
  join public.group_members gm on gm.id = r.member_id
  cross join lateral (select private.score(r.food, r.service, r.ambience, r.value,
    coalesce(m.weights, array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value])) as score) x
 group by m.id;
revoke all on public.meal_scores from anon, authenticated;
grant select on public.meal_scores to service_role;
select private.let_app_read('public.meal_scores');

select pg_temp.patch('public.group_member_stats(uuid, uuid)', 'select m.id meal_id, m.host_member_id', 'select m.id meal_id, m.host_member_id, m.weights');
select pg_temp.patch('public.group_member_stats(uuid, uuid)',
  '(x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0) as s',
  'private.score(x.food, x.service, x.ambience, x.value, ms.weights) as s');
select pg_temp.patch('public.group_place_scores(uuid, uuid)',
  '(x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0) as s',
  'private.score(x.food, x.service, x.ambience, x.value, m.weights) as s');
select pg_temp.patch('public.my_stats()',
  '(x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0)',
  'private.score(x.food, x.service, x.ambience, x.value, m.weights)');
select pg_temp.patch('public.my_stats()', '
       join public.groups g on g.id = m.group_id', '');

-- 3. Bewerten: einmal und endgültig

create or replace function public.rate_meal(p_meal uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_member uuid := private.member_id(v_meal.group_id);
  v_mine public.ratings;
begin
  if v_member is null or not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_member) then
    perform private.fail('not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.');
  end if;
  -- Dasselbe nochmal ist kein Fehler: Vielleicht kam nur die Antwort nicht an, und mit dieser Bewertung war das Festmahl fertig.
  select * into v_mine from public.ratings where meal_id = p_meal and member_id = v_member;
  if v_mine.id is not null then
    if (v_mine.food, v_mine.service, v_mine.ambience, v_mine.value, v_mine.comment)
       is distinct from (p_food, p_service, p_ambience, p_value, btrim(p_comment)) then
      perform private.fail('already_rated', 'Du hast dieses Festmahl schon bewertet.');
    end if;
    return v_mine.id;
  end if;
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  insert into public.ratings (meal_id, member_id, user_id, place_id, food, service, ambience, value, comment)
  values (p_meal, v_member, auth.uid(), v_meal.place_id, p_food, p_service, p_ambience, p_value, btrim(p_comment))
  returning * into v_mine;
  perform private.complete_meal_if_all_rated(p_meal);
  return v_mine.id;
end;
$$;

-- Wer dabei war und wer schon bewertet hat, für die ganze Gruppe und ohne Noten
create function public.meal_raters(p_meal uuid) returns table (member_id uuid, rated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.member_id, r.rated_at
    from public.meal_participants p left join public.ratings r on r.meal_id = p.meal_id and r.member_id = p.member_id
   where p.meal_id = p_meal and private.is_member(private.meal_group(p_meal))
$$;
revoke all on function public.meal_raters(uuid) from public, anon;
grant execute on function public.meal_raters(uuid) to authenticated, service_role;

-- „Gruppennote 4,1“: eine Stelle nach dem Komma, geschrieben wie in der Sprache üblich
update private.texts set body = '{place}: Gruppennote {score}. Die Noten sind aufgedeckt.' where key = 'feast_closed' and locale = 'de';
select pg_temp.patch('private.render(text, text, jsonb)', $$p_params ->> 'tz', t.locale))$$,
  $$p_params ->> 'tz', t.locale), 'score', case when t.locale = 'de' then replace(p_params ->> 'score', '.', ',') else p_params ->> 'score' end)$$);
select pg_temp.patch('private.on_meal_change()', $$perform private.notify(new.group_id, 'feast_closed', v_params, v_data);$$,
  $$v_params := v_params || jsonb_build_object('score', (select round(avg(private.score(food, service, ambience, value, new.weights)), 1)::text
        from public.ratings where meal_id = new.id));
      perform private.notify(new.group_id, 'feast_closed', v_params, v_data);$$);

-- 4. Gäste: gleich beim Start oder später dazu, je Festmahl ein Name nur einmal

create function private.new_guest(p_meal public.meals, p_name text, p_by uuid) returns public.guest_links
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_name);
  v_guest uuid;
  v_link public.guest_links;
begin
  if (char_length(v_name) between 1 and 20) is not true then
    perform private.fail('guest_name_invalid', 'Gib dem Gast einen Namen mit höchstens {max} Zeichen.', '{"max": 20}');
  end if;
  if exists (select 1 from public.meal_participants p join public.group_members m on m.id = p.member_id
              where p.meal_id = p_meal.id and m.role = 'guest' and lower(m.display_name) = lower(v_name)) then
    perform private.fail('guest_name_taken', 'Es ist schon ein Gast namens {name} dabei.', jsonb_build_object('name', v_name));
  end if;
  insert into public.group_members (group_id, display_name, role) values (p_meal.group_id, v_name, 'guest') returning id into v_guest;
  insert into public.meal_participants (meal_id, member_id) values (p_meal.id, v_guest);
  insert into public.guest_links (meal_id, guest_member_id, created_by, expires_at)
  values (p_meal.id, v_guest, p_by, private.local_time(p_meal.group_id, private.local_day(p_meal.group_id) + 1, '12:00'))
  returning * into v_link;
  return v_link;
end;
$$;
revoke all on function private.new_guest(public.meals, text, uuid) from public, anon, authenticated;

create or replace function public.add_meal_guest(p_meal uuid, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  if not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_m.id) then
    perform private.fail('not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.');
  end if;
  return (private.new_guest(v_meal, p_name, v_m.id)).token;
end;
$$;

drop function public.start_meal(uuid, uuid[]);
create function public.start_meal(p_meal uuid, p_participants uuid[], p_guests text[] default '{}')
returns table (guest_member_id uuid, name text, code text)
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
  v_host boolean := v_meal.host_member_id is not distinct from v_m.id;
  v_ids uuid[];
  v_min smallint;
  v_link public.guest_links;
begin
  if not v_host and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where id = v_meal.entry_id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if v_host then
    p_participants := p_participants || v_m.id;
  end if;
  v_ids := array(select id from public.group_members
                  where group_id = v_meal.group_id and status = 'active' and role <> 'guest' and id = any (p_participants));
  if exists (select 1 from unnest(p_participants) x where (x = any (v_ids)) is not true) then
    perform private.fail('person_not_in_group', 'Mindestens eine Person ist nicht in der Gruppe.');
  end if;
  select min_participants into v_min from public.groups where id = v_meal.group_id;
  if cardinality(v_ids) < v_min then
    perform private.fail('too_few', 'Ihr müsst mindestens {need} sein.', jsonb_build_object('need', v_min, 'have', cardinality(v_ids)));
  end if;

  insert into public.meal_participants (meal_id, member_id) select p_meal, unnest(v_ids);
  update public.entry_reports set status = 'rejected', resolved_at = now() where entry_id = v_meal.entry_id and status = 'open';
  update public.meals set status = 'running', started_at = now() where id = p_meal;
  foreach name in array coalesce(p_guests, '{}') loop
    v_link := private.new_guest(v_meal, name, v_m.id);
    guest_member_id := v_link.guest_member_id; name := btrim(name); code := v_link.token;
    return next;
  end loop;
end;
$$;
revoke all on function public.start_meal(uuid, uuid[], text[]) from public, anon;
grant execute on function public.start_meal(uuid, uuid[], text[]) to authenticated, service_role;

-- 5. Fotos: am Festmahl, schon vor der eigenen Bewertung und auch nach dem Abschluss, nur für Leute, die dabei waren. Oder am
--    Sonderfestmahl. Die App vergibt die Nummer des Fotos, lädt hoch nach meals/<Festmahl>/<Foto>.jpg (Vorschau <Foto>_t.jpg) oder
--    solo/<Bewertung>/… und trägt es dann ein. Beim Löschen erst der Eintrag, dann die Dateien.

do $$ begin
  if exists (select 1 from public.rating_photos) or exists (select 1 from storage.objects where bucket_id = 'rating-photos') then
    raise exception 'Es gibt schon Fotos. Erst umziehen, sonst gingen sie hier verloren.';
  end if;
end $$;
drop function public.add_rating_photo(uuid, text, text, text), public.delete_rating_photo(uuid);
drop policy rating_photos_upload on storage.objects;
drop policy rating_photos_delete_own on storage.objects;
drop policy rating_photos_read_files on storage.objects;
drop table public.rating_photos;
update storage.buckets set id = 'photos', name = 'photos' where id = 'rating-photos';  -- privat, 5 MB, JPEG und WebP

create table public.photos (
  id uuid primary key,
  meal_id uuid,
  member_id uuid,
  rating_id uuid references public.ratings (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,  -- wer es hochgeladen hat
  path text not null,
  thumb_path text not null,
  course text check (course in ('starter', 'main', 'dessert', 'drink', 'other')),
  created_at timestamptz not null default now(),
  foreign key (meal_id, member_id) references public.meal_participants (meal_id, member_id) on delete cascade,
  check (num_nonnulls(meal_id, member_id) = case when rating_id is null then 2 else 0 end)
);
create index photos_meal_idx on public.photos (meal_id, member_id);
create index photos_rating_idx on public.photos (rating_id);
create index photos_user_idx on public.photos (user_id);
alter table public.photos enable row level security;
revoke all on public.photos from anon, authenticated;
grant all on public.photos to service_role;
select private.let_app_read('public.photos');
create policy photos_read on public.photos for select to authenticated
  using (user_id = (select auth.uid()) or meal_id in (select id from public.meals));

-- Die Nummer aus dem Dateinamen, wenn Foto und Vorschau zusammengehören und im richtigen Ordner liegen
create function private.photo_id(p_folder text, p_path text, p_thumb_path text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id text := substring(p_path from '^' || p_folder || '/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(?:jpg|webp)$');
begin
  if (p_thumb_path ~ ('^' || p_folder || '/' || v_id || '_t\.(jpg|webp)$')) is not true then
    perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
  end if;
  return v_id;
end;
$$;
revoke all on function private.photo_id(text, text, text) from public, anon, authenticated;

create function private.add_photo(p_photo public.photos, p_max integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.photos;
begin
  select * into v_old from public.photos where id = p_photo.id;
  if v_old.id is not null then  -- nochmal gesendet, weil die Antwort nicht ankam
    if (v_old.user_id, v_old.meal_id, v_old.rating_id) is distinct from (p_photo.user_id, p_photo.meal_id, p_photo.rating_id) then
      perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
    end if;
    return v_old.id;
  end if;
  if (select count(*) from public.photos where (meal_id, member_id) = (p_photo.meal_id, p_photo.member_id) or rating_id = p_photo.rating_id) >= p_max then
    perform private.fail('too_many_photos', 'Mehr als {max} Fotos gehen nicht.', jsonb_build_object('max', p_max));
  end if;
  insert into public.photos (id, meal_id, member_id, rating_id, user_id, path, thumb_path, course)
  values (p_photo.id, p_photo.meal_id, p_photo.member_id, p_photo.rating_id, p_photo.user_id, p_photo.path, p_photo.thumb_path, p_photo.course);
  return p_photo.id;
end;
$$;
revoke all on function private.add_photo(public.photos, integer) from public, anon, authenticated;

create function public.add_meal_photo(p_meal uuid, p_path text, p_thumb_path text, p_course text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_photo public.photos;
begin
  if v_meal.status in ('planned', 'confirmed') then
    perform private.fail('feast_not_started', 'Das Festmahl hat noch nicht angefangen.');
  elsif v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  end if;
  select meal_id, member_id into v_photo.meal_id, v_photo.member_id from public.meal_participants
   where meal_id = p_meal and member_id = private.member_id(v_meal.group_id);
  if not found then
    perform private.fail('photo_not_at_feast', 'Fotos können nur die hochladen, die beim Festmahl dabei sind oder waren.');
  end if;
  v_photo.id := private.photo_id('meals/' || p_meal, p_path, p_thumb_path);
  v_photo.user_id := auth.uid();
  v_photo.path := p_path; v_photo.thumb_path := p_thumb_path; v_photo.course := p_course;
  return private.add_photo(v_photo, (select case when premium_until > now() then 10 else 6 end from public.groups where id = v_meal.group_id));
end;
$$;
revoke all on function public.add_meal_photo(uuid, text, text, text) from public, anon;
grant execute on function public.add_meal_photo(uuid, text, text, text) to authenticated, service_role;

create function public.add_solo_photo(p_rating uuid, p_path text, p_thumb_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_photo public.photos;
begin
  select id, user_id into v_photo.rating_id, v_photo.user_id from public.ratings
   where id = p_rating and user_id = auth.uid() and meal_id is null for update;
  if not found then
    perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
  end if;
  v_photo.id := private.photo_id('solo/' || p_rating, p_path, p_thumb_path);
  v_photo.path := p_path; v_photo.thumb_path := p_thumb_path;
  return private.add_photo(v_photo, 6);
end;
$$;
revoke all on function public.add_solo_photo(uuid, text, text) from public, anon;
grant execute on function public.add_solo_photo(uuid, text, text) to authenticated, service_role;

create function public.delete_photo(p_photo uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.photos where id = p_photo and user_id = auth.uid();
  if not found then
    perform private.fail('not_your_photo', 'Das geht nur bei deinen eigenen Fotos.');
  end if;
end;
$$;
revoke all on function public.delete_photo(uuid) from public, anon;
grant execute on function public.delete_photo(uuid) to authenticated, service_role;

-- Dateien: hochladen, wer das Foto danach auch eintragen darf. Höchstens 40 je Ordner, damit niemand den Speicher füllt.
create function private.can_upload_photo(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_folder text[] := storage.foldername(p_name);
begin
  if p_name !~ '^(meals|solo)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(_t)?\.(jpg|webp)$'
     or (select count(*) from storage.objects where bucket_id = 'photos' and owner_id = auth.uid()::text
           and name like array_to_string(v_folder, '/') || '/%') >= 40 then
    return false;
  end if;
  if v_folder[1] = 'meals' then
    return exists (select 1 from public.meals m join public.meal_participants p on p.meal_id = m.id
                    where m.id = v_folder[2]::uuid and m.status in ('running', 'completed') and p.member_id = private.member_id(m.group_id));
  end if;
  return exists (select 1 from public.ratings where id = v_folder[2]::uuid and user_id = auth.uid() and meal_id is null);
end;
$$;
revoke all on function private.can_upload_photo(text) from public, anon;
grant execute on function private.can_upload_photo(text) to authenticated, service_role;

create policy photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and private.can_upload_photo(name));
create policy photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and owner_id = (select auth.uid())::text);
create policy photos_read_files on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (owner_id = (select auth.uid())::text
         or exists (select 1 from public.photos p where name in (p.path, p.thumb_path))));
