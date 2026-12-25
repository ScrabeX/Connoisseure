-- Schritt 23: Freunde und Feed. Wer teilt, legt einen Beitrag an: eine Karte mit dem, was darauf stehen soll. Freunde lesen nur noch
-- diese Karte und nicht mehr die Bewertung dahinter, denn an der hängen Festmahl, Gruppe und alle Einzelnoten.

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

-- 1. Beiträge. Ein Beitrag je Bewertung. rating = Note und Kommentar, detail = Note und Einzelnoten, plea = nur das Plädoyer.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  rating_id uuid not null unique references public.ratings (id) on delete cascade,
  content text not null default 'rating' check (content in ('rating', 'detail', 'plea')),
  look text not null default 'green' check (look in ('green', 'dark', 'copper', 'gingham', 'photo')),
  photo_id uuid references public.photos (id) on delete set null,
  only_me boolean not null default false,  -- „Nur ich“, das gibt es nur beim Sonderfestmahl
  shared_at timestamptz not null default now()
);
create index posts_author_idx on public.posts (author_id, shared_at desc, id desc);
create index posts_photo_idx on public.posts (photo_id);
alter table public.posts enable row level security;
create policy posts_own on public.posts for select to authenticated using (author_id = (select auth.uid()));
revoke all on public.posts from anon, authenticated;
select private.let_app_read('public.posts');

-- Was bisher an der Bewertung stand, wird zum Beitrag
insert into public.posts (author_id, rating_id, only_me, shared_at)
select user_id, id, visibility = 'private', rated_at from public.ratings
 where user_id is not null and (meal_id is null or visibility in ('friends', 'public'));

-- Die eine Stelle, die sagt, wer welchen Beitrag sieht: man selbst und bestätigte Freunde, aus einem Festmahl erst nach dem Abschluss.
-- Wer sie benutzt, muss auf viewer_id einschränken.
create view private.seen_posts as
select v.viewer_id, p.*, r.place_id, r.meal_id
  from (select id as viewer_id, id as author_id from public.profiles
        union all select user_a, user_b from public.friendships where status = 'accepted'
        union all select user_b, user_a from public.friendships where status = 'accepted') v
  join public.posts p on p.author_id = v.author_id and (not p.only_me or v.viewer_id = v.author_id)
  join public.ratings r on r.id = p.rating_id
  left join public.meals m on m.id = r.meal_id
 where r.meal_id is null or m.status = 'completed';
revoke all on private.seen_posts from public, anon, authenticated;

-- 2. Bescheid an Freunde. Der Push wartet eine Minute, denn nach dem Teilen kann man es gleich wieder zurücknehmen.
alter table private.events add column push_delay interval not null default '0';
insert into private.events (event, topic, pushes, emoji, target, push_delay) values ('friend_post', 'friends', true, '📣', 'feed', '1 minute');
insert into private.texts (key, locale, title, body) values
  ('friend_post', 'de', '{name} hat eine Bewertung geteilt', '{place}: {score} von 5'),
  ('friend_post_plea', 'de', '{name} hat ein Plädoyer geteilt', '{place}');
select pg_temp.patch('private.notify_user(uuid, uuid, text, jsonb, jsonb, text, uuid)',
$$    insert into private.push_queue (notification_id, expires_at)
    values (v_note, least(now() + interval '1 day', case when v_time > now() then v_time end));
    perform private.push_now();$$,
$$    insert into private.push_queue (notification_id, expires_at, due_at)
    values (v_note, least(now() + interval '1 day', case when v_time > now() then v_time end), now() + v_event.push_delay);
    if v_event.push_delay = interval '0' then  -- sonst holt ihn die Uhr
      perform private.push_now();
    end if;$$);

