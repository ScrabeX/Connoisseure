-- Abgleich mit dem App-Design (20.12.). Entscheidungen von Cerell am 20.12.:
-- 6 Fotos für alle, Topf schließt zur Frist oder per Admin, Meldung der/des Ausgelosten gilt sofort,
-- eigene Gruppenbewertungen dürfen in den Freunde-Feed.

-- ================================================================ Rollen: nur Admin und Mitglied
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

drop function public.set_deputy(uuid, timestamptz);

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
  -- Letzter Admin weg: das am längsten aktive Mitglied mit Konto wird Admin
  if v_m.role = 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left') then
    update public.group_members set role = 'admin'
     where id = (select id from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role = 'member'
                    and user_id is not null
                  order by joined_at limit 1)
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

alter table public.group_members drop column deputy_until;

-- ================================================================ Topf schließt zur Frist oder per Admin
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

create function public.close_pot(p_rotation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.close_pot(uuid) from public, anon;
grant execute on function public.close_pot(uuid) to authenticated, service_role;

-- ================================================================ Meldung der/des Ausgelosten gilt sofort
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
           select 1 from public.meals where entry_id = v_e.id and host_member_id = v_rep.reported_by
              and status in ('planned', 'confirmed'))) then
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

-- ================================================================ Länger weg mit Enddatum, Admin meldet für andere
alter table public.rotation_entries add column away_until timestamptz;

drop function public.set_entry_away(uuid, boolean);

create function public.set_entry_away(p_entry uuid, p_away boolean, p_until timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.rotation_entries;
begin
  select e.* into v_e from public.rotation_entries e where e.id = p_entry;
  if v_e.id is null or not (
       exists (select 1 from public.group_members m where m.id = v_e.member_id and m.user_id = auth.uid())
       or private.is_admin(private.rotation_group(v_e.rotation_id))) then
    raise exception 'Nur eigene Vorschläge, oder als Admin.';
  end if;
  if p_away and p_until is not null and p_until <= now() then
    raise exception 'Das Datum muss in der Zukunft liegen.';
  end if;
  update public.rotation_entries
     set away = coalesce(p_away, false), away_until = case when p_away then p_until end, updated_at = now()
   where id = p_entry;
end;
$$;
revoke all on function public.set_entry_away(uuid, boolean, timestamptz) from public, anon;
grant execute on function public.set_entry_away(uuid, boolean, timestamptz) to authenticated, service_role;

create function public.set_entry_sits_out(p_entry uuid, p_sits_out boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.rotation_entries;
begin
  select * into v_e from public.rotation_entries where id = p_entry;
  if v_e.id is null or not private.is_admin(private.rotation_group(v_e.rotation_id)) then
    raise exception 'Nur Admins.';
  end if;
  update public.rotation_entries set sits_out_next = coalesce(p_sits_out, false), updated_at = now() where id = p_entry;
end;
$$;
revoke all on function public.set_entry_sits_out(uuid, boolean) from public, anon;
grant execute on function public.set_entry_sits_out(uuid, boolean) to authenticated, service_role;

-- Ziehen beachtet das Enddatum von „länger weg“.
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
   where rotation_id = v_r.id and state = 'pot' and ((away and coalesce(away_until > now(), true)) or sits_out_next);

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and not (away and coalesce(away_until > now(), true)) and not sits_out_next
     and exists (select 1 from public.group_members gm where gm.id = rotation_entries.member_id and gm.status = 'active')
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                       where a.date_id = v_date.id and a.member_id = rotation_entries.member_id and a.available))
   order by random() limit 1;
  if v_e.id is null then
    -- Nur noch Aussetzer im Topf: dann dürfen sie doch
    select * into v_e from public.rotation_entries
     where rotation_id = v_r.id and state = 'pot' and not (away and coalesce(away_until > now(), true))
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

-- Gast-Link gilt bis zum nächsten Tag 12 Uhr
alter table public.guest_links alter column expires_at
  set default ((date_trunc('day', now() at time zone 'Europe/Berlin') + interval '1 day 12 hours') at time zone 'Europe/Berlin');

-- ================================================================ Gruppenbewertung im Freunde-Feed teilen
create function private.meal_completed(p_meal uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.meals where id = p_meal and status = 'completed')
$$;
revoke all on function private.meal_completed(uuid) from public, anon;
grant execute on function private.meal_completed(uuid) to authenticated, service_role;

