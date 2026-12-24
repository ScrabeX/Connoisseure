-- Rollen vereinfacht (Cerell, 15.12.): Admin, Member, Ausgeloster. Ziehende gibt es nicht mehr,
-- nur Admins ziehen. Ein Admin kann eine Vertretung benennen (deputy_until), die bis dahin alles
-- darf, was ein Admin darf, außer Rollen und Vertretungen vergeben und Admins entfernen.
-- "Ausgeloster" ist keine gespeicherte Rolle, sondern das Mitglied, dessen Vorschlag gezogen wurde (meals.host_member_id). Gäste (role = 'guest') bleiben für den Gast-Link.

alter table public.group_members add column deputy_until timestamptz;

-- Admin oder gerade Vertretung
create or replace function private.is_admin(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid())
       and ((m.role = 'admin' and m.status <> 'left') or (m.status = 'active' and m.deputy_until > now()))
  )
$$;

-- Nur echte Admins (Rollen und Vertretungen vergeben, Admins entfernen)
create function private.is_real_admin(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left' and m.role = 'admin'
  )
$$;
revoke all on function private.is_real_admin(uuid) from public, anon;
grant execute on function private.is_real_admin(uuid) to authenticated, service_role;

-- Vertretung benennen, bis p_until; p_until leer = Vertretung beenden
create function public.set_deputy(p_member uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or not private.is_real_admin(v_m.group_id) then
    raise exception 'Nur Admins benennen eine Vertretung.';
  end if;
  if p_until is not null and (v_m.status <> 'active' or v_m.user_id is null or v_m.role <> 'member') then
    raise exception 'Vertretung kann nur ein aktives Mitglied mit Konto sein.';
  end if;
  if p_until is not null and (p_until <= now() or p_until > now() + interval '1 year') then
    raise exception 'Die Vertretung gilt ab jetzt bis höchstens in einem Jahr.';
  end if;
  update public.group_members set deputy_until = p_until where id = p_member;
end;
$$;

-- Admins entfernt nur ein echter Admin
create or replace function public.remove_member(p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins dürfen Mitglieder entfernen.';
  end if;
  if v_m.role = 'admin' and not private.is_real_admin(v_m.group_id) then
    raise exception 'Admins entfernt nur ein Admin.';
  end if;
  if v_m.user_id = auth.uid() then
    raise exception 'Zum Gehen bitte "Gruppe verlassen" nutzen.';
  end if;
  perform private.retire_member(v_m.id);
end;
$$;

create or replace function public.create_group(p_name text)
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
  -- Wer gründet, ist Admin.
  insert into public.group_members (group_id, user_id, role)
  values (v_group, v_user, 'admin');
  return v_group;
end;
$$;

create or replace function public.join_group(p_code text)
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
       set status = 'active', left_at = null, role = 'member', joined_at = now()
     where id = v_existing.id;
  else
    insert into public.group_members (group_id, user_id) values (v_inv.group_id, v_user);
  end if;

  update public.group_invites set use_count = use_count + 1 where id = v_inv.id;
  return v_inv.group_id;
end;
$$;

drop function public.set_member_role(uuid, text, boolean);
create function public.set_member_role(p_member uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or not private.is_real_admin(v_m.group_id) then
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
  update public.group_members set role = p_role where id = p_member;
end;
$$;

create or replace function private.retire_member(p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or v_m.status = 'left' then
    return;
  end if;
  update public.group_members
     set user_id = null, display_name = 'Gelöschter User', status = 'left', left_at = now(),
         role = case when role = 'guest' then 'guest' else 'member' end, deputy_until = null
   where id = v_m.id;
  -- Offene Vorschläge im Topf fliegen raus
  update public.rotation_entries e set state = 'dropped', updated_at = now()
    from public.rotations r
   where e.rotation_id = r.id and r.status <> 'finished'
     and e.member_id = v_m.id and e.state in ('pot', 'replace');
  -- Letzter Admin weg: das am längsten aktive Mitglied mit Konto wird Admin
  if v_m.role = 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left') then
    update public.group_members set role = 'admin'
     where id = (select id from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role = 'member'
                    and user_id is not null
                  order by joined_at limit 1);
  end if;
end;
$$;

create or replace function public.start_rotation(p_group uuid, p_submit_until timestamptz default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members := private.my_active_member(p_group);
  v_g public.groups;
  v_until timestamptz := p_submit_until;
  v_id uuid;
begin
  if not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins starten eine Rotation.';
  end if;
  select * into v_g from public.groups where id = p_group;
  if exists (select 1 from public.rotations where group_id = p_group and status <> 'finished') then
    raise exception 'Es läuft schon eine Rotation.';
  end if;
  if v_until is null then
    v_until := ((current_date + v_g.default_deadline_days) + v_g.default_deadline_time)
               at time zone 'Europe/Berlin';
  end if;
  if v_until <= now() then
    raise exception 'Die Frist muss in der Zukunft liegen.';
  end if;
  insert into public.rotations (group_id, number, submit_until, created_by)
  values (p_group,
          coalesce((select max(number) from public.rotations where group_id = p_group), 0) + 1,
          v_until, v_m.id)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.draw_rotation(p_rotation uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_skipped uuid[];
  v_meal uuid;
begin
  if not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins ziehen.';
  end if;
  if v_r.status <> 'running' then
    raise exception 'Es wird noch gesammelt oder die Rotation ist vorbei.';
  end if;
  if exists (select 1 from public.rotation_entries
              where rotation_id = v_r.id and state in ('drawn', 'replace')) then
    raise exception 'Erst die laufende Fressung abschließen.';
  end if;

  select array_agg(id) into v_skipped from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and (away or sits_out_next);

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and not away and not sits_out_next
   order by random() limit 1;
  if v_e.id is null then
    -- Nur noch Aussetzer im Topf: dann dürfen sie doch
    select * into v_e from public.rotation_entries
     where rotation_id = v_r.id and state = 'pot' and not away
     order by random() limit 1;
  end if;
  if v_e.id is null then
    raise exception 'Im Topf ist nichts, was gezogen werden kann.';
  end if;

  update public.rotation_entries set state = 'drawn', updated_at = now() where id = v_e.id;
  update public.rotation_entries set sits_out_next = false
   where rotation_id = v_r.id and sits_out_next and id <> v_e.id;
  insert into public.draws (rotation_id, drawn_by, drawn_entry_id, skipped_entry_ids)
  values (v_r.id, v_m.id, v_e.id, coalesce(array_remove(v_skipped, v_e.id), '{}'));
  insert into public.meals (group_id, place_id, entry_id, host_member_id)
  values (v_r.group_id, v_e.place_id, v_e.id, v_e.member_id)
  returning id into v_meal;
  return v_meal;
end;
$$;

create or replace function public.confirm_meal(p_meal uuid, p_reserved_for timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meals;
  v_m public.group_members;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id <> v_m.id and not private.is_admin(v_m.group_id) then
    raise exception 'Nur wer gezogen wurde, bestätigt den Tisch.';
  end if;
  if v_meal.status <> 'planned' then
    raise exception 'Der Tisch ist schon bestätigt oder die Fressung läuft.';
  end if;
  update public.meals set status = 'confirmed', confirmed_at = now(), reserved_for = p_reserved_for
   where id = p_meal;
end;
$$;

create or replace function public.finish_meal(p_meal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meals;
  v_m public.group_members;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id <> v_m.id and not private.is_admin(v_m.group_id) then
    raise exception 'Nur der Ausgeloste oder Admins schließen ab.';
  end if;
  if v_meal.status <> 'running' then
    raise exception 'Diese Fressung läuft gerade nicht.';
  end if;
  perform private.complete_meal(p_meal);
end;
$$;

drop function private.can_draw(uuid);
alter table public.group_members drop column can_draw;

revoke all on function public.set_member_role(uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, text) to authenticated, service_role;
revoke all on function public.set_deputy(uuid, timestamptz) from public, anon;
grant execute on function public.set_deputy(uuid, timestamptz) to authenticated, service_role;
