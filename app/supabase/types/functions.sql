-- Automatisch erzeugt aus den Migrationen, nicht von Hand ändern und nicht ausführen. Siehe ./generate.mjs.
-- Zum Nachlesen: So sehen die Funktionen heute aus. Ändern geht nur mit einer neuen Migration.

CREATE OR REPLACE FUNCTION private.befriend(p_other uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.can_see_entry(p_entry uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.rotation_entries e
      join public.rotations r on r.id = e.rotation_id
     where e.id = p_entry
       and private.is_member(r.group_id)
       and (r.status <> 'collecting' or e.member_id = private.member_id(r.group_id))
  )
$function$;

CREATE OR REPLACE FUNCTION private.can_see_meal_ratings(p_meal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.meals m
     where m.id = p_meal and private.is_member(m.group_id)
       and (m.status = 'completed' or exists (
         select 1 from public.ratings r
          where r.meal_id = m.id and r.member_id = private.member_id(m.group_id)))
  )
$function$;

CREATE OR REPLACE FUNCTION private.can_write_avatar(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when (storage.foldername(p_name))[1] = (select auth.uid())::text then true
    when (storage.foldername(p_name))[1] = 'groups'
         and (storage.foldername(p_name))[2] ~ '^[0-9a-f-]{36}$'
      then private.is_admin(((storage.foldername(p_name))[2])::uuid)
    else false end
$function$;

CREATE OR REPLACE FUNCTION private.complete_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
  v_rotation uuid;
begin
  update public.meals set status = 'completed', completed_at = now()
   where id = p_meal and status = 'running' returning * into v_meal;
  if v_meal.entry_id is not null then
    update public.rotation_entries set state = 'done', updated_at = now()
     where id = v_meal.entry_id returning rotation_id into v_rotation;
    perform private.refresh_rotation(v_rotation);
  end if;
end;
$function$;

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

CREATE OR REPLACE FUNCTION private.cron_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_waiting integer := private.tick();
  v_url text := private.function_url('push');
begin
  if v_waiting > 0 and v_url is null then
    raise warning 'Push wartet, aber im Vault fehlt project_url (siehe README)';
  elsif v_waiting > 0 then
    perform net.http_post(
      url := v_url,
      body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', private.push_secret()),
      timeout_milliseconds := 10000);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.daily_cleanup()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from cron.job_run_details where start_time < now() - interval '7 days';
  delete from public.notifications where created_at < now() - interval '90 days';
$function$;

CREATE OR REPLACE FUNCTION private.expire_reports()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.entry_reports set status = 'rejected', resolved_at = now()
   where status = 'open' and created_at <= now() - interval '24 hours'
$function$;

CREATE OR REPLACE FUNCTION private.function_url(p_name text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret || '/functions/v1/' || p_name from vault.decrypted_secrets where name = 'project_url'
$function$;

CREATE OR REPLACE FUNCTION private.guest_link(p_token text)
 RETURNS guest_links
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select * from public.guest_links where token = p_token and expires_at > now()
$function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), ''), 'Neu')
  )
  on conflict (id) do nothing;
  return new;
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

CREATE OR REPLACE FUNCTION private.is_admin(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid())
       and m.role = 'admin' and m.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.is_friend(p_user uuid, p_any boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.friendships f
     where f.user_a = least(p_user, (select auth.uid())) and f.user_b = greatest(p_user, (select auth.uid()))
       and (p_any or f.status = 'accepted')
  )
$function$;

