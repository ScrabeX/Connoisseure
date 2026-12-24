-- Korrekturen aus Toms Review vom 22.12. zu design_sync.

-- 1: Meldet die/der Ausgeloste selbst, gibt es nichts abzustimmen
CREATE OR REPLACE FUNCTION private.on_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = new.entry_id);
begin
  if new.kind <> 'veto' and exists (select 1 from public.meals where entry_id = v_e.id
       and host_member_id = new.reported_by and status in ('planned', 'confirmed')) then
    perform private.notify(private.rotation_group(v_e.rotation_id), 'report',
      '🚨 ' || (select name from public.places where id = v_e.place_id) || ' fällt aus',
      case new.kind when 'no_table' then 'Kein Tisch frei' else 'Gibt es nicht mehr' end
        || '. Es wird neu gezogen.', jsonb_build_object('report_id', new.id), null, new.reported_by);
    return new;
  end if;
  perform private.notify(private.rotation_group(v_e.rotation_id), 'report',
    '🚨 Meldung zu ' || (select name from public.places where id = v_e.place_id),
    case new.kind when 'no_table' then 'Kein Tisch frei' when 'closed' then 'Gibt es nicht mehr' else 'Veto' end
      || '. Stimm ab!', jsonb_build_object('report_id', new.id), null, new.reported_by);
  return new;
end;
$function$;

-- 2: Termin bleibt offen. 6: Ja-Stimme der/des Ausgelosten reicht, auch auf fremde Meldung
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

  if v_yes * 2 > v_active
     or (v_rep.kind <> 'veto' and exists (
           select 1 from public.meals ml join public.entry_report_votes v
               on v.report_id = p_report and v.member_id = ml.host_member_id and v.approve
            where ml.entry_id = v_e.id and ml.status in ('planned', 'confirmed'))) then
    update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
    -- Der Termin gilt weiter (wie bei skip_drawn)
    update public.meal_dates d set status = 'open', meal_id = null
     where d.meal_id in (select id from public.meals where entry_id = v_e.id and status in ('planned', 'confirmed'))
       and not exists (select 1 from public.meal_dates o where o.rotation_id = d.rotation_id and o.status = 'open');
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

-- 3: Runde endet, wenn der letzte Vorschlag rausfliegt. 4: Aktive vor Pausierten
CREATE OR REPLACE FUNCTION private.retire_member(p_member uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
  v_new uuid;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or v_m.status = 'left' then
    return;
  end if;
  update public.group_members
     set user_id = null, display_name = 'Gelöschter User', status = 'left', left_at = now(),
         role = case when role = 'guest' then 'guest' else 'member' end
   where id = v_m.id;
  -- Offene Vorschläge im Topf fliegen raus
  update public.rotation_entries e set state = 'dropped', updated_at = now()
    from public.rotations r
   where e.rotation_id = r.id and r.status <> 'finished'
     and e.member_id = v_m.id and e.state in ('pot', 'replace');
  perform private.refresh_rotation(r.id) from public.rotations r
   where r.group_id = v_m.group_id and r.status = 'running';
  -- Letzter Admin weg: das am längsten aktive Mitglied mit Konto wird Admin
  if v_m.role = 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left') then
    update public.group_members set role = 'admin'
     where id = (select id from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role = 'member'
                    and user_id is not null
                  order by (status = 'active') desc, joined_at limit 1)
    returning id into v_new;
    if v_new is not null then
      perform private.notify(v_m.group_id, 'role', 'Du bist jetzt Admin 👑',
        'Der letzte Admin ist gegangen. Du warst am längsten dabei und führst jetzt '
          || (select name from public.groups where id = v_m.group_id) || '.',
        '{}', array[v_new]);
    end if;
  end if;
  -- Allein in der Gruppe: Gruppe geht mit (Mitglieder ohne Konto aus dem Import zählen mit)
  if not exists (select 1 from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role <> 'guest') then
    delete from public.groups where id = v_m.group_id;
  end if;
end;
$function$;

-- 5: Ø-Note nur aus denselben Besuchen wie die Anzahl
CREATE OR REPLACE FUNCTION public.my_stats()
 RETURNS TABLE(visits integer, avg_given numeric, picks_drawn integer, solo integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    (select count(*)::integer from public.meal_participants p
       join public.group_members gm on gm.id = p.member_id and gm.user_id = auth.uid()
       join public.meals m on m.id = p.meal_id and m.status = 'completed'),
    (select round(avg((x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0)), 2)
       from public.ratings x
       join public.group_members gm on gm.id = x.member_id and gm.user_id = auth.uid()
       join public.meals m on m.id = x.meal_id and m.status = 'completed'
       join public.groups g on g.id = m.group_id),
    (select count(*)::integer from public.meals m
       join public.group_members gm on gm.id = m.host_member_id and gm.user_id = auth.uid()
      where m.status = 'completed'),
    (select count(*)::integer from public.ratings where user_id = auth.uid() and meal_id is null)
$function$;

-- 8: Datum nach deutscher Zeit
CREATE OR REPLACE FUNCTION public.save_solo_rating(p_place uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text, p_visibility text DEFAULT 'friends'::text, p_rating uuid DEFAULT NULL::uuid, p_visited_on date DEFAULT NULL::date)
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
  if coalesce(p_visibility, 'friends') not in ('friends', 'private') then
    raise exception 'Sichtbar für Freunde oder nur für dich.';
  end if;
  if p_visited_on > (now() at time zone 'Europe/Berlin')::date then
    raise exception 'Das Datum liegt in der Zukunft.';
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    raise exception 'Unbekanntes Restaurant.';
  end if;
  if p_rating is null then
    insert into public.ratings (user_id, place_id, food, service, ambience, value, comment, visibility, visited_on)
    values (auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment),
            case when p_visibility = 'private' then 'private' else 'friends' end, coalesce(p_visited_on, (now() at time zone 'Europe/Berlin')::date))
    returning id into v_id;
  else
    update public.ratings
       set place_id = p_place, food = p_food, service = p_service, ambience = p_ambience, value = p_value,
           comment = btrim(p_comment), visibility = case when p_visibility = 'private' then 'private' else 'friends' end,
           visited_on = coalesce(p_visited_on, visited_on), updated_at = now()
     where id = p_rating and user_id = auth.uid() and meal_id is null
    returning id into v_id;
    if v_id is null then
      raise exception 'Nur eigene Sonderfressungen.';
    end if;
  end if;
  return v_id;
end;
$function$;

-- 9: Nachricht „Du bist jetzt Admin“ lässt sich abschalten
alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event = any (array[
  'rotation_started', 'deadline_reminder', 'rotation_closed', 'meal_date', 'drawn', 'meal_confirmed',
  'meal_started', 'meal_completed', 'report', 'meal_day', 'friend', 'poke', 'rating_reminder', 'role', 'all']));
