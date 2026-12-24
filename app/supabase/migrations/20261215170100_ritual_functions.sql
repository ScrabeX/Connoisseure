-- Spielregeln des Rituals als Funktionen, dazu Gruppe verlassen, Mitglied entfernen und
-- Konto löschen. Alle laufen als security definer und prüfen selbst, wer was darf.

-- ---------------------------------------------------------------- interne Helfer
-- Mein aktives Mitglied in einer Gruppe, sonst Fehler.
create function private.my_active_member(p_group uuid)
returns public.group_members
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- Frist vorbei oder alle haben abgegeben: Sammeln endet, es wird gezogen.
-- Topf leer und keine Fressung mehr offen: Rotation fertig.
create function private.refresh_rotation(p_rotation uuid)
returns public.rotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.rotations;
begin
  select * into v_r from public.rotations where id = p_rotation for update;
  if v_r.id is null then
    raise exception 'Diese Rotation gibt es nicht.';
  end if;

  if v_r.status = 'collecting' and not v_r.paused and (
       v_r.submit_until <= now()
       or not exists (
         select 1 from public.group_members m
          where m.group_id = v_r.group_id and m.status = 'active' and m.role <> 'guest'
            and not exists (select 1 from public.rotation_entries e
                             where e.rotation_id = v_r.id and e.member_id = m.id))
     ) then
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
$$;

-- Wer geht oder sein Konto löscht, bleibt in der Historie als "Gelöschter User".
create function private.retire_member(p_member uuid)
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
         role = case when role = 'guest' then 'guest' else 'member' end, can_draw = false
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
  -- Niemand darf mehr ziehen: der neue oder älteste Admin übernimmt
  if v_m.can_draw and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and can_draw and status <> 'left') then
    update public.group_members set can_draw = true
     where id = (select id from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role = 'admin'
                  order by joined_at limit 1);
  end if;
end;
$$;

-- Profil wird gelöscht (Konto gelöscht, auch im Dashboard): erst alle Mitgliedschaften abgeben.
create function private.handle_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select id from public.group_members where user_id = old.id loop
    perform private.retire_member(v_id);
  end loop;
  -- Auch frühere (schon verlassene) Mitgliedschaften verlieren den Bezug zum Konto
  update public.group_members set user_id = null, display_name = 'Gelöschter User'
   where user_id = old.id;
  return old;
end;
$$;

create trigger before_profile_delete
  before delete on public.profiles
  for each row execute function private.handle_profile_delete();

revoke all on function private.my_active_member(uuid), private.refresh_rotation(uuid),
  private.retire_member(uuid), private.handle_profile_delete() from public, anon, authenticated;

-- ---------------------------------------------------------------- Gruppe verlassen / entfernen / Konto löschen
create function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid := private.member_id(p_group);
begin
  if v_member is null then
    raise exception 'Du bist nicht in dieser Gruppe.';
  end if;
  perform private.retire_member(v_member);
end;
$$;

create function public.remove_member(p_member uuid)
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
  if v_m.user_id = auth.uid() then
    raise exception 'Zum Gehen bitte "Gruppe verlassen" nutzen.';
  end if;
  perform private.retire_member(v_m.id);
end;
$$;

-- Löscht das eigene Konto. Bewertungen bleiben als "Gelöschter User", Merkliste und Profil sind weg.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------- Rotation starten
create function public.start_rotation(p_group uuid, p_submit_until timestamptz default null)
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
  if not (v_m.can_draw or v_m.role = 'admin') then
    raise exception 'Nur Admins und Ziehende starten eine Rotation.';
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