-- Text des Bescheids zu einem Beitrag, passend zu dem, was gerade auf der Karte steht
create function private.post_notice(p_post uuid, out key text, out params jsonb)
language sql stable security definer set search_path = '' as $$
  select case when p.content = 'plea' then 'friend_post_plea' else 'friend_post' end,
         jsonb_build_object('name', a.display_name, 'place', pl.name,
           'score', round(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}')), 1)::text)
    from public.posts p
    join public.profiles a on a.id = p.author_id
    join public.ratings r on r.id = p.rating_id
    join private.places pl on pl.id = r.place_id
    left join public.meals m on m.id = r.meal_id
   where p.id = p_post
$$;
-- Wer beim Festmahl dabei war, kennt die Noten schon
create function private.announce_post(p_post uuid) returns void
language sql security definer set search_path = '' as $$
  select private.notify_user(s.viewer_id, null, 'friend_post', n.params, jsonb_build_object('post_id', s.id), n.key, s.author_id)
    from private.seen_posts s, private.post_notice(p_post) n
   where s.id = p_post and s.viewer_id <> s.author_id
     and not exists (select 1 from public.meal_participants mp join public.group_members gm on gm.id = mp.member_id
                      where mp.meal_id = s.meal_id and gm.user_id = s.viewer_id)
$$;
revoke all on function private.post_notice(uuid), private.announce_post(uuid) from public, anon, authenticated;

-- Zurückgenommen: Der Bescheid führt sonst ins Leere, und der Push ist vielleicht noch gar nicht raus
create function private.on_post_hidden() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where actor_id = old.author_id and event = 'friend_post' and data ->> 'post_id' = old.id::text;
  return null;
end;
$$;
revoke all on function private.on_post_hidden() from public, anon, authenticated;
create trigger post_deleted after delete on public.posts for each row execute function private.on_post_hidden();
create trigger post_hidden after update of only_me on public.posts for each row when (new.only_me and not old.only_me)
  execute function private.on_post_hidden();
-- Nicht mehr befreundet, oder die Anfrage ist abgelehnt: Dann verschwindet auch, was davon im Postfach steht
create function private.on_friendship_end() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where event in ('friend_request', 'friend_accepted', 'friend_post')
     and (user_id, actor_id) in ((old.user_a, old.user_b), (old.user_b, old.user_a));
  return null;
end;
$$;
revoke all on function private.on_friendship_end() from public, anon, authenticated;
create trigger friendship_ended after delete on public.friendships for each row execute function private.on_friendship_end();

-- Mit dem Abschluss erscheinen die Beiträge, die schon während des Festmahls geteilt wurden
select pg_temp.patch('private.complete_meal(uuid)', '  if v_meal.entry_id is not null then',
$$  update public.posts set shared_at = now() where rating_id in (select id from public.ratings where meal_id = v_meal.id);
  perform private.announce_post(p.id) from public.posts p join public.ratings r on r.id = p.rating_id where r.meal_id = v_meal.id;
  if v_meal.entry_id is not null then$$);

-- 3. Teilen und zurücknehmen
create function private.lock_my_rating(p_rating uuid) returns public.ratings
language plpgsql security definer set search_path = '' as $$
declare
  v_rating public.ratings;
begin
  perform private.lock_meal(meal_id) from public.ratings where id = p_rating and user_id = auth.uid() and meal_id is not null;
  select * into v_rating from public.ratings where id = p_rating and user_id = auth.uid() for update;
  if v_rating.id is null then
    perform private.fail('not_your_rating', 'Das geht nur bei deiner eigenen Bewertung.');
  end if;
  return v_rating;
end;
$$;
revoke all on function private.lock_my_rating(uuid) from public, anon, authenticated;

-- Legt den Beitrag an oder ändert ihn. Ohne Angabe bleiben Inhalt und Look, wie sie sind, das Foto gibt man immer mit an.
-- Ändern lässt den Beitrag an seiner Stelle und zieht den Text im Postfach der Freunde nach.
create function private.save_post(p_rating public.ratings, p_content text, p_look text, p_photo uuid, p_only_me boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.posts;
  v_id uuid;
begin
  select * into v_old from public.posts where rating_id = p_rating.id;
  p_content := coalesce(p_content, v_old.content, 'rating');
  p_look := coalesce(p_look, case when v_old.look <> 'photo' or p_photo is not null then v_old.look end, 'green');
  if p_content not in ('rating', 'detail', 'plea')
     or p_content = 'plea' and not exists (select 1 from public.meals where id = p_rating.meal_id and host_member_id = p_rating.member_id and entry_id is not null) then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "content"}');
  end if;
  perform 1 from public.photos where id = p_photo and user_id = p_rating.user_id and (meal_id = p_rating.meal_id or rating_id = p_rating.id) for key share;
  if p_photo is not null and not found then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "photo"}');
  end if;
  if p_look not in ('green', 'dark', 'copper', 'gingham', 'photo') or p_look = 'photo' and p_photo is null then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "look"}');
  end if;
  insert into public.posts as p (author_id, rating_id, content, look, photo_id, only_me)
  values (p_rating.user_id, p_rating.id, p_content, p_look, p_photo, p_only_me)
  on conflict (rating_id) do update
     set content = excluded.content, look = excluded.look, photo_id = excluded.photo_id, only_me = excluded.only_me,
         shared_at = case when p.only_me and not excluded.only_me then now() else p.shared_at end
  returning id into v_id;
  if v_old.id is null or v_old.only_me then
    perform private.announce_post(v_id);
  else
    update public.notifications n set title = t.title, body = t.body
      from private.post_notice(v_id) x, public.profile_private u, lateral private.render(x.key, u.locale, x.params) t
     where n.actor_id = p_rating.user_id and n.event = 'friend_post' and n.data ->> 'post_id' = v_id::text and u.user_id = n.user_id;
  end if;
  return v_id;