CREATE OR REPLACE FUNCTION private.is_member(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.meal_completed(p_meal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.meals where id = p_meal and status = 'completed')
$function$;

CREATE OR REPLACE FUNCTION private.meal_group(p_meal uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select group_id from public.meals where id = p_meal
$function$;

CREATE OR REPLACE FUNCTION private.member_id(p_group uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id from public.group_members m
   where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
$function$;

CREATE OR REPLACE FUNCTION private.member_name(p_member uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(m.display_name, p.display_name, 'Jemand')
    from public.group_members m left join public.profiles p on p.id = m.user_id
   where m.id = p_member
$function$;

CREATE OR REPLACE FUNCTION private.my_active_member(p_group uuid)
 RETURNS group_members
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members
   where group_id = p_group and user_id = auth.uid() and status = 'active';
  if v_m.id is null then
    raise exception 'Du bist nicht (aktiv) in dieser Gruppe.';
  end if;
  return v_m;
end;
$function$;

CREATE OR REPLACE FUNCTION private.notify(p_group uuid, p_event text, p_title text, p_body text, p_data jsonb DEFAULT '{}'::jsonb, p_members uuid[] DEFAULT NULL::uuid[], p_exclude uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.notifications (user_id, group_id, event, title, body, data)
  select m.user_id, p_group, p_event, p_title, p_body, p_data || jsonb_build_object('group_id', p_group, 'event', p_event)
    from public.group_members m
   where m.group_id = p_group and m.status = 'active' and m.user_id is not null
     and (p_members is null or m.id = any (p_members))
     and m.id is distinct from p_exclude
     and private.wants(m.user_id, p_group, p_event)
$function$;

CREATE OR REPLACE FUNCTION private.on_friendship()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_to uuid;
  v_from uuid;
begin
  if tg_op = 'INSERT' then
    v_from := new.requested_by;
    v_to := case when new.user_a = new.requested_by then new.user_b else new.user_a end;
  elsif old.status = 'pending' and new.status = 'accepted' then
    v_to := new.requested_by;
    v_from := case when new.user_a = new.requested_by then new.user_b else new.user_a end;
  else
    return new;
  end if;
  if private.wants(v_to, null, 'friend') then
    insert into public.notifications (user_id, event, title, body, data)
    values (v_to, 'friend',
      case when tg_op = 'INSERT' then '👋 Freundschaftsanfrage' else '🤝 Ihr seid jetzt Freunde' end,
      (select display_name from public.profiles where id = v_from)
        || case when tg_op = 'INSERT' then ' möchte dich als Freund.' else ' hat angenommen.' end,
      jsonb_build_object('event', 'friend', 'user_id', v_from));
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_meal_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_place text := (select name from public.places where id = new.place_id);
  v_data jsonb := jsonb_build_object('meal_id', new.id);
  v_parts uuid[];
begin
  if tg_op = 'INSERT' then
    if new.entry_id is null then
      return new;
    end if;
    perform private.notify(new.group_id, 'drawn', '🎉 Dein Vorschlag wurde gezogen!',
      'Kümmerst du dich um den Tisch bei ' || v_place || '?', v_data, array[new.host_member_id]);
    perform private.notify(new.group_id, 'drawn', '🎲 Gezogen: ' || v_place,
      private.member_name(new.host_member_id) || ' hat den Treffer. Tisch kommt bald.', v_data, null, new.host_member_id);
  elsif new.status is distinct from old.status then
    select array_agg(member_id) into v_parts from public.meal_participants where meal_id = new.id;
    if new.status = 'confirmed' then
      perform private.notify(new.group_id, 'meal_confirmed', '✅ Tisch steht: ' || v_place,
        coalesce(private.when_text(new.reserved_for), 'Bis bald!'), v_data, null, new.host_member_id);
    elsif new.status = 'running' then
      perform private.notify(new.group_id, 'meal_started', '🍴 Guten Appetit!',
        'Vergiss nicht zu bewerten: ' || v_place, v_data, v_parts);
    elsif new.status = 'completed' then
      perform private.notify(new.group_id, 'meal_completed', '🏁 ' || v_place || ' ist bewertet',
        'Schau dir an, wie es abgeschnitten hat 👀', v_data);
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_meal_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.notify(private.rotation_group(new.rotation_id), 'meal_date', '📅 Termin: ' || private.when_text(new.starts_at),
    'Bist du dabei? Sag kurz zu oder ab, sonst landest du nicht im Topf.',
    jsonb_build_object('date_id', new.id, 'rotation_id', new.rotation_id), null, new.created_by);
  return new;
end;
$function$;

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

CREATE OR REPLACE FUNCTION private.on_rotation_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.group_id, 'rotation_started', '🍽️ Neue Rotation!',
      'Wirf deinen Vorschlag in den Topf, bis ' || private.when_text(new.submit_until) || '.',
      jsonb_build_object('rotation_id', new.id), null, new.created_by);
  elsif old.status = 'collecting' and new.status = 'running' then
    perform private.notify(new.group_id, 'rotation_closed', '🔒 Der Topf ist zu',
      'Alle Vorschläge sind drin. Bald wird gezogen 🎲', jsonb_build_object('rotation_id', new.id));
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_rules_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_by uuid := private.member_id(new.id);
begin
  if (new.min_participants, new.tickets_per_rotation, new.default_deadline_days, new.default_deadline_time,
      new.reminder_offsets, new.weight_food, new.weight_service, new.weight_ambience, new.weight_value, new.scheduling)
     is distinct from
     (old.min_participants, old.tickets_per_rotation, old.default_deadline_days, old.default_deadline_time,
      old.reminder_offsets, old.weight_food, old.weight_service, old.weight_ambience, old.weight_value, old.scheduling) then
    perform private.notify(new.id, 'rules', '📜 Neue Spielregeln',
      coalesce(private.member_name(v_by), 'Ein Admin') || ' hat die Regeln von ' || new.name || ' geändert. Gilt ab sofort.',
      '{}', null, v_by);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.push_secret()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'
$function$;

CREATE OR REPLACE FUNCTION private.random_code()
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::integer, 1), '')
    from generate_series(1, 8)
$function$;

CREATE OR REPLACE FUNCTION private.refresh_rotation(p_rotation uuid)
 RETURNS rotations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations;
begin
  select * into v_r from public.rotations where id = p_rotation for update;
  if v_r.id is null then
    raise exception 'Diese Rotation gibt es nicht.';
  end if;

  if v_r.status = 'collecting' and not v_r.paused and v_r.submit_until <= now() then
    update public.rotations set status = 'running', started_at = now()
     where id = v_r.id returning * into v_r;
  end if;

  if v_r.status = 'running'
     and not exists (select 1 from public.rotation_entries e
                      where e.rotation_id = v_r.id and e.state in ('pot', 'drawn', 'replace'))
     and not exists (select 1 from public.meals m
                      join public.rotation_entries e on e.id = m.entry_id
                     where e.rotation_id = v_r.id and m.status in ('planned', 'confirmed', 'running')) then
    update public.rotations set status = 'finished', finished_at = now()
     where id = v_r.id returning * into v_r;
  end if;
  return v_r;
end;
$function$;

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

CREATE OR REPLACE FUNCTION private.rotation_group(p_rotation uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select group_id from public.rotations where id = p_rotation
$function$;

CREATE OR REPLACE FUNCTION private.shares_group(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members a
      join public.group_members b on b.group_id = a.group_id
     where a.user_id = (select auth.uid()) and a.status <> 'left'
       and b.user_id = p_user and b.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations;
  v_off interval;
  v_due interval[];
  v_meal public.meals;
begin
  -- Frist vorbei (oder alle haben abgegeben): Rotation startet
  for v_r in select * from public.rotations where status = 'collecting' and not paused and submit_until <= now() loop
    perform private.refresh_rotation(v_r.id);
  end loop;

  -- Erinnerungen vor der Frist an alle, die noch nichts abgegeben haben. Nur die gerade fällige
  -- wird verschickt; ältere (z. B. bei kurzer Frist) werden still als erledigt markiert.
  for v_r in select * from public.rotations where status = 'collecting' and not paused and submit_until > now() loop
    select array_agg(o order by o desc) into v_due
      from unnest((select reminder_offsets from public.groups where id = v_r.group_id)) o
     where v_r.submit_until - o <= now() and not (o = any (v_r.reminders_sent));
    if v_due is not null then
      update public.rotations set reminders_sent = reminders_sent || v_due where id = v_r.id;
      v_off := v_due[array_length(v_due, 1)];
      if v_r.submit_until - v_off > now() - interval '15 minutes' then
        perform private.notify(v_r.group_id, 'deadline_reminder', '⏰ Noch ' ||
            case when v_off >= interval '1 day' then extract(day from v_off)::int || case when v_off >= interval '2 days' then ' Tage' else ' Tag' end
                 when v_off >= interval '1 hour' then extract(hour from v_off)::int || case when v_off >= interval '2 hours' then ' Stunden' else ' Stunde' end
                 else extract(minute from v_off)::int || ' Minuten' end,
          'Dein Vorschlag fehlt noch im Topf 👀', jsonb_build_object('rotation_id', v_r.id),
          array(select m.id from public.group_members m
                 where m.group_id = v_r.group_id and m.role <> 'guest'
                   and not exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = m.id)));
      end if;
    end if;
  end loop;

  -- Am Tag der Fressung (3 Stunden vorher)
  for v_meal in select * from public.meals
                 where status in ('planned', 'confirmed') and not day_reminder_sent
                   and reserved_for is not null and reserved_for - interval '3 hours' <= now() loop
    update public.meals set day_reminder_sent = true where id = v_meal.id;
    if v_meal.reserved_for > now() then
      perform private.notify(v_meal.group_id, 'meal_day', '🍽️ Heute: ' || (select name from public.places where id = v_meal.place_id),
        'Um ' || to_char(v_meal.reserved_for at time zone 'Europe/Berlin', 'HH24:MI') || ' Uhr. Hunger? 😋',
        jsonb_build_object('meal_id', v_meal.id));
    end if;
  end loop;

  -- Bewertung fehlt: 12 Stunden nach dem Start, einmal
  for v_meal in select * from public.meals
                 where status = 'running' and not rating_reminder_sent and started_at <= now() - interval '12 hours' loop
    update public.meals set rating_reminder_sent = true where id = v_meal.id;
    perform private.notify(v_meal.group_id, 'rating_reminder', '⭐ Deine Bewertung fehlt noch',
      'Wie war es bei ' || (select name from public.places where id = v_meal.place_id) || '?',
      jsonb_build_object('meal_id', v_meal.id),
      array(select p.member_id from public.meal_participants p
             where p.meal_id = v_meal.id
               and not exists (select 1 from public.ratings r where r.meal_id = v_meal.id and r.member_id = p.member_id)));
  end loop;

  return (select count(*) from public.notifications where sent_at is null)::integer;
end;
$function$;

CREATE OR REPLACE FUNCTION private.valid_invite(p_code text)
 RETURNS group_invites
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.* from public.group_invites i
   where i.code = upper(btrim(p_code))
     and i.revoked_at is null
     and i.expires_at > now()
     and (i.max_uses is null or i.use_count < i.max_uses)
$function$;

CREATE OR REPLACE FUNCTION private.wants(p_user uuid, p_group uuid, p_event text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and event = p_event),
    (select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and event = 'all'),
    (select enabled from public.notification_prefs where user_id = p_user and group_id is null and event = p_event),
    (select enabled from public.notification_prefs where user_id = p_user and group_id is null and event = 'all'),
    true)
$function$;

CREATE OR REPLACE FUNCTION private.when_text(p_at timestamp with time zone)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select to_char(p_at at time zone 'Europe/Berlin', 'DD.MM. "um" HH24:MI "Uhr"')
$function$;

CREATE OR REPLACE FUNCTION public.add_friend_by_code(p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_other uuid;
begin
  select id into v_other from public.profiles where friend_code = upper(btrim(p_code)) and deleted_at is null;
  if v_other is null then
    raise exception 'Diesen Freundescode gibt es nicht.';
  end if;
  return private.befriend(v_other);
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_friend_from_group(p_member uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or v_m.user_id is null or v_m.status = 'left' or not private.is_member(v_m.group_id) then
    raise exception 'Diese Person kannst du nicht hinzufügen.';
  end if;
  return private.befriend(v_m.user_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_meal_guest(p_meal uuid, p_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.add_rating_photo(p_rating uuid, p_path text, p_thumb_path text DEFAULT NULL::text, p_course text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.ratings;
  v_limit integer := 6;
  v_count integer;
  v_prefix text;
  v_id uuid;
begin
  select * into v_r from public.ratings where id = p_rating for update;
  if v_r.id is null or v_r.user_id is distinct from auth.uid() then
    raise exception 'Fotos nur zur eigenen Bewertung.';
  end if;
  v_prefix := auth.uid()::text || '/' || p_rating::text || '/';
  if left(p_path, length(v_prefix)) <> v_prefix
     or (p_thumb_path is not null and left(p_thumb_path, length(v_prefix)) <> v_prefix) then
    raise exception 'Falscher Speicherort für das Foto.';
  end if;
  if exists (select 1 from public.meals m join public.groups g on g.id = m.group_id
              where m.id = v_r.meal_id and g.premium_until > now()) then
    v_limit := 10;
  end if;
  select count(*) into v_count from public.rating_photos where rating_id = p_rating;
  if v_count >= v_limit then
    raise exception 'Mehr als % Fotos gehen nicht.', v_limit;
  end if;
  insert into public.rating_photos (rating_id, path, thumb_path, course, position)
  values (p_rating, p_path, p_thumb_path, p_course, v_count)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.answer_friend(p_user uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.answer_meal_date(p_date uuid, p_available boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_d public.meal_dates;
  v_m public.group_members;
begin
  select * into v_d from public.meal_dates where id = p_date;
  if v_d.id is null then
    raise exception 'Diesen Termin gibt es nicht.';
  end if;
  v_m := private.my_active_member(private.rotation_group(v_d.rotation_id));
  if v_d.status <> 'open' then
    raise exception 'Für diesen Termin wurde schon gezogen.';
  end if;
  insert into public.meal_date_answers (date_id, member_id, available)
  values (p_date, v_m.id, coalesce(p_available, false))
  on conflict (date_id, member_id) do update set available = excluded.available, answered_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
  v_m public.group_members;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_meal.group_id) then
    raise exception 'Nur der Ausgeloste oder Admins.';
  end if;
  if v_meal.status not in ('planned', 'confirmed', 'running') then
    raise exception 'Die Fressung ist schon vorbei.';
  end if;
  if exists (select 1 from public.ratings where meal_id = p_meal) then
    raise exception 'Es gibt schon Bewertungen. Schließt die Fressung lieber ab.';
  end if;
  update public.meals set status = 'cancelled', entry_id = null where id = p_meal;
  if v_meal.entry_id is not null then
    update public.rotation_entries set state = 'pot', updated_at = now() where id = v_meal.entry_id;
    update public.meal_dates set status = 'cancelled' where meal_id = p_meal;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_push_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_secret is not null and p_secret = private.push_secret()
$function$;

CREATE OR REPLACE FUNCTION public.claim_notifications(p_limit integer DEFAULT 500)
 RETURNS SETOF notifications
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.notifications n set sent_at = now()
   where n.id in (select id from public.notifications where sent_at is null
                   order by created_at limit p_limit for update skip locked)
  returning n.*
$function$;

CREATE OR REPLACE FUNCTION public.close_pot(p_rotation uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    raise exception 'Nur Admins schließen den Topf.';
  end if;
  if v_r.status <> 'collecting' then
    raise exception 'Der Topf ist schon zu.';
  end if;
  if not exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'pot') then
    raise exception 'Im Topf ist noch nichts.';
  end if;
  update public.rotations set status = 'running', started_at = now(), paused = false where id = v_r.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_meal(p_meal uuid, p_reserved_for timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.create_group(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.create_invite(p_group uuid, p_max_uses integer DEFAULT NULL::integer, p_valid_days integer DEFAULT 14, p_claims_member uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_rating_photo(p_photo uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.rating_photos p
   using public.ratings r
   where p.id = p_photo and r.id = p.rating_id and r.user_id = auth.uid();
  if not found then
    raise exception 'Nur eigene Fotos.';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_solo_rating(p_rating uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.ratings where id = p_rating and user_id = auth.uid() and meal_id is null;
  if not found then
    raise exception 'Nur eigene Sonderfressungen.';
  end if;
end;
$function$;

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
   where rotation_id = v_r.id and state = 'pot' and sits_out_next;

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and not sits_out_next
     and exists (select 1 from public.group_members gm where gm.id = rotation_entries.member_id and gm.status = 'active')
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                       where a.date_id = v_date.id and a.member_id = rotation_entries.member_id and a.available))
   order by random() limit 1;
  if v_e.id is null then
    -- Nur noch Aussetzer im Topf: dann dürfen sie doch
    select * into v_e from public.rotation_entries
     where rotation_id = v_r.id and state = 'pot'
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

CREATE OR REPLACE FUNCTION public.finish_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.group_member_stats(p_group uuid, p_rotation uuid DEFAULT NULL::uuid)
 RETURNS TABLE(member_id uuid, name text, ratings integer, avg_given numeric, strictness numeric, picks integer, pick_score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with g as (select * from public.groups where id = p_group and private.is_member(p_group)),
  ms as (
    select m.id meal_id, m.host_member_id
      from g join public.meals m on m.group_id = g.id and m.status = 'completed'
      left join public.rotation_entries e on e.id = m.entry_id
     where p_rotation is null or e.rotation_id = p_rotation
  ),
  r as (
    select x.meal_id, x.member_id,
           (x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0) as s
      from g join ms on true
      join public.ratings x on x.meal_id = ms.meal_id
      join public.group_members gm on gm.id = x.member_id and gm.role <> 'guest'
  ),
  meal_avg as (select meal_id, avg(s) s, count(*) n, sum(s) total from r group by meal_id),
  per as (
    select r.member_id, count(*)::integer ratings, round(avg(r.s), 2) avg_given,
           round(avg(r.s - (ma.total - r.s) / nullif(ma.n - 1, 0)), 2) strictness
      from r join meal_avg ma using (meal_id) group by r.member_id
  ),
  pk as (
    select ms.host_member_id member_id, count(*)::integer picks, round(avg(ma.s), 2) pick_score
      from ms join meal_avg ma using (meal_id) group by ms.host_member_id
  )
  select gm.id, private.member_name(gm.id), coalesce(per.ratings, 0), per.avg_given, per.strictness,
         coalesce(pk.picks, 0), pk.pick_score
    from g join public.group_members gm on gm.group_id = g.id and gm.role <> 'guest'
    left join per on per.member_id = gm.id
    left join pk on pk.member_id = gm.id
   where gm.status <> 'left' or per.ratings is not null or pk.picks is not null
$function$;

CREATE OR REPLACE FUNCTION public.group_place_scores(p_group uuid, p_rotation uuid DEFAULT NULL::uuid)
 RETURNS TABLE(place_id uuid, name text, visits integer, ratings integer, score numeric, ranking_score numeric, last_visit timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with g as (select * from public.groups where id = p_group and private.is_member(p_group)),
  r as (
    select m.place_id, m.id meal_id, m.completed_at, gm.role = 'guest' as guest,
           (x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0) as s
      from g
      join public.meals m on m.group_id = g.id and m.status = 'completed'
      join public.ratings x on x.meal_id = m.id
      left join public.group_members gm on gm.id = x.member_id
     where p_rotation is null or m.entry_id in (select id from public.rotation_entries where rotation_id = p_rotation)
  )
  select r.place_id, p.name, count(distinct r.meal_id)::integer, count(*)::integer,
         round(avg(r.s), 2), round(avg(r.s) filter (where not r.guest), 2), max(r.completed_at)
    from r join public.places p on p.id = r.place_id
   group by r.place_id, p.name
   order by 6 desc nulls last
$function$;

CREATE OR REPLACE FUNCTION public.guest_meal(p_token text)
 RETURNS TABLE(place_name text, place_city text, group_name text, guest_name text, meal_status text, food numeric, service numeric, ambience numeric, value numeric, comment text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.health()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select 'ok'::text $function$;

CREATE OR REPLACE FUNCTION public.join_group(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.leave_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_member uuid := private.member_id(p_group);
begin
  if v_member is null then
    raise exception 'Du bist nicht in dieser Gruppe.';
  end if;
  perform private.retire_member(v_member);
end;
$function$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$function$;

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

CREATE OR REPLACE FUNCTION public.poke_member(p_rotation uuid, p_member uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
  v_me public.group_members;
begin
  if v_r.id is null then
    raise exception 'Diese Rotation gibt es nicht.';
  end if;
  v_me := private.my_active_member(v_r.group_id);
  if v_r.status <> 'collecting' then
    raise exception 'Anstupsen geht nur beim Sammeln.';
  end if;
  if p_member = v_me.id or not exists (select 1 from public.group_members
      where id = p_member and group_id = v_r.group_id and status = 'active' and role <> 'guest') then
    raise exception 'Diese Person kannst du nicht anstupsen.';
  end if;
  if exists (select 1 from public.rotation_entries where rotation_id = p_rotation and member_id = p_member) then
    raise exception 'Hat schon abgegeben.';
  end if;
  insert into public.pokes (rotation_id, from_member, to_member) values (p_rotation, v_me.id, p_member)
  on conflict do nothing;
  if not found then
    raise exception 'Du hast schon angestupst.';
  end if;
  perform private.notify(v_r.group_id, 'poke', '👉 Stups von ' || private.member_name(v_me.id),
    'Dein Vorschlag fehlt noch im Topf!', jsonb_build_object('rotation_id', p_rotation), array[p_member]);
end;
$function$;

CREATE OR REPLACE FUNCTION public.preview_invite(p_code text)
 RETURNS TABLE(group_name text, member_count integer, claims_name text, group_avatar text, invited_by text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
           (select m.display_name from public.group_members m where m.id = v_inv.claims_member_id),
           g.avatar_path,
           private.member_name(v_inv.created_by)
      from public.groups g where g.id = v_inv.group_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.rate_meal(p_meal uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.register_push_device(p_token text, p_platform text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  insert into public.push_devices (user_id, expo_token, platform) values (auth.uid(), p_token, p_platform)
  on conflict (expo_token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_entry(p_entry uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = p_entry);
begin
  if v_e.id is null or not private.is_admin(private.rotation_group(v_e.rotation_id)) then
    raise exception 'Nur Admins nehmen Vorschläge aus dem Topf.';
  end if;
  if v_e.state not in ('pot', 'replace') then
    raise exception 'Der Vorschlag ist nicht mehr im Topf.';
  end if;
  update public.rotation_entries set state = 'dropped', updated_at = now() where id = p_entry;
  perform private.refresh_rotation(v_e.rotation_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_member(p_member uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins dürfen Mitglieder entfernen.';
  end if;
  if v_m.user_id = auth.uid() then
    raise exception 'Zum Gehen bitte "Gruppe verlassen" nutzen.';
  end if;
  perform private.retire_member(v_m.id);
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

CREATE OR REPLACE FUNCTION public.report_entry(p_entry uuid, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_e public.rotation_entries;
  v_m public.group_members;
  v_id uuid;
begin
  select * into v_e from public.rotation_entries where id = p_entry;
  if v_e.id is null then
    raise exception 'Diesen Vorschlag gibt es nicht.';
  end if;
  v_m := private.my_active_member(private.rotation_group(v_e.rotation_id));
  if v_m.role = 'guest' then
    raise exception 'Gäste können nichts melden.';
  end if;
  if v_e.state <> 'drawn' or not exists (
    select 1 from public.meals where entry_id = v_e.id and status in ('planned', 'confirmed')) then
    raise exception 'Melden geht nur, solange die gezogene Fressung noch nicht läuft.';
  end if;
  if p_kind not in ('no_table', 'closed', 'veto') then
    raise exception 'Unbekannte Meldung.';
  end if;
  if p_kind <> 'veto' and not exists (
    select 1 from public.meals where entry_id = v_e.id and status in ('planned', 'confirmed')
       and host_member_id = v_m.id) then
    raise exception 'Kein Tisch oder geschlossen meldet die/der Ausgeloste. Du kannst ein Veto einlegen.';
  end if;
  if exists (select 1 from public.entry_reports where entry_id = p_entry and status = 'open') then
    raise exception 'Dazu läuft schon eine Abstimmung.';
  end if;
  insert into public.entry_reports (entry_id, kind, reported_by) values (p_entry, p_kind, v_m.id)
  returning id into v_id;
  insert into public.entry_report_votes (report_id, member_id, approve) values (v_id, v_m.id, true);
  perform private.resolve_report(v_id);
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_invite(p_invite uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_group uuid;
begin
  select group_id into v_group from public.group_invites where id = p_invite;
  if v_group is null or not private.is_admin(v_group) then
    raise exception 'Nur Admins dürfen Einladungen zurückziehen.';
  end if;
  update public.group_invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite;
end;
$function$;

CREATE OR REPLACE FUNCTION public.rotation_submitters(p_rotation uuid)
 RETURNS TABLE(member_id uuid, submitted_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.member_id, e.submitted_at from public.rotation_entries e
   where e.rotation_id = p_rotation and private.is_member(private.rotation_group(p_rotation))
$function$;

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

CREATE OR REPLACE FUNCTION public.set_meal_date(p_rotation uuid, p_starts_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_id uuid;
begin
  if not private.is_admin(v_r.group_id) then
    raise exception 'Nur Admins legen den Termin fest.';
  end if;
  if v_r.status = 'finished' then
    raise exception 'Diese Rotation ist schon vorbei.';
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'Der Termin muss in der Zukunft liegen.';
  end if;
  update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  insert into public.meal_dates (rotation_id, starts_at, created_by) values (v_r.id, p_starts_at, v_m.id)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_member_role(p_member uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  update public.group_members set role = p_role where id = p_member;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_my_group_name(p_group uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.group_members
     set display_name = nullif(btrim(p_name), '')
   where id = private.member_id(p_group) and user_id = auth.uid();
  if not found then
    raise exception 'Du bist nicht in dieser Gruppe.';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_my_locale(p_locale text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if p_locale not in ('de', 'en') then
    raise exception 'Unbekannte Sprache.';
  end if;
  update public.profiles set locale = p_locale where id = auth.uid();
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_notification_pref(p_event text, p_enabled boolean, p_group uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if p_group is not null and not private.is_member(p_group) then
    raise exception 'Du bist nicht in dieser Gruppe.';
  end if;
  insert into public.notification_prefs (user_id, group_id, event, enabled)
  values (auth.uid(), p_group, p_event, coalesce(p_enabled, true))
  on conflict (user_id, group_id, event) do update set enabled = excluded.enabled;
end;
$function$;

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

CREATE OR REPLACE FUNCTION public.set_rating_shared(p_rating uuid, p_shared boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.ratings set visibility = case when p_shared then 'friends' else 'group' end, updated_at = now()
   where id = p_rating and user_id = auth.uid() and meal_id is not null;
  if not found then
    raise exception 'Nur eigene Bewertungen aus einem Festmahl.';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_rotation_deadline(p_rotation uuid, p_submit_until timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
begin
  if v_r.id is null or not private.is_admin(v_r.group_id) then
    raise exception 'Nur Admins steuern die Rotation.';
  end if;
  if v_r.status <> 'collecting' then
    raise exception 'Die Frist lässt sich nur beim Sammeln ändern.';
  end if;
  if p_submit_until is null or p_submit_until <= now() + interval '10 minutes' then
    raise exception 'Die Frist muss in der Zukunft liegen.';
  end if;
  -- Erinnerungen, die noch vor der neuen Frist liegen, kommen wieder
  update public.rotations set submit_until = p_submit_until,
         reminders_sent = array(select o from unnest(reminders_sent) o where p_submit_until - o <= now())
   where id = p_rotation;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_rotation_paused(p_rotation uuid, p_paused boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
begin
  if v_r.id is null or not private.is_admin(v_r.group_id) then
    raise exception 'Nur Admins steuern die Rotation.';
  end if;
  if v_r.status = 'finished' then
    raise exception 'Die Rotation ist schon fertig.';
  end if;
  update public.rotations set paused = coalesce(p_paused, false) where id = p_rotation;
  if not coalesce(p_paused, false) then
    perform private.refresh_rotation(p_rotation);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.skip_drawn(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
  v_m public.group_members;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null or v_meal.entry_id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id <> v_m.id and not private.is_admin(v_meal.group_id) then
    raise exception 'Nur der Ausgeloste oder Admins.';
  end if;
  if v_meal.status not in ('planned', 'confirmed') then
    raise exception 'Die Fressung läuft schon oder ist vorbei.';
  end if;
  update public.meals set status = 'cancelled', entry_id = null where id = p_meal;
  update public.rotation_entries set state = 'pot', sits_out_next = true, updated_at = now()
   where id = v_meal.entry_id;
  -- Bei Terminen: der Termin gilt weiter, der Ausgeloste hat abgesagt
  update public.meal_dates d set status = 'open', meal_id = null
   where d.meal_id = p_meal
     and not exists (select 1 from public.meal_dates o where o.rotation_id = d.rotation_id and o.status = 'open');
  insert into public.meal_date_answers (date_id, member_id, available)
  select d.id, v_meal.host_member_id, false from public.meal_dates d where d.status = 'open'
     and d.rotation_id = (select rotation_id from public.rotation_entries where id = v_meal.entry_id)
  on conflict (date_id, member_id) do update set available = false, answered_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_meal(p_meal uuid, p_participants uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
  v_m public.group_members;
  v_ids uuid[];
  v_min smallint;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id <> v_m.id then
    raise exception 'Nur wer gezogen wurde, startet die Fressung.';
  end if;
  if v_meal.status not in ('planned', 'confirmed') then
    raise exception 'Diese Fressung läuft schon oder ist vorbei.';
  end if;

  select array_agg(distinct id) into v_ids from public.group_members
   where group_id = v_meal.group_id and status <> 'left'
     and (id = any (coalesce(p_participants, '{}')) or id = v_m.id);
  if cardinality(v_ids) < cardinality(array(select distinct unnest(coalesce(p_participants, '{}') || v_m.id))) then
    raise exception 'Mindestens eine Person ist nicht in der Gruppe.';
  end if;
  select min_participants into v_min from public.groups where id = v_meal.group_id;
  if cardinality(v_ids) < v_min then
    raise exception 'Ihr müsst mindestens % sein.', v_min;
  end if;

  insert into public.meal_participants (meal_id, member_id) select p_meal, unnest(v_ids);
  update public.meals set status = 'running', started_at = now() where id = p_meal;
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_rotation(p_group uuid, p_submit_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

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

CREATE OR REPLACE FUNCTION public.submit_guest_rating(p_token text, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.unregister_push_device(p_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.push_devices where expo_token = p_token and user_id = auth.uid()
$function$;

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

CREATE OR REPLACE FUNCTION public.vote_report(p_report uuid, p_approve boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports;
  v_m public.group_members;
begin
  select * into v_rep from public.entry_reports where id = p_report;
  if v_rep.id is null then
    raise exception 'Diese Meldung gibt es nicht.';
  end if;
  v_m := private.my_active_member(
    private.rotation_group((select rotation_id from public.rotation_entries where id = v_rep.entry_id)));
  if v_m.role = 'guest' then
    raise exception 'Gäste stimmen nicht ab.';
  end if;
  if v_rep.status <> 'open' or v_rep.created_at <= now() - interval '24 hours' then
    raise exception 'Die Abstimmung ist schon entschieden.';
  end if;
  insert into public.entry_report_votes (report_id, member_id, approve)
  values (p_report, v_m.id, coalesce(p_approve, false))
  on conflict (report_id, member_id) do update set approve = excluded.approve, voted_at = now();
  perform private.resolve_report(p_report);
  return (select status from public.entry_reports where id = p_report);
end;
$function$;

CREATE OR REPLACE FUNCTION public.withdraw_report(p_report uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports := (select r from public.entry_reports r where r.id = p_report);
  v_m public.group_members;
begin
  if v_rep.id is null then
    raise exception 'Diese Meldung gibt es nicht.';
  end if;
  v_m := private.my_active_member(private.rotation_group((select rotation_id from public.rotation_entries where id = v_rep.entry_id)));
  if v_rep.reported_by is distinct from v_m.id then
    raise exception 'Nur wer gemeldet hat, kann zurückziehen.';
  end if;
  if v_rep.status <> 'open' then
    raise exception 'Die Abstimmung ist schon entschieden.';
  end if;
  update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
end;
$function$;
