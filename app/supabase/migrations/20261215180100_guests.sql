-- Gastkritiker (Board-Entscheidung 15.12.): Gäste bewerten per Link auf einer Webseite, ohne App
-- und ohne Konto. Die Webseite zeigt dazu den Hinweis, dass es auch in der App geht.
-- Ein Gast ist eine Mitgliedschaft mit role = 'guest' und ohne Konto. Keine Fotos für Gäste.

create table public.guest_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  meal_id uuid not null references public.meals (id) on delete cascade,
  guest_member_id uuid not null references public.group_members (id) on delete cascade,
  created_by uuid references public.group_members (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (meal_id, guest_member_id)
);
alter table public.guest_links enable row level security;
revoke all on public.guest_links from anon, authenticated;
grant all on public.guest_links to service_role;
grant select on public.guest_links to authenticated;
-- Wer dabei ist, sieht die Links (zum Teilen); Gäste selbst kommen nur über den Token rein.
create policy guest_links_read on public.guest_links for select to authenticated
  using (private.is_member(private.meal_group(meal_id)));

-- Gast zur laufenden oder geplanten Fressung hinzufügen. Gibt den Link-Token zurück.
create function public.add_meal_guest(p_meal uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meals;
  v_m public.group_members;
  v_guest uuid;
  v_token text;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.status <> 'running' then
    raise exception 'Gäste kommen dazu, wenn die Fressung läuft.';
  end if;
  if not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_m.id) then
    raise exception 'Nur wer dabei ist, bringt Gäste mit.';
  end if;
  if nullif(btrim(p_name), '') is null or char_length(btrim(p_name)) > 40 then
    raise exception 'Der Gast braucht einen Namen (bis 40 Zeichen).';
  end if;
  insert into public.group_members (group_id, display_name, role)
  values (v_meal.group_id, btrim(p_name), 'guest')
  returning id into v_guest;
  insert into public.meal_participants (meal_id, member_id) values (p_meal, v_guest);
  insert into public.guest_links (meal_id, guest_member_id, created_by)
  values (p_meal, v_guest, v_m.id)
  returning token into v_token;
  return v_token;
end;
$$;

create function private.guest_link(p_token text)
returns public.guest_links
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.guest_links where token = p_token and expires_at > now()
$$;
revoke all on function private.guest_link(text) from public, anon, authenticated;

-- Für die Gast-Webseite (ohne Anmeldung): was wird bewertet?
create function public.guest_meal(p_token text)
returns table (place_name text, place_city text, group_name text, guest_name text,
               meal_status text, food numeric, service numeric, ambience numeric, value numeric, comment text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_l public.guest_links := private.guest_link(p_token);
begin
  if v_l.id is null then
    raise exception 'Dieser Link gilt nicht mehr.';
  end if;
  return query
    select p.name, p.city, g.name, gm.display_name, m.status, r.food, r.service, r.ambience, r.value, r.comment
      from public.meals m
      join public.places p on p.id = m.place_id
      join public.groups g on g.id = m.group_id
      join public.group_members gm on gm.id = v_l.guest_member_id
      left join public.ratings r on r.meal_id = m.id and r.member_id = v_l.guest_member_id
     where m.id = v_l.meal_id;
end;
$$;

create function public.submit_guest_rating(
  p_token text, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_l public.guest_links := private.guest_link(p_token);
  v_meal public.meals;
begin
  if v_l.id is null then
    raise exception 'Dieser Link gilt nicht mehr.';
  end if;
  select * into v_meal from public.meals where id = v_l.meal_id for update;
  if v_meal.status <> 'running' then
    raise exception 'Bewerten geht nur, solange die Fressung läuft.';
  end if;
  insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
  values (v_meal.id, v_l.guest_member_id, v_meal.place_id, p_food, p_service, p_ambience, p_value, btrim(p_comment))
  on conflict (meal_id, member_id) where meal_id is not null do update
     set food = excluded.food, service = excluded.service, ambience = excluded.ambience,
         value = excluded.value, comment = excluded.comment, updated_at = now();
  update public.guest_links set used_at = coalesce(used_at, now()) where id = v_l.id;
  perform private.complete_meal_if_all_rated(v_meal.id);
end;
$$;

-- Fressung ist fertig, wenn alle Anwesenden (auch Gäste) bewertet haben.
-- Wer inzwischen gegangen ist, hält nichts auf; sonst schließen Gastgeber oder Ziehende ab.
create function private.complete_meal_if_all_rated(p_meal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.meal_participants p
      join public.group_members m on m.id = p.member_id
     where p.meal_id = p_meal and m.status <> 'left'
       and not exists (select 1 from public.ratings r where r.meal_id = p_meal and r.member_id = p.member_id)
  ) then
    perform private.complete_meal(p_meal);
  end if;
end;
$$;
revoke all on function private.complete_meal_if_all_rated(uuid) from public, anon, authenticated;

-- rate_meal: Abschluss jetzt über complete_meal_if_all_rated, damit Gäste mitzählen.
create or replace function public.rate_meal(
  p_meal uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meals;
  v_member uuid;
  v_id uuid;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_member := private.member_id(v_meal.group_id);
  if v_member is null or not exists (
    select 1 from public.meal_participants where meal_id = p_meal and member_id = v_member) then
    raise exception 'Nur wer dabei war, bewertet.';
  end if;
  if v_meal.status <> 'running' then
    raise exception 'Bewerten geht nur, solange die Fressung läuft.';
  end if;

  insert into public.ratings (meal_id, member_id, user_id, place_id, food, service, ambience, value, comment)
  values (p_meal, v_member, auth.uid(), v_meal.place_id, p_food, p_service, p_ambience, p_value, btrim(p_comment))
  on conflict (meal_id, member_id) where meal_id is not null do update
     set food = excluded.food, service = excluded.service, ambience = excluded.ambience,
         value = excluded.value, comment = excluded.comment, updated_at = now()
  returning id into v_id;

  perform private.complete_meal_if_all_rated(p_meal);
  return v_id;
end;
$$;

revoke all on function public.add_meal_guest(uuid, text), public.guest_meal(text),
  public.submit_guest_rating(text, numeric, numeric, numeric, numeric, text) from public;
revoke all on function public.add_meal_guest(uuid, text) from anon;
grant execute on function public.add_meal_guest(uuid, text) to authenticated, service_role;
-- Absichtlich auch ohne Anmeldung: der Token ist der Schlüssel.
grant execute on function public.guest_meal(text),
  public.submit_guest_rating(text, numeric, numeric, numeric, numeric, text) to anon, authenticated, service_role;
