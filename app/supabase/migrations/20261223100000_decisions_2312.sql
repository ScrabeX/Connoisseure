-- Entscheidungen vom 23.12.2026 (Cerell, offene Fragen aus dem Design):
-- 1. „Länger weg“ ist gestrichen: Wer weg ist, gibt einfach keinen Vorschlag ab.
--    rotation_entries.away/away_until und set_entry_away fallen weg, draw_rotation zieht ohne sie.
-- 2. „Kein Tisch“ und „Gibt es nicht mehr“ meldet nur die/der Ausgeloste, das gilt sofort.
--    Andere legen ein Veto ein, nur darüber wird abgestimmt.
-- 3. Ein Veto gilt bei Mehrheit aller aktiven Mitglieder, nach 24 Std. ohne Mehrheit ist es abgelehnt.
-- 4. Die Einladungsvorschau zeigt, wer eingeladen hat.
-- 5. Regeländerungen gelten sofort (die Regeln werden ohnehin live gelesen) und alle bekommen Bescheid.

-- 1: Länger weg raus
drop function public.set_entry_away(uuid, boolean, timestamptz);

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

alter table public.rotation_entries drop column away_until, drop column away;

-- 2: Kein Tisch / gibt es nicht mehr nur durch die/den Ausgelosten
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

-- 3: Veto läuft höchstens 24 Std.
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

create function private.expire_reports()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.entry_reports set status = 'rejected', resolved_at = now()
   where status = 'open' and created_at <= now() - interval '24 hours'
$$;
revoke all on function private.expire_reports() from public, anon, authenticated;
select cron.schedule('report-expiry', '*/5 * * * *', 'select private.expire_reports()');

-- 4: Einladungsvorschau mit Einladendem
drop function public.preview_invite(text);
CREATE FUNCTION public.preview_invite(p_code text)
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
revoke all on function public.preview_invite(text) from public, anon;
grant execute on function public.preview_invite(text) to authenticated, service_role;

-- 5: Regeländerung: alle bekommen Bescheid (abschaltbar als 'rules')
alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event = any (array[
  'rotation_started', 'deadline_reminder', 'rotation_closed', 'meal_date', 'drawn', 'meal_confirmed',
  'meal_started', 'meal_completed', 'report', 'meal_day', 'friend', 'poke', 'rating_reminder', 'role', 'rules', 'all']));

create function private.on_rules_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
revoke all on function private.on_rules_changed() from public, anon, authenticated;
create trigger notify_rules after update on public.groups
  for each row execute function private.on_rules_changed();