-- ---------------------------------------------------------------- Vorschlag abgeben oder ändern
-- Beim Sammeln frei änderbar. Danach kostet Ändern oder zu spät Abgeben ein Goldenes Ticket;
-- wer zu spät abgibt, setzt außerdem die nächste Ziehung aus.
create function public.submit_entry(p_rotation uuid, p_place uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Bin gerade weg: Vorschlag bleibt im Topf, wird aber nicht gezogen.
create function public.set_entry_away(p_entry uuid, p_away boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.rotation_entries e set away = coalesce(p_away, false), updated_at = now()
    from public.group_members m
   where e.id = p_entry and m.id = e.member_id and m.user_id = auth.uid();
  if not found then
    raise exception 'Das ist nicht dein Vorschlag.';
  end if;
end;
$$;

-- ---------------------------------------------------------------- Ziehen
create function public.draw_rotation(p_rotation uuid)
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
  if not v_m.can_draw then
    raise exception 'Du darfst nicht ziehen.';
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

-- ---------------------------------------------------------------- Fressung: Tisch bestätigen, starten, abschließen
create function public.confirm_meal(p_meal uuid, p_reserved_for timestamptz default null)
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
  if v_meal.host_member_id <> v_m.id and not v_m.can_draw then
    raise exception 'Nur wer gezogen wurde, bestätigt den Tisch.';
  end if;
  if v_meal.status <> 'planned' then
    raise exception 'Der Tisch ist schon bestätigt oder die Fressung läuft.';
  end if;
  update public.meals set status = 'confirmed', confirmed_at = now(), reserved_for = p_reserved_for
   where id = p_meal;
end;
$$;

-- Wer gezogen wurde, startet die Fressung mit allen, die dabei sind (Gastgeber zählt mit).
create function public.start_meal(p_meal uuid, p_participants uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function private.complete_meal(p_meal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
revoke all on function private.complete_meal(uuid) from public, anon, authenticated;

-- Abschließen, auch wenn noch nicht alle bewertet haben (Gastgeber oder Ziehende).
create function public.finish_meal(p_meal uuid)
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
  if v_meal.host_member_id <> v_m.id and not v_m.can_draw then
    raise exception 'Nur Gastgeber oder Ziehende schließen ab.';
  end if;
  if v_meal.status <> 'running' then
    raise exception 'Diese Fressung läuft gerade nicht.';
  end if;
  perform private.complete_meal(p_meal);
end;
$$;

-- ---------------------------------------------------------------- Bewerten
-- Nur wer dabei war. Ändern geht, bis die Fressung abgeschlossen ist.
-- Haben alle bewertet, ist die Fressung automatisch abgeschlossen.
create function public.rate_meal(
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

  if not exists (
    select 1 from public.meal_participants p
      join public.group_members m on m.id = p.member_id
     where p.meal_id = p_meal and m.user_id is not null
       and not exists (select 1 from public.ratings r where r.meal_id = p_meal and r.member_id = p.member_id)
  ) then
    perform private.complete_meal(p_meal);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------- Melden und abstimmen
-- Kein Tisch: Vorschlag geht zurück in den Topf. Laden zu oder Veto: muss ersetzt werden.
-- Entschieden wird mit der Mehrheit der aktiven Mitglieder (ohne Gäste).
create function private.resolve_report(p_report uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
       set state = case when v_rep.kind = 'no_table' then 'pot' else 'replace' end, updated_at = now()
     where id = v_e.id;
  elsif v_no * 2 >= v_active then
    update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
  end if;
end;
$$;
revoke all on function private.resolve_report(uuid) from public, anon, authenticated;

create function public.report_entry(p_entry uuid, p_kind text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
  if exists (select 1 from public.entry_reports where entry_id = p_entry and status = 'open') then
    raise exception 'Dazu läuft schon eine Abstimmung.';
  end if;
  insert into public.entry_reports (entry_id, kind, reported_by) values (p_entry, p_kind, v_m.id)
  returning id into v_id;
  insert into public.entry_report_votes (report_id, member_id, approve) values (v_id, v_m.id, true);
  perform private.resolve_report(v_id);
  return v_id;
end;
$$;

create function public.vote_report(p_report uuid, p_approve boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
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
  if v_rep.status <> 'open' then
    raise exception 'Die Abstimmung ist schon entschieden.';
  end if;
  insert into public.entry_report_votes (report_id, member_id, approve)
  values (p_report, v_m.id, coalesce(p_approve, false))
  on conflict (report_id, member_id) do update set approve = excluded.approve, voted_at = now();
  perform private.resolve_report(p_report);
  return (select status from public.entry_reports where id = p_report);
end;
$$;

-- Nach "Laden zu" oder Veto: neues Restaurant für den eigenen Vorschlag, ohne Ticket.
create function public.replace_entry(p_entry uuid, p_place uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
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
$$;

-- ---------------------------------------------------------------- Rechte
revoke all on function public.leave_group(uuid), public.remove_member(uuid), public.delete_my_account(),
  public.start_rotation(uuid, timestamptz), public.submit_entry(uuid, uuid, text),
  public.set_entry_away(uuid, boolean), public.draw_rotation(uuid),
  public.confirm_meal(uuid, timestamptz), public.start_meal(uuid, uuid[]), public.finish_meal(uuid),
  public.rate_meal(uuid, numeric, numeric, numeric, numeric, text),
  public.report_entry(uuid, text), public.vote_report(uuid, boolean),
  public.replace_entry(uuid, uuid, text)
  from public, anon;
grant execute on function public.leave_group(uuid), public.remove_member(uuid), public.delete_my_account(),
  public.start_rotation(uuid, timestamptz), public.submit_entry(uuid, uuid, text),
  public.set_entry_away(uuid, boolean), public.draw_rotation(uuid),
  public.confirm_meal(uuid, timestamptz), public.start_meal(uuid, uuid[]), public.finish_meal(uuid),
  public.rate_meal(uuid, numeric, numeric, numeric, numeric, text),
  public.report_entry(uuid, text), public.vote_report(uuid, boolean),
  public.replace_entry(uuid, uuid, text)
  to authenticated, service_role;