end;
$$;
revoke all on function private.save_post(public.ratings, text, text, uuid, boolean) from public, anon, authenticated;

drop function public.set_rating_shared(uuid, boolean);
create function public.share_rating(p_rating uuid, p_content text, p_look text, p_photo uuid default null) returns uuid
language sql security definer set search_path = '' as $$
  select private.save_post(private.lock_my_rating(p_rating), p_content, p_look, p_photo, false)
$$;
revoke all on function public.share_rating(uuid, text, text, uuid) from public, anon;
grant execute on function public.share_rating(uuid, text, text, uuid) to authenticated, service_role;

create function public.unshare_rating(p_rating uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rating public.ratings := private.lock_my_rating(p_rating);
begin
  -- Ein Sonderfestmahl bleibt im eigenen Feed stehen, mit Schloss
  if v_rating.meal_id is null then
    update public.posts set only_me = true where rating_id = p_rating;
  else
    delete from public.posts where rating_id = p_rating;
  end if;
end;
$$;
revoke all on function public.unshare_rating(uuid) from public, anon;
grant execute on function public.unshare_rating(uuid) to authenticated, service_role;

-- Sonderfestmahl: legt den Beitrag gleich mit an. Die Nummer p_rating kann sich die App ausdenken: Kam die Antwort nicht an, sendet sie
-- dasselbe nochmal und bekommt kein zweites. Ohne p_visibility bleibt es, wie es ist, neu ist es für Freunde. Fotos kommen erst danach, der Look „photo“ geht deshalb erst mit share_rating.
drop function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date);
create function public.save_solo_rating(p_place uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text,
  p_visibility text default null, p_rating uuid default null, p_visited_on date default null,
  p_content text default null, p_look text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_rating public.ratings;
  v_post public.posts;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_visibility not in ('friends', 'private') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visibility"}');
  end if;
  if p_visited_on > (now() at time zone 'Pacific/Kiritimati')::date then
    perform private.fail('date_in_future', 'Das Datum liegt in der Zukunft.');
  end if;
  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  update public.ratings
     set place_id = p_place, food = p_food, service = p_service, ambience = p_ambience, value = p_value,
         comment = btrim(p_comment), visited_on = coalesce(p_visited_on, visited_on), updated_at = now()
   where id = p_rating and user_id = auth.uid() and meal_id is null
  returning * into v_rating;
  if v_rating.id is null then
    if p_rating is not null and exists (select 1 from public.ratings where id = p_rating) then
      perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
    end if;
    if p_visited_on is null then
      perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visited_on"}');
    end if;
    insert into public.ratings (id, user_id, place_id, food, service, ambience, value, comment, visited_on)
    values (coalesce(p_rating, gen_random_uuid()), auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment), p_visited_on)
    returning * into v_rating;
  end if;
  select * into v_post from public.posts where rating_id = v_rating.id;
  perform private.save_post(v_rating, p_content, p_look, v_post.photo_id, coalesce(p_visibility = 'private', v_post.only_me, false));
  return v_rating.id;
