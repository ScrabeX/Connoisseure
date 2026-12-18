-- Korrekturen aus Toms Review von PR 78 (18.12.). Nur create or replace, alte Migrationen bleiben.

-- Kontaktdaten im gemeinsamen Katalog: nur leere Felder füllen, nie überschreiben.
CREATE OR REPLACE FUNCTION public.set_place_contact(p_place uuid, p_phone text DEFAULT NULL::text, p_website text DEFAULT NULL::text, p_opening_hours text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  update public.places set
    phone = coalesce(phone, nullif(left(btrim(p_phone), 40), '')),
    website = coalesce(website, nullif(left(btrim(p_website), 300), '')),
    opening_hours = coalesce(opening_hours, nullif(left(btrim(p_opening_hours), 300), '')),
    updated_at = now()
   where id = p_place;
  if not found then
    raise exception 'Unbekanntes Restaurant.';
  end if;
end;
$function$;

-- Überschreiben (upsert) und Löschen brauchen auch eine SELECT-Policy.
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.can_write_avatar(name));

-- "Kein Tisch": zurück in den Topf, setzt aber die nächste Ziehung aus.
CREATE OR REPLACE FUNCTION private.resolve_report(p_report uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports;
  v_e public.rotation_entries;
  v_group uuid;
  v_active integer;
  v_yes integer;
  v_no integer;
begin
  select * into v_rep from public.entry_reports where id = p_report for update;
  select * into v_e from public.rotation_entries where id = v_rep.entry_id for update;
  v_group := private.rotation_group(v_e.rotation_id);
  select count(*) into v_active from public.group_members
   where group_id = v_group and status = 'active' and role <> 'guest';
  select count(*) filter (where approve), count(*) filter (where not approve)
    into v_yes, v_no from public.entry_report_votes where report_id = p_report;

  if v_yes * 2 > v_active then
    update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
    update public.meals set status = 'cancelled'
     where entry_id = v_e.id and status in ('planned', 'confirmed');
    update public.meals set entry_id = null where entry_id = v_e.id and status = 'cancelled';
    update public.rotation_entries
       set state = case when v_rep.kind = 'no_table' then 'pot' else 'replace' end,
           sits_out_next = (v_rep.kind = 'no_table'), updated_at = now()
     where id = v_e.id;
  elsif v_no * 2 >= v_active then
    update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
  end if;
end;
$function$;

-- Gleiches Restaurant: wer zuerst kam, behält es.
CREATE OR REPLACE FUNCTION public.submit_entry(p_rotation uuid, p_place uuid, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_tickets_left integer;
  v_id uuid;
begin
  if v_m.role = 'guest' then
    raise exception 'Gäste geben keine Vorschläge ab.';
  end if;
  if v_r.status = 'finished' then
    raise exception 'Diese Rotation ist schon vorbei.';
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    raise exception 'Unbekanntes Restaurant.';
  end if;

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and member_id = v_m.id for update;

  if exists (select 1 from public.rotation_entries
              where rotation_id = v_r.id and place_id = p_place and id is distinct from v_e.id
                and state <> 'dropped') then
    raise exception 'Dieses Restaurant ist schon im Topf.';
  end if;

  select (select tickets_per_rotation from public.groups where id = v_r.group_id)
         - count(*) into v_tickets_left
    from public.ticket_uses where rotation_id = v_r.id and member_id = v_m.id;

  if v_e.id is null then
    if v_r.status = 'running' then
      if v_tickets_left <= 0 then
        raise exception 'Abgabe ist vorbei und dein Goldenes Ticket ist schon weg.';
      end if;
      insert into public.ticket_uses (rotation_id, member_id, reason, new_place_id)
      values (v_r.id, v_m.id, 'late', p_place);
    end if;
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, sits_out_next)
    values (v_r.id, v_m.id, p_place, btrim(p_note), v_r.status = 'running')
    returning id into v_id;
    perform private.refresh_rotation(v_r.id);
    return v_id;
  end if;

  if v_e.state <> 'pot' then
    raise exception 'Dein Vorschlag ist schon gezogen oder raus.';
  end if;
  if v_r.status = 'running' and v_e.place_id <> p_place then
    if v_tickets_left <= 0 then
      raise exception 'Dein Goldenes Ticket ist schon weg.';
    end if;
    insert into public.ticket_uses (rotation_id, member_id, reason, old_place_id, new_place_id)
    values (v_r.id, v_m.id, 'change', v_e.place_id, p_place);
  end if;
  update public.rotation_entries
     set place_id = p_place, note = btrim(p_note), updated_at = now()
   where id = v_e.id;
  return v_e.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.replace_entry(p_entry uuid, p_place uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rotation uuid;
begin
  select rotation_id into v_rotation from public.rotation_entries where id = p_entry;
  perform 1 from public.rotations where id = v_rotation for update;
  if exists (select 1 from public.rotation_entries
              where rotation_id = v_rotation and place_id = p_place and id is distinct from p_entry
                and state <> 'dropped') then
    raise exception 'Dieses Restaurant ist schon im Topf.';
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    raise exception 'Unbekanntes Restaurant.';
  end if;
  update public.rotation_entries e
     set place_id = p_place, note = btrim(p_note), state = 'pot', updated_at = now()
    from public.group_members m
   where e.id = p_entry and m.id = e.member_id and m.user_id = auth.uid() and e.state = 'replace';
  if not found then
    raise exception 'Nur eigene Vorschläge, die ersetzt werden müssen.';
  end if;
end;
$function$;

-- Mitglieder ohne Konto (Import, Testgruppe) können nicht bewerten und halten nichts auf.
CREATE OR REPLACE FUNCTION private.complete_meal_if_all_rated(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1 from public.meal_participants p
      join public.group_members m on m.id = p.member_id
     where p.meal_id = p_meal and m.status <> 'left'
       and (m.user_id is not null or m.role = 'guest')
       and not exists (select 1 from public.ratings r where r.meal_id = p_meal and r.member_id = p.member_id)
  ) then
    perform private.complete_meal(p_meal);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.handle_profile_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  for v_id in select id from public.group_members where user_id = old.id loop
    perform private.retire_member(v_id);
  end loop;
  -- Auch frühere (schon verlassene) Mitgliedschaften verlieren den Bezug zum Konto
  update public.group_members set user_id = null, display_name = 'Gelöschter User'
   where user_id = old.id;
  -- Sonderfressungen gehören nur dem Konto und gehen mit.
  delete from public.ratings where user_id = old.id and meal_id is null;
  return old;
end;
$function$;

-- Gezogen wird nur, wer aktiv ist (nicht pausiert, nicht gegangen).
CREATE OR REPLACE FUNCTION public.draw_rotation(p_rotation uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_skipped uuid[];
  v_meal uuid;
  v_mode text;
  v_date public.meal_dates;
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

  select scheduling into v_mode from public.groups where id = v_r.group_id;
  if v_mode = 'planned' then
    select * into v_date from public.meal_dates
     where rotation_id = v_r.id and status = 'open' order by starts_at limit 1 for update;
    if v_date.id is null then
      raise exception 'Erst einen Termin festlegen und abstimmen lassen.';
    end if;
  end if;

  select array_agg(id) into v_skipped from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and (away or sits_out_next);

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and not away and not sits_out_next
     and exists (select 1 from public.group_members gm where gm.id = rotation_entries.member_id and gm.status = 'active')
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                       where a.date_id = v_date.id and a.member_id = rotation_entries.member_id and a.available))
   order by random() limit 1;
  if v_e.id is null then
    -- Nur noch Aussetzer im Topf: dann dürfen sie doch
    select * into v_e from public.rotation_entries
     where rotation_id = v_r.id and state = 'pot' and not away
       and exists (select 1 from public.group_members gm where gm.id = rotation_entries.member_id and gm.status = 'active')
       and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                       where a.date_id = v_date.id and a.member_id = rotation_entries.member_id and a.available))
     order by random() limit 1;
  end if;
  if v_e.id is null then
    raise exception 'Im Topf ist nichts, was gezogen werden kann (oder niemand mit Vorschlag hat Zeit).';
  end if;

  update public.rotation_entries set state = 'drawn', updated_at = now() where id = v_e.id;
  update public.rotation_entries set sits_out_next = false
   where rotation_id = v_r.id and sits_out_next and id <> v_e.id;
  insert into public.draws (rotation_id, drawn_by, drawn_entry_id, skipped_entry_ids)
  values (v_r.id, v_m.id, v_e.id, coalesce(array_remove(v_skipped, v_e.id), '{}'));
  insert into public.meals (group_id, place_id, entry_id, host_member_id, reserved_for)
  values (v_r.group_id, v_e.place_id, v_e.id, v_e.member_id, v_date.starts_at)
  returning id into v_meal;
  if v_date.id is not null then
    update public.meal_dates set status = 'drawn', meal_id = v_meal where id = v_date.id;
  end if;
  return v_meal;
end;
$function$;

-- created_by würde geheime Vorschläge beim Sammeln verraten.
CREATE OR REPLACE FUNCTION public.upsert_place(p_name text, p_address text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_provider text DEFAULT 'manual'::text, p_provider_ref text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          p_provider, p_provider_ref, null)
  returning id into v_id;
  return v_id;
end;
$function$;

update public.places set created_by = null where created_by is not null;
