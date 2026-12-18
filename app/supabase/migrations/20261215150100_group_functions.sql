-- Funktionen für Gruppen: gründen, einladen, Vorschau, beitreten, Rollen, Restaurant anlegen.
-- Alle prüfen zuerst Anmeldung, Mitgliedschaft und Rolle. Fehlermeldungen auf Deutsch.
-- Bewusst noch NICHT dabei (offene Fragen): Gruppe verlassen, Mitglied entfernen, Konto löschen.

-- ---------------------------------------------------------------- Gruppe gründen
create function public.create_group(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_group uuid;
begin
  if v_user is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and deleted_at is null) then
    raise exception 'Profil nicht gefunden.';
  end if;

  insert into public.groups (name, created_by) values (btrim(p_name), v_user) returning id into v_group;
  -- Wer gründet, ist Admin und darf ziehen.
  insert into public.group_members (group_id, user_id, role, can_draw)
  values (v_group, v_user, 'admin', true);
  return v_group;
end;
$$;

-- ---------------------------------------------------------------- Einladung anlegen (Admins)
create function public.create_invite(
  p_group uuid,
  p_max_uses integer default null,
  p_valid_days integer default 14,
  p_claims_member uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
begin
  if not private.is_admin(p_group) then
    raise exception 'Nur Admins dürfen einladen.';
  end if;
  if p_valid_days is null or p_valid_days not between 1 and 90 then
    raise exception 'Eine Einladung gilt 1 bis 90 Tage.';
  end if;
  if p_claims_member is not null then
    if not exists (
      select 1 from public.group_members
       where id = p_claims_member and group_id = p_group and user_id is null and status <> 'left'
    ) then
      raise exception 'Dieses Mitglied hat schon ein Konto oder gehört nicht zur Gruppe.';
    end if;
    p_max_uses := 1;
  end if;

  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.group_invites where code = v_code);
  end loop;

  insert into public.group_invites (group_id, code, created_by, expires_at, max_uses, claims_member_id)
  values (p_group, v_code, private.member_id(p_group), now() + make_interval(days => p_valid_days),
          p_max_uses, p_claims_member);
  return v_code;
end;
$$;

-- ---------------------------------------------------------------- Einladung prüfen (intern)
create function private.valid_invite(p_code text)
returns public.group_invites
language sql
stable
security definer
set search_path = ''
as $$
  select i.* from public.group_invites i
   where i.code = upper(btrim(p_code))
     and i.revoked_at is null
     and i.expires_at > now()
     and (i.max_uses is null or i.use_count < i.max_uses)
