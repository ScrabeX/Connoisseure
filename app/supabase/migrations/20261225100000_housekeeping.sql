-- Schritt 14: Sicherheitsnetz. Fehlende Indizes, nächtliches Aufräumen, Projektadresse aus dem Vault
-- und die letzten Reste alter Regeln.

-- ---------------------------------------------------------------- Indizes auf Fremdschlüsseln
-- Ohne sie liest jedes Löschen (Gruppe, Mitglied, Konto) ganze Tabellen. group_members, meal_dates und
-- entry_reports hatten nur einen Teil-Index, der Mitglieder ohne Konto bzw. Erledigtes nicht kennt.
create index draws_drawn_by_idx on public.draws (drawn_by);
create index draws_drawn_entry_idx on public.draws (drawn_entry_id);
create index entry_report_votes_member_idx on public.entry_report_votes (member_id);
create index entry_reports_entry_idx on public.entry_reports (entry_id);
create index entry_reports_reported_by_idx on public.entry_reports (reported_by);
create index friendships_requested_by_idx on public.friendships (requested_by);
create index group_invites_claims_member_idx on public.group_invites (claims_member_id);
create index group_invites_created_by_idx on public.group_invites (created_by);
create index group_members_group_idx on public.group_members (group_id);
create index groups_created_by_idx on public.groups (created_by);
create index guest_links_created_by_idx on public.guest_links (created_by);
create index guest_links_guest_member_idx on public.guest_links (guest_member_id);
create index meal_date_answers_member_idx on public.meal_date_answers (member_id);
create index meal_dates_created_by_idx on public.meal_dates (created_by);
create index meal_dates_meal_idx on public.meal_dates (meal_id);
create index meal_dates_rotation_idx on public.meal_dates (rotation_id);
create index meals_host_member_idx on public.meals (host_member_id);
create index notification_prefs_group_idx on public.notification_prefs (group_id);
create index notifications_group_idx on public.notifications (group_id);
create index places_created_by_idx on public.places (created_by);
create index pokes_from_member_idx on public.pokes (from_member);
create index pokes_to_member_idx on public.pokes (to_member);
create index ratings_member_idx on public.ratings (member_id);
create index rotation_entries_place_idx on public.rotation_entries (place_id);
create index rotations_created_by_idx on public.rotations (created_by);
create index saved_places_place_idx on public.saved_places (place_id);
create index ticket_uses_member_idx on public.ticket_uses (member_id);
create index ticket_uses_new_place_idx on public.ticket_uses (new_place_id);
create index ticket_uses_old_place_idx on public.ticket_uses (old_place_id);

-- ---------------------------------------------------------------- Rechte
-- Legt Supabase beim Anlegen des Projekts an (nur mit der Option „RLS automatisch“) und lässt sie für alle
-- offen. Der Trigger, der sie nutzt, braucht das Recht nicht.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

-- ---------------------------------------------------------------- Nächtliches Aufräumen
-- Der Zeitplaner schreibt rund 1.700 Zeilen Protokoll am Tag. Mitteilungen verschwinden nach 90 Tagen
-- (Entscheidung vom 25.12.).
create function private.daily_cleanup()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from cron.job_run_details where start_time < now() - interval '7 days';
  delete from public.notifications where created_at < now() - interval '90 days';
$$;
revoke all on function private.daily_cleanup() from public, anon, authenticated;

select cron.schedule('daily-cleanup', '17 3 * * *', 'select private.daily_cleanup()');

-- ---------------------------------------------------------------- Adresse des Projekts
-- Liegt je Umgebung im Vault (project_url, siehe README) statt im Code, sonst riefe eine Testumgebung
-- das echte Backend an. Fehlt sie, kommt null zurück und cron_tick warnt im Protokoll.
create function private.function_url(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret || '/functions/v1/' || p_name from vault.decrypted_secrets where name = 'project_url'
$$;
revoke all on function private.function_url(text) from public, anon, authenticated;

create or replace function private.cron_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------- Reste alter Regeln
-- is_real_admin trennte Admins von Vertretungen, die gibt es seit dem 20.12. nicht mehr. Es gilt überall is_admin.
create or replace function public.set_member_role(p_member uuid, p_role text)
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
  update public.group_members set role = p_role where id = p_member;
end;
$$;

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
  if v_m.user_id = auth.uid() then
    raise exception 'Zum Gehen bitte "Gruppe verlassen" nutzen.';
  end if;
  perform private.retire_member(v_m.id);
end;
$$;

drop function private.is_real_admin(uuid);

-- Nach dem Einwerfen wurde die Runde noch einmal geprüft, weil der Topf früher zuging, sobald alle eingeworfen
-- hatten. Das gibt es seit dem 20.12. nicht mehr, der Aufruf ist weg. Sonst ist die Funktion unverändert.
create or replace function public.submit_entry(p_rotation uuid, p_place uuid, p_note text)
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
$$;