end;
$$;
revoke all on function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date, text, text) from public, anon;
grant execute on function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date, text, text) to authenticated, service_role;

-- 4. Rechte: Freunde lesen keine Bewertungen mehr, sondern Karten. Restaurants und Fotos daraus gehören dazu.
drop policy ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated
  using (user_id = (select auth.uid()) or (meal_id is not null and private.can_see_meal_ratings(meal_id)));
drop function private.meal_completed(uuid);
select pg_temp.patch('private.my_places()',
$$  union all select r.place_id from public.friendships f
      join public.ratings r on r.user_id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
      left join public.meals m on m.id = r.meal_id
     where (f.user_a = auth.uid() or f.user_b = auth.uid()) and f.status = 'accepted'
       and r.visibility in ('friends', 'public') and (r.meal_id is null or m.status = 'completed')$$,
$$  union all select place_id from private.seen_posts where viewer_id = auth.uid()$$);
alter table public.ratings drop column visibility;

-- Eine Bilddatei sieht, wem sie gehört, wer in der Gruppe ist und bei wem sie auf einer Karte im Feed steht. Die Nummer des Fotos
-- steckt im Dateinamen, damit geht das über den Index und nicht einmal durch alle Fotos.
create function private.can_read_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
    where p.id = substring(p_name from '/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:_t)?\.(?:jpg|webp)$')::uuid and p_name in (p.path, p.thumb_path)
      and (p.user_id = auth.uid()
        or exists (select 1 from public.meals m where m.id = p.meal_id and private.is_member(m.group_id))
        or exists (select 1 from private.seen_posts s where s.viewer_id = auth.uid() and s.photo_id = p.id)))
$$;
revoke all on function private.can_read_photo(text) from public, anon;
grant execute on function private.can_read_photo(text) to authenticated, service_role;
drop policy photos_read_files on storage.objects;
create policy photos_read_files on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (owner_id = (select auth.uid())::text or private.can_read_photo(name)));