$$;
revoke all on function private.valid_invite(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- Vorschau vor dem Beitreten
create function public.preview_invite(p_code text)
returns table (group_name text, member_count integer, claims_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv public.group_invites;
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  v_inv := private.valid_invite(p_code);
  if v_inv.id is null then
    raise exception 'Diese Einladung gibt es nicht oder sie ist abgelaufen.';
  end if;
  return query
    select g.name,
           (select count(*)::integer from public.group_members m
             where m.group_id = g.id and m.status = 'active' and m.role <> 'guest'),
           (select m.display_name from public.group_members m where m.id = v_inv.claims_member_id)
      from public.groups g where g.id = v_inv.group_id;
end;
$$;

-- ---------------------------------------------------------------- Beitreten
create function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_inv public.group_invites;
  v_existing public.group_members;
begin
  if v_user is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;

  select * into v_inv from public.group_invites
   where code = upper(btrim(p_code)) for update;
  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.expires_at <= now()
     or (v_inv.max_uses is not null and v_inv.use_count >= v_inv.max_uses) then
    raise exception 'Diese Einladung gibt es nicht oder sie ist abgelaufen.';
  end if;

  select * into v_existing from public.group_members
   where group_id = v_inv.group_id and user_id = v_user;
  if v_existing.id is not null and v_existing.status <> 'left' then
    raise exception 'Du bist schon in dieser Gruppe.';
  end if;

  if v_inv.claims_member_id is not null then
    -- "Das bin ich": Konto übernimmt ein Mitglied ohne Konto samt Historie.
    if v_existing.id is not null then
      raise exception 'Du warst schon einmal in dieser Gruppe. Bitte einen Admin um Hilfe.';
    end if;
    update public.group_members
       set user_id = v_user, status = 'active', left_at = null,
           role = case when role = 'guest' then 'member' else role end
     where id = v_inv.claims_member_id and user_id is null;
    if not found then
      raise exception 'Dieses Mitglied wurde schon übernommen.';
    end if;
  elsif v_existing.id is not null then
    -- Wer früher gegangen ist, kommt mit seiner alten Mitgliedschaft zurück.
    update public.group_members
       set status = 'active', left_at = null, role = 'member', can_draw = false, joined_at = now()
     where id = v_existing.id;
  else
    insert into public.group_members (group_id, user_id) values (v_inv.group_id, v_user);
  end if;

  update public.group_invites set use_count = use_count + 1 where id = v_inv.id;
  return v_inv.group_id;
end;
$$;

-- ---------------------------------------------------------------- Einladung zurückziehen (Admins)
create function public.revoke_invite(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
begin
  select group_id into v_group from public.group_invites where id = p_invite;
  if v_group is null or not private.is_admin(v_group) then
    raise exception 'Nur Admins dürfen Einladungen zurückziehen.';
  end if;
  update public.group_invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite;
end;
$$;

-- ---------------------------------------------------------------- Rollen vergeben (Admins)
create function public.set_member_role(p_member uuid, p_role text, p_can_draw boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins dürfen Rollen vergeben.';
  end if;
  if p_role not in ('admin', 'member') then
    raise exception 'Unbekannte Rolle.';
  end if;
  if v_m.role = 'guest' or v_m.user_id is null then
    raise exception 'Gäste und Mitglieder ohne Konto bekommen keine Rolle.';
  end if;
  if v_m.role = 'admin' and p_role <> 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left' and id <> v_m.id
  ) then
    raise exception 'Eine Gruppe braucht mindestens einen Admin.';
  end if;
  update public.group_members set role = p_role, can_draw = coalesce(p_can_draw, false) where id = p_member;
end;
$$;

-- ---------------------------------------------------------------- Eigenen Namen in der Gruppe setzen
create function public.set_my_group_name(p_group uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.group_members
     set display_name = nullif(btrim(p_name), '')
   where id = private.member_id(p_group) and user_id = auth.uid();
  if not found then
    raise exception 'Du bist nicht in dieser Gruppe.';
  end if;
end;
$$;

-- ---------------------------------------------------------------- Restaurant anlegen oder finden
create function public.upsert_place(
  p_name text,
  p_address text default null,
  p_city text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_provider text default 'manual',
  p_provider_ref text default null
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
  if p_provider_ref is not null then
    select id into v_id from public.places where provider = p_provider and provider_ref = p_provider_ref;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  insert into public.places (name, address, city, lat, lng, provider, provider_ref, created_by)
  values (btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_city), ''), p_lat, p_lng,
          p_provider, p_provider_ref, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------- Rechte
revoke all on function public.create_group(text), public.create_invite(uuid, integer, integer, uuid),
  public.preview_invite(text), public.join_group(text), public.revoke_invite(uuid),
  public.set_member_role(uuid, text, boolean), public.set_my_group_name(uuid, text),
  public.upsert_place(text, text, text, double precision, double precision, text, text)
  from public, anon;
grant execute on function public.create_group(text), public.create_invite(uuid, integer, integer, uuid),
  public.preview_invite(text), public.join_group(text), public.revoke_invite(uuid),
  public.set_member_role(uuid, text, boolean), public.set_my_group_name(uuid, text),
  public.upsert_place(text, text, text, double precision, double precision, text, text)
  to authenticated, service_role;