drop policy ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated
  using (
    user_id = (select auth.uid())
    or (meal_id is not null and private.can_see_meal_ratings(meal_id))
    or (visibility in ('friends', 'public') and private.is_friend(user_id)
        and (meal_id is null or private.meal_completed(meal_id)))
  );

-- Eigene Gruppenbewertung für Freunde sichtbar machen (oder zurücknehmen). Sie sehen sie ab Abschluss.
create function public.set_rating_shared(p_rating uuid, p_shared boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ratings set visibility = case when p_shared then 'friends' else 'group' end, updated_at = now()
   where id = p_rating and user_id = auth.uid() and meal_id is not null;
  if not found then
    raise exception 'Nur eigene Bewertungen aus einem Festmahl.';
  end if;
end;
$$;
revoke all on function public.set_rating_shared(uuid, boolean) from public, anon;
grant execute on function public.set_rating_shared(uuid, boolean) to authenticated, service_role;

-- ================================================================ Solo-Festmahl mit Datum
alter table public.ratings add column visited_on date;

drop function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid);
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
  if p_visited_on > current_date + 1 then
    raise exception 'Das Datum liegt in der Zukunft.';
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    raise exception 'Unbekanntes Restaurant.';
  end if;
  if p_rating is null then
    insert into public.ratings (user_id, place_id, food, service, ambience, value, comment, visibility, visited_on)
    values (auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment),
            case when p_visibility = 'private' then 'private' else 'friends' end, coalesce(p_visited_on, current_date))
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
revoke all on function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date) from public, anon;
grant execute on function public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date) to authenticated, service_role;

update public.ratings set visited_on = rated_at::date where meal_id is null and visited_on is null;

-- ================================================================ Einladungsvorschau mit Gruppenbild
drop function public.preview_invite(text);
CREATE OR REPLACE FUNCTION public.preview_invite(p_code text)
 RETURNS TABLE(group_name text, member_count integer, claims_name text, group_avatar text)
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
           g.avatar_path
      from public.groups g where g.id = v_inv.group_id;
end;
$function$;
revoke all on function public.preview_invite(text) from public, anon;
grant execute on function public.preview_invite(text) to authenticated, service_role;

-- ================================================================ Statistik
-- Pro Mitglied einer Gruppe (optional nur eine Runde), nur abgeschlossene Festmähler, ohne Gäste.
-- strictness: eigene Note minus Schnitt der anderen am selben Abend (negativ = streng).
-- picks/pick_score: ausgeloste eigene Vorschläge und deren Gruppennote ("Wer sucht am besten aus?").
create function public.group_member_stats(p_group uuid, p_rotation uuid default null)
returns table (member_id uuid, name text, ratings integer, avg_given numeric, strictness numeric,
               picks integer, pick_score numeric)
language sql
stable
security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.group_member_stats(uuid, uuid) from public, anon;
grant execute on function public.group_member_stats(uuid, uuid) to authenticated, service_role;

-- Profil: über alle eigenen Gruppen
create function public.my_stats()
returns table (visits integer, avg_given numeric, picks_drawn integer, solo integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.meal_participants p
       join public.group_members gm on gm.id = p.member_id and gm.user_id = auth.uid()
       join public.meals m on m.id = p.meal_id and m.status = 'completed'),
    (select round(avg((x.food * g.weight_food + x.service * g.weight_service + x.ambience * g.weight_ambience + x.value * g.weight_value)
             / nullif(g.weight_food + g.weight_service + g.weight_ambience + g.weight_value, 0)), 2)
       from public.ratings x join public.meals m on m.id = x.meal_id join public.groups g on g.id = m.group_id
      where x.user_id = auth.uid()),
    (select count(*)::integer from public.meals m
       join public.group_members gm on gm.id = m.host_member_id and gm.user_id = auth.uid()
      where m.status = 'completed'),
    (select count(*)::integer from public.ratings where user_id = auth.uid() and meal_id is null)
$$;
revoke all on function public.my_stats() from public, anon;
grant execute on function public.my_stats() to authenticated, service_role;

-- ================================================================ Feinschliff
-- 6 Fotos für alle (Premium später 10)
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

-- Plädoyer höchstens 280 Zeichen
alter table public.rotation_entries drop constraint rotation_entries_note_check;
alter table public.rotation_entries add constraint rotation_entries_note_check
  check (char_length(btrim(note)) between 1 and 280);