-- Fremde Dateien werden nicht zum eigenen Foto, auch nicht, wenn der Eintrag dazu gelöscht ist und die Datei noch da
select pg_temp.patch('private.add_photo(public.photos, integer)', '  if (select count(*) from public.photos where',
$$  if exists (select 1 from storage.objects where bucket_id = 'photos' and name in (p_photo.path, p_photo.thumb_path) and owner_id <> auth.uid()::text) then
    perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
  end if;
  if (select count(*) from public.photos where$$);

-- 5. Der Feed, neueste zuerst. Weiterblättern: shared_at und post_id des letzten Beitrags mitgeben. Die Nummer der Bewertung bekommt
-- nur, wem sie gehört. Bei „plea“ gibt es keine Note, bei „rating“ keine Einzelnoten, bei „detail“ keinen Text.
create function public.feed(p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20, p_author uuid default null)
returns table (post_id uuid, shared_at timestamptz, author_id uuid, author_name text, author_avatar text, author_city text,
               occasion text, people integer, day date, place_id uuid, place_name text, place_city text,
               content text, look text, score numeric, scores numeric[], text text, photo_path text, photo_thumb_path text,
               is_mine boolean, is_private boolean, saved boolean, rating_id uuid)
language sql stable security definer set search_path = '' as $$
  with page as (
    select s.* from private.seen_posts s
     where s.viewer_id = auth.uid() and (p_author is null or s.author_id = p_author)
       and (p_before is null or (s.shared_at, s.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000')))
     order by s.shared_at desc, s.id desc limit least(greatest(p_limit, 1), 50)
  )
  select s.id, s.shared_at, s.author_id, a.display_name, a.avatar_path, ap.home_city,
         case when s.meal_id is null then 'solo' else 'meal' end,
         case when s.meal_id is not null then (select count(*)::integer from public.meal_participants mp
           join public.group_members gm on gm.id = mp.member_id where mp.meal_id = s.meal_id and gm.role <> 'guest') end,
         coalesce(r.visited_on, private.local_day(m.group_id, m.started_at)),
         s.place_id, pl.name, pl.city,
         s.content, case when s.look = 'photo' and ph.id is null then 'green' else s.look end,
         case when s.content <> 'plea' then round(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}')), 2) end,
         case when s.content = 'detail' then array[r.food, r.service, r.ambience, r.value] end,
         case s.content when 'rating' then r.comment when 'plea' then (select note from public.rotation_entries where id = m.entry_id) end,
         ph.path, ph.thumb_path,
         s.author_id = auth.uid(), s.only_me,
         exists (select 1 from public.saved_places sp where sp.user_id = auth.uid() and sp.place_id = s.place_id),
         case when s.author_id = auth.uid() then s.rating_id end
    from page s
    join public.ratings r on r.id = s.rating_id
    left join public.meals m on m.id = s.meal_id
    join private.places pl on pl.id = s.place_id
    join public.profiles a on a.id = s.author_id
    left join public.profile_private ap on ap.user_id = s.author_id
    left join public.photos ph on ph.id = s.photo_id
   order by s.shared_at desc, s.id desc
$$;
revoke all on function public.feed(timestamptz, uuid, integer, uuid) from public, anon;
grant execute on function public.feed(timestamptz, uuid, integer, uuid) to authenticated, service_role;

-- 6. Freunde. Die Stadt sehen nur bestätigte Freunde, wer nur anfragt, zeigt sie nicht.
create function private.my_friend_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select case when user_a = auth.uid() then user_b else user_a end from public.friendships
   where status = 'accepted' and (user_a = auth.uid() or user_b = auth.uid())
$$;
revoke all on function private.my_friend_ids() from public, anon, authenticated;

create function public.friend_profile(p_user uuid)
returns table (user_id uuid, name text, avatar_path text, home_city text, shared integer, average numeric, common_groups integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_path, pp.home_city, x.shared, x.average,
         (select count(*)::integer from public.group_members a join public.group_members b on b.group_id = a.group_id
           where a.user_id = auth.uid() and a.status <> 'left' and b.user_id = p.id and b.status <> 'left')
    from public.profiles p
    join public.profile_private pp on pp.user_id = p.id
    cross join lateral (
      select count(*)::integer as shared,
             round(avg(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}'))) filter (where s.content <> 'plea'), 2) as average
        from private.seen_posts s join public.ratings r on r.id = s.rating_id left join public.meals m on m.id = s.meal_id
       where s.viewer_id = auth.uid() and s.author_id = p.id) x
   where p.id = p_user and p.id in (select private.my_friend_ids())
$$;
revoke all on function public.friend_profile(uuid) from public, anon;
grant execute on function public.friend_profile(uuid) to authenticated, service_role;

create function public.my_friends() returns table (user_id uuid, name text, avatar_path text, home_city text, shared integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_path, pp.home_city, coalesce(x.shared, 0)
    from public.profiles p join public.profile_private pp on pp.user_id = p.id
    left join (select author_id, count(*)::integer as shared from private.seen_posts where viewer_id = auth.uid() group by author_id) x on x.author_id = p.id
   where p.id in (select private.my_friend_ids())
   order by lower(p.display_name), p.id
$$;
revoke all on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated, service_role;

-- Offene Anfragen an mich, dazu eine Gruppe, aus der wir uns kennen
create function public.friend_requests() returns table (user_id uuid, name text, avatar_path text, group_name text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_path,
         (select min(g.name) from public.groups g join public.group_members a on a.group_id = g.id join public.group_members b on b.group_id = g.id
           where a.user_id = auth.uid() and a.status <> 'left' and b.user_id = p.id and b.status <> 'left'),
         f.created_at
    from public.friendships f join public.profiles p on p.id = f.requested_by
   where f.status = 'pending' and f.requested_by <> auth.uid() and (f.user_a = auth.uid() or f.user_b = auth.uid())
   order by f.created_at desc, p.id
$$;
revoke all on function public.friend_requests() from public, anon;
grant execute on function public.friend_requests() to authenticated, service_role;
