-- Sonderfressung und Freunde (Cerell, 15.12.): Außerhalb der Gruppen kann man einfach so ein
-- Restaurant bewerten, ohne Rotation und Regeln, z. B. mit Leuten ohne App. Das erscheint im
-- Freunde-Feed. Dafür kann man Freunde hinzufügen, per Freundescode oder aus einer gemeinsamen Gruppe.
-- Eine Sonderfressung ist eine Bewertung ohne Fressung (ratings.meal_id und member_id leer).

create function private.random_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::integer, 1), '')
    from generate_series(1, 8)
$$;
revoke all on function private.random_code() from public, anon, authenticated;

alter table public.profiles
  add column friend_code text not null unique default private.random_code() check (friend_code ~ '^[A-Z2-9]{8}$');

create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b)),
  check ((status = 'accepted') = (accepted_at is not null))
);
create index friendships_user_b_idx on public.friendships (user_b);
alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant all on public.friendships to service_role;
grant select on public.friendships to authenticated;
create policy friendships_own on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

-- p_any: auch offene Anfragen zählen (damit man sieht, wer anfragt)
create function private.is_friend(p_user uuid, p_any boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
     where f.user_a = least(p_user, (select auth.uid())) and f.user_b = greatest(p_user, (select auth.uid()))
       and (p_any or f.status = 'accepted')
  )
$$;
revoke all on function private.is_friend(uuid, boolean) from public, anon;
grant execute on function private.is_friend(uuid, boolean) to authenticated, service_role;

-- Profile: auch Freunde und Anfragende sind sichtbar
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_group(id) or private.is_friend(id, true));

-- Bewertungen: Sonderfressungen von Freunden sind im Freunde-Feed sichtbar
drop policy ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated
  using (
    user_id = (select auth.uid())
    or (meal_id is not null and private.can_see_meal_ratings(meal_id))
    or (meal_id is null and visibility in ('friends', 'public') and private.is_friend(user_id))
  );

-- ---------------------------------------------------------------- Freunde
create function private.befriend(p_other uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_f public.friendships;
begin
  if v_me is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'Diesen Freund gibt es nicht.';
  end if;
  select * into v_f from public.friendships
   where user_a = least(v_me, p_other) and user_b = greatest(v_me, p_other) for update;
  if v_f.user_a is null then
    insert into public.friendships (user_a, user_b, requested_by)
    values (least(v_me, p_other), greatest(v_me, p_other), v_me);
    return 'pending';
  end if;
  -- Die andere Person hat schon angefragt: dann seid ihr jetzt Freunde
  if v_f.status = 'pending' and v_f.requested_by <> v_me then
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = v_f.user_a and user_b = v_f.user_b;
    return 'accepted';
  end if;
  return v_f.status;
end;
$$;
revoke all on function private.befriend(uuid) from public, anon, authenticated;

create function public.add_friend_by_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other uuid;
begin
  select id into v_other from public.profiles where friend_code = upper(btrim(p_code)) and deleted_at is null;
  if v_other is null then
    raise exception 'Diesen Freundescode gibt es nicht.';
  end if;
  return private.befriend(v_other);
end;
$$;

-- Aus einer gemeinsamen Gruppe heraus anfragen
create function public.add_friend_from_group(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or v_m.user_id is null or v_m.status = 'left' or not private.is_member(v_m.group_id) then
    raise exception 'Diese Person kannst du nicht hinzufügen.';
  end if;
  return private.befriend(v_m.user_id);
end;
$$;

-- Annehmen (p_accept = true) oder ablehnen / Freundschaft beenden (false)
create function public.answer_friend(p_user uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if coalesce(p_accept, false) then
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user)
       and status = 'pending' and requested_by <> v_me;
    if not found then
      raise exception 'Keine offene Anfrage von dieser Person.';
    end if;
  else
    delete from public.friendships where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user);
  end if;
end;
$$;

-- ---------------------------------------------------------------- Sonderfressung
-- Neue Sonderfressung (p_rating leer) oder eigene ändern. Sichtbar für Freunde, oder nur für mich.
create function public.save_solo_rating(
  p_place uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text,
  p_visibility text default 'friends', p_rating uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if coalesce(p_visibility, 'friends') not in ('friends', 'private') then
    raise exception 'Sichtbar für Freunde oder nur für dich.';
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    raise exception 'Unbekanntes Restaurant.';
  end if;
  if p_rating is null then
    insert into public.ratings (user_id, place_id, food, service, ambience, value, comment, visibility)
    values (auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment),
            case when p_visibility = 'private' then 'private' else 'friends' end)
    returning id into v_id;
  else
    update public.ratings
       set place_id = p_place, food = p_food, service = p_service, ambience = p_ambience, value = p_value,
           comment = btrim(p_comment), visibility = case when p_visibility = 'private' then 'private' else 'friends' end,
           updated_at = now()
     where id = p_rating and user_id = auth.uid() and meal_id is null
    returning id into v_id;
    if v_id is null then
      raise exception 'Nur eigene Sonderfressungen.';
    end if;
  end if;
  return v_id;
end;
$$;

create function public.delete_solo_rating(p_rating uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ratings where id = p_rating and user_id = auth.uid() and meal_id is null;
  if not found then
    raise exception 'Nur eigene Sonderfressungen.';
  end if;
end;
$$;

-- "private" = nur ich (z. B. Tagebuch)
alter table public.ratings drop constraint ratings_visibility_check;
alter table public.ratings add constraint ratings_visibility_check
  check (visibility in ('group', 'friends', 'public', 'private'));

revoke all on function public.add_friend_by_code(text), public.add_friend_from_group(uuid),
  public.answer_friend(uuid, boolean),
  public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid),
  public.delete_solo_rating(uuid) from public, anon;
grant execute on function public.add_friend_by_code(text), public.add_friend_from_group(uuid),
  public.answer_friend(uuid, boolean),
  public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid),
  public.delete_solo_rating(uuid) to authenticated, service_role;
