-- Schritt 17: Keine Runde bleibt hängen. Für jede Lage gibt es einen Ausweg, auch wenn jemand verschwindet.
-- Die vierzehn Lagen stehen im Backend-Plan und genauso in tests/never_stuck_test.sql.
--
-- Eine Regel für alles, was hier etwas ändert: ZUERST DIE RUNDE SPERREN, dann den Rest. Wer sie hat, ist allein. So können
-- sich zwei Leute nie gegenseitig blockieren, und was die eine Person gerade ändert, sieht die andere danach fertig.

-- 1. Neue Spalten

-- Pausiert ist eine Runde, solange paused_at gesetzt ist
alter table public.rotations add column paused_at timestamptz, add column paused_until timestamptz,
  add column pause_reason text check (pause_reason in ('admin', 'empty_pot'));
update public.rotations set paused_at = now(), pause_reason = 'admin' where paused;
alter table public.rotations drop column paused,
  add constraint rotations_pause_check check ((paused_at is null) = (pause_reason is null) and (paused_until is null or paused_at is not null));

alter table public.meals add column rotation_id uuid references public.rotations (id) on delete set null,
  add column cancel_reason text check (cancel_reason in ('cant', 'no_table', 'closed', 'veto', 'admin', 'host_left')),
  add column cancelled_by uuid references public.group_members (id) on delete set null,
  add column cancelled_at timestamptz,
  add column overdue_reminder_sent boolean not null default false,
  add column open_reminder_sent boolean not null default false;
update public.meals m set rotation_id = e.rotation_id from public.rotation_entries e where e.id = m.entry_id;
update public.meal_dates d set status = 'cancelled' from public.rotations r
 where r.id = d.rotation_id and r.status = 'finished' and d.status = 'open';
create index meals_rotation_idx on public.meals (rotation_id);
create index meals_cancelled_by_idx on public.meals (cancelled_by);
select private.let_app_read('public.rotations'), private.let_app_read('public.meals');

-- 2. Mitteilungen

alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event in (
  'round_started', 'round_paused', 'round_resumed', 'deadline_reminder', 'deadline_changed', 'nudged', 'lot_removed', 'pot_empty',
  'pot_closed', 'date_set', 'date_passed', 'drawn', 'meal_cancelled', 'veto_started', 'table_confirmed', 'feast_day',
  'feast_overdue', 'feast_started', 'feast_open', 'rating_missing', 'feast_closed', 'friend_request', 'friend_accepted',
  'role', 'rules', 'all'));

insert into private.texts (locale, key, title, body) values
  ('de', 'round_paused', 'Runde {number} ist pausiert', 'Frist und Erinnerungen stehen still. Die Lose bleiben im Topf.'),
  ('de', 'round_paused_until', 'Runde {number} ist pausiert', 'Frist und Erinnerungen stehen still. Weiter geht es am {time}.'),
  ('de', 'round_resumed', 'Runde {number} geht weiter', 'Neue Frist: {time}.'),
  ('de', 'round_resumed_closed', 'Runde {number} geht weiter', 'Ihr macht da weiter, wo ihr aufgehört habt.'),
  ('de', 'deadline_changed', 'Neue Frist', 'Der Topf schließt jetzt am {time}.'),
  ('de', 'lot_removed', 'Dein Los ist raus', 'Ein Admin hat es aus dem Topf genommen. Solange der Topf offen ist, kannst du ein neues einwerfen.'),
  ('de', 'lot_removed_closed', 'Dein Los ist raus', 'Ein Admin hat es aus dem Topf genommen. Mit einem Goldenen Ticket kannst du noch ein neues einwerfen.'),
  ('de', 'lot_removed_over', 'Dein Los ist raus', 'Ein Admin hat es aus dem Topf genommen. Es war das letzte, damit ist die Runde vorbei.'),
  ('de', 'pot_empty', 'Niemand hat etwas eingeworfen', 'Runde {number} ist pausiert. Leg eine neue Frist fest, dann geht es weiter.'),
  ('de', 'date_passed', 'Der Termin ist vorbei', 'Es wurde nicht ausgelost. Leg einen neuen Termin fest.'),
  ('de', 'meal_cancelled_cant', '{place} fällt aus', 'Für {name} klappt es nicht. Es wird neu ausgelost.'),
  ('de', 'meal_cancelled_veto', '{place} fällt aus', 'Das Veto hat eine Mehrheit. {name} sucht ein neues Restaurant aus.'),
  ('de', 'meal_cancelled_admin', '{place} fällt aus', '{by} hat das Festmahl abgesagt.'),
  ('de', 'meal_cancelled_host_left', '{place} fällt aus', 'Die ausgeloste Person ist nicht mehr in der Gruppe.'),
  ('de', 'feast_overdue', 'Wart ihr schon essen?', '{place}: Das Festmahl ist noch nicht gestartet. Startet es oder sagt es ab.'),
  ('de', 'feast_open', 'Das Festmahl läuft noch', '{place}: Seit drei Tagen offen. Schließ es ab, dann sind die Noten aufgedeckt.');

create function private.admins(p_group uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select id from public.group_members where group_id = p_group and role = 'admin' and status = 'active')
$$;

create or replace function private.on_rotation_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := private.member_id(new.group_id);  -- leer, wenn die Uhr es war
  v_params jsonb := jsonb_build_object('number', new.number, 'time', new.submit_until);
  v_data jsonb := jsonb_build_object('rotation_id', new.id);
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.group_id, 'round_started', v_params, v_data, p_exclude => new.created_by);
  elsif new.status <> old.status then
    if new.status = 'running' then
      perform private.notify(new.group_id, 'pot_closed', '{}', v_data);
    end if;
  elsif old.paused_at is null and new.pause_reason = 'empty_pot' then
    perform private.notify(new.group_id, 'pot_empty', v_params, v_data, p_members => private.admins(new.group_id));
  elsif old.paused_at is null and new.paused_at is not null then
    perform private.notify(new.group_id, 'round_paused', v_params || jsonb_build_object('time', new.paused_until), v_data,
      p_exclude => v_me, p_text => case when new.paused_until is not null then 'round_paused_until' end);
  elsif old.paused_at is not null and new.paused_at is null then
    perform private.notify(new.group_id, 'round_resumed', v_params, v_data, p_exclude => v_me,
      p_text => case when new.status = 'running' then 'round_resumed_closed' end);
  elsif new.paused_at is null and new.submit_until <> old.submit_until then
    perform private.notify(new.group_id, 'deadline_changed', v_params, v_data, p_exclude => v_me);
  end if;
  return new;
end;
$$;
drop trigger notify_rotation on public.rotations;
create trigger notify_rotation after insert or update of status, paused_at, submit_until on public.rotations
  for each row execute function private.on_rotation_change();

create or replace function private.on_meal_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := jsonb_build_object('name', private.member_name(new.host_member_id), 'time', new.reserved_for,
                                       'place', (select name from private.places where id = new.place_id));
  v_data jsonb := jsonb_build_object('meal_id', new.id);
begin
  if tg_op = 'INSERT' then
    if new.entry_id is null then
      return new;
    end if;
    perform private.notify(new.group_id, 'drawn', v_params, v_data, p_members => array[new.host_member_id], p_text => 'drawn_you');
    perform private.notify(new.group_id, 'drawn', v_params, v_data, p_exclude => new.host_member_id);
  elsif new.status is distinct from old.status then
    if new.status = 'confirmed' then
      perform private.notify(new.group_id, 'table_confirmed', v_params, v_data, p_exclude => new.host_member_id,
        p_text => case when new.reserved_for is null then 'table_confirmed_open' end);
    elsif new.status = 'running' then
      perform private.notify(new.group_id, 'feast_started', v_params, v_data,
        p_members => array(select member_id from public.meal_participants where meal_id = new.id));
    elsif new.status = 'completed' then
      perform private.notify(new.group_id, 'feast_closed', v_params, v_data);
    elsif new.status = 'cancelled' then
      perform private.notify(new.group_id, 'meal_cancelled', v_params || jsonb_build_object('by', private.member_name(new.cancelled_by)),
        v_data, p_exclude => new.cancelled_by, p_text => 'meal_cancelled_' || new.cancel_reason);
    end if;
  end if;
  return new;
end;
$$;

-- Was die ausgeloste Person meldet, gilt sofort: Davon erzählt die Absage. Alle anderen legen ein Veto ein.
create or replace function private.on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = new.entry_id);
begin
  if new.kind = 'veto' then
    perform private.notify(private.rotation_group(v_e.rotation_id), 'veto_started',
      jsonb_build_object('name', private.member_name(new.reported_by), 'place', (select name from private.places where id = v_e.place_id)),
      jsonb_build_object('report_id', new.id), p_exclude => new.reported_by);
  end if;
  return new;
end;
$$;

-- 3. Frist und Pause

-- Welche Erinnerungen sind bei dieser Frist schon vorbei? Die anderen kommen (wieder).
create function private.still_sent(p_sent interval[], p_until timestamptz) returns interval[]
language sql stable set search_path = '' as $$
  select array(select o from unnest(p_sent) o where p_until - o <= now())
$$;

create or replace function private.refresh_rotation(p_rotation uuid) returns public.rotations
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations;
begin
  select * into v_r from public.rotations where id = p_rotation for update;
  if v_r.id is null then
    perform private.fail('round_not_found', 'Diese Runde gibt es nicht.');
  end if;

  if v_r.status = 'collecting' and v_r.paused_at is null and v_r.submit_until <= now() then
    if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'pot') then
      update public.rotations set status = 'running', started_at = now()
       where id = v_r.id returning * into v_r;
    else
      -- Leerer Topf: Es geht weiter, sobald ein Admin eine neue Frist festlegt
      update public.rotations set paused_at = now(), pause_reason = 'empty_pot'
       where id = v_r.id returning * into v_r;
    end if;
  end if;

  if v_r.status = 'running'
     and not exists (select 1 from public.rotation_entries e
                      where e.rotation_id = v_r.id and e.state in ('pot', 'drawn', 'replace'))
     and not exists (select 1 from public.meals m
                      where m.rotation_id = v_r.id and m.status in ('planned', 'confirmed', 'running')) then
    update public.rotations set status = 'finished', finished_at = now(), paused_at = null, paused_until = null, pause_reason = null
     where id = v_r.id returning * into v_r;
    update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  end if;
  return v_r;
end;
$$;

create or replace function public.set_rotation_deadline(p_rotation uuid, p_submit_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if v_r.paused_at is not null then
    perform private.fail('round_paused', 'Die Runde ist pausiert.');
  end if;
  if p_submit_until is null or p_submit_until <= now() + interval '10 minutes' then
    perform private.fail('deadline_too_soon', 'Die Frist muss mindestens {minutes} Minuten in der Zukunft liegen.', '{"minutes": 10}');
  end if;
  update public.rotations set submit_until = p_submit_until, reminders_sent = private.still_sent(reminders_sent, p_submit_until)
   where id = p_rotation;
end;
$$;

-- Ohne Ende pausiert die Runde, bis ein Admin sie fortsetzt. Nochmal aufrufen ändert nur das Ende.
create function public.pause_rotation(p_rotation uuid, p_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status = 'finished' then
    perform private.fail('round_over', 'Diese Runde ist schon vorbei.');
  end if;
  if v_r.pause_reason = 'empty_pot' then
    perform private.fail('deadline_missing', 'Die Frist ist vorbei. Leg zuerst eine neue fest.');
  end if;
  if p_until <= now() then
    perform private.fail('pause_end_in_past', 'Das Ende der Pause muss in der Zukunft liegen.');
  end if;
  update public.rotations set paused_at = coalesce(paused_at, now()), pause_reason = 'admin', paused_until = p_until
   where id = p_rotation;
end;
$$;
revoke all on function public.pause_rotation(uuid, timestamptz) from public, anon;
grant execute on function public.pause_rotation(uuid, timestamptz) to authenticated, service_role;

-- Die Frist rückt um die Dauer der Pause nach hinten. War ein Ende festgelegt, zählt nur die Zeit bis dahin.
create function private.resume(p_rotation uuid, p_submit_until timestamptz default null) returns void
language sql security definer set search_path = '' as $$
  update public.rotations r
     set submit_until = x.until, reminders_sent = private.still_sent(r.reminders_sent, x.until),
         paused_at = null, paused_until = null, pause_reason = null
    from (select id, case when status = 'collecting'
                       then coalesce(p_submit_until, submit_until + (least(now(), paused_until) - paused_at)) else submit_until end as until
            from public.rotations where id = p_rotation) x
   where r.id = x.id
$$;

create function public.resume_rotation(p_rotation uuid, p_submit_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.paused_at is null then
    return;  -- läuft schon wieder, zum Beispiel zweimal getippt
  end if;
  if p_submit_until is not null and v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if p_submit_until is null and v_r.pause_reason = 'empty_pot' then
    perform private.fail('deadline_missing', 'Die Frist ist vorbei. Leg zuerst eine neue fest.');
  end if;
  if p_submit_until <= now() + interval '10 minutes' then
    perform private.fail('deadline_too_soon', 'Die Frist muss mindestens {minutes} Minuten in der Zukunft liegen.', '{"minutes": 10}');
  end if;
  perform private.resume(p_rotation, p_submit_until);
end;
$$;
revoke all on function public.resume_rotation(uuid, timestamptz) from public, anon;
grant execute on function public.resume_rotation(uuid, timestamptz) to authenticated, service_role;
drop function public.set_rotation_paused(uuid, boolean);

create or replace function public.close_pot(p_rotation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if not exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'pot') then
    perform private.fail('pot_empty', 'Im Topf ist noch nichts.');
  end if;
  update public.rotations set status = 'running', started_at = now(), paused_at = null, paused_until = null, pause_reason = null
   where id = v_r.id;
end;
$$;

-- Zwei Admins zugleich: Der zweite wartet hier und sieht dann, dass schon eine Runde läuft
create or replace function public.start_rotation(p_group uuid, p_submit_until timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.group_members := private.my_active_member(p_group);
  v_g public.groups;
  v_until timestamptz := p_submit_until;
  v_id uuid;
begin
  if not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  select * into v_g from public.groups where id = p_group for no key update;
  if exists (select 1 from public.rotations where group_id = p_group and status <> 'finished') then
    perform private.fail('round_running', 'Es läuft schon eine Runde.');
  end if;
  if v_until is null then
    v_until := private.local_time(p_group, private.local_day(p_group) + v_g.default_deadline_days, v_g.default_deadline_time);
  end if;
  if v_until <= now() then
    perform private.fail('deadline_in_past', 'Die Frist muss in der Zukunft liegen.');
  end if;
  insert into public.rotations (group_id, number, submit_until, created_by)
  values (p_group,
          coalesce((select max(number) from public.rotations where group_id = p_group), 0) + 1,
          v_until, v_m.id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Neue Regeln gelten sofort. Tickets, Mindestzahl und Erinnerungen liest jeder Aufruf frisch, hier steht der Rest.
create function private.apply_rules(p_old public.groups, p_new public.groups) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Die laufende Frist rückt um den Unterschied, nach der Uhr vor Ort. Läge sie dann in der Vergangenheit, bleibt sie.
  -- In der Pause zählt, was bei ihrem Beginn noch übrig war.
  if (p_new.default_deadline_days, p_new.default_deadline_time, p_new.timezone)
     is distinct from (p_old.default_deadline_days, p_old.default_deadline_time, p_old.timezone) then
    update public.rotations r set submit_until = x.until, reminders_sent = private.still_sent(r.reminders_sent, x.until)
      from (select id, ((submit_until at time zone p_old.timezone)
                        + make_interval(days => p_new.default_deadline_days - p_old.default_deadline_days)
                        + (p_new.default_deadline_time - p_old.default_deadline_time)) at time zone p_new.timezone as until
              from public.rotations
             where group_id = p_new.id and status = 'collecting' and pause_reason is distinct from 'empty_pot' for update) x
     where r.id = x.id and x.until > coalesce(r.paused_at, now());
  end if;
  if p_old.scheduling = 'planned' and p_new.scheduling = 'spontaneous' then
    update public.meal_dates set status = 'cancelled'
     where status = 'open' and rotation_id in (select id from public.rotations where group_id = p_new.id);
  end if;
end;
$$;

create or replace function private.on_rules_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_by uuid := private.member_id(new.id);
begin
  perform private.apply_rules(old, new);
  if (new.min_participants, new.tickets_per_rotation, new.default_deadline_days, new.default_deadline_time,
      new.reminder_offsets, new.weight_food, new.weight_service, new.weight_ambience, new.weight_value, new.scheduling)
     is distinct from
     (old.min_participants, old.tickets_per_rotation, old.default_deadline_days, old.default_deadline_time,
      old.reminder_offsets, old.weight_food, old.weight_service, old.weight_ambience, old.weight_value, old.scheduling) then
    perform private.notify(new.id, 'rules', jsonb_build_object('name', coalesce(private.member_name(v_by), 'Ein Admin')),
      p_exclude => v_by);
  end if;
  return null;
end;
$$;

-- 4. Lose

create or replace function public.remove_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations;
  v_e public.rotation_entries;
begin
  select * into v_r from public.rotations where id = (select rotation_id from public.rotation_entries where id = p_entry) for update;
  if v_r.id is null or not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  update public.rotation_entries set state = 'dropped', updated_at = now()
   where id = p_entry and state in ('pot', 'replace') returning * into v_e;
  if v_e.id is null then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  v_r := private.refresh_rotation(v_r.id);
  if v_e.member_id <> private.member_id(v_r.group_id) then
    perform private.notify(v_r.group_id, 'lot_removed', '{}', jsonb_build_object('rotation_id', v_r.id), p_members => array[v_e.member_id],
      p_text => case v_r.status when 'running' then 'lot_removed_closed' when 'finished' then 'lot_removed_over' end);
  end if;
end;
$$;

create or replace function public.submit_entry(p_rotation uuid, p_place uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_new boolean;
  v_ticket text;
begin
  if v_m.role = 'guest' then
    perform private.fail('guests_cannot', 'Gäste können das nicht.');
  end if;
  if v_r.status = 'finished' then
    perform private.fail('round_over', 'Diese Runde ist schon vorbei.');
  end if;
  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and member_id = v_m.id for update;
  if v_e.state not in ('pot', 'dropped') then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  -- Wessen Los herausgenommen wurde, fängt neu an, auch mit demselben Restaurant
  v_new := v_e.id is null or v_e.state = 'dropped';
  if v_new or v_e.place_id is distinct from p_place then
    -- Topf zu: Ein neues Los und ein anderes Restaurant kosten ein Goldenes Ticket
    if v_r.status = 'running' then
      if (select count(*) from public.ticket_uses where rotation_id = v_r.id and member_id = v_m.id)
         >= (select tickets_per_rotation from public.groups where id = v_r.group_id) then
        perform private.fail('no_ticket_left', 'Der Topf ist zu, und du hast kein Goldenes Ticket.');
      end if;
      v_ticket := case when v_new then 'late' else 'change' end;
    end if;
    -- Und gebremst wird immer. Sonst probiert jemand alle Restaurants der Stadt durch: Bei offenem Topf kostet ein Wechsel
    -- nichts, und wer geht und wiederkommt, hat neue Tickets.
    if private.too_many('lot', 20, '1 day') then
      perform private.fail('too_many_lots', 'Du hast in den letzten 24 Stunden zu viele Lose eingeworfen. Probier es später nochmal.');
    end if;
    insert into private.attempts (user_id, kind) values (auth.uid(), 'lot');
  end if;

  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;

  if v_ticket is not null then
    insert into public.ticket_uses (rotation_id, member_id, reason, old_place_id, new_place_id)
    values (v_r.id, v_m.id, v_ticket, case when not v_new then v_e.place_id end, p_place);
  end if;
  if v_e.id is null then
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, sits_out_next)
    values (v_r.id, v_m.id, p_place, btrim(p_note), v_r.status = 'running')
    returning * into v_e;
  else
    update public.rotation_entries
       set place_id = p_place, note = btrim(p_note), updated_at = now(), state = 'pot',
           submitted_at = case when v_new then now() else submitted_at end,
           sits_out_next = case when v_new then v_r.status = 'running' else sits_out_next end
     where id = v_e.id;
  end if;
  return v_e.id;
end;
$$;

create or replace function public.poke_member(p_rotation uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
  v_me public.group_members;
begin
  if v_r.id is null then
    perform private.fail('round_not_found', 'Diese Runde gibt es nicht.');
  end if;
  v_me := private.my_active_member(v_r.group_id);
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if p_member = v_me.id or not exists (select 1 from public.group_members
      where id = p_member and group_id = v_r.group_id and status = 'active' and role <> 'guest') then
    perform private.fail('cannot_nudge', 'Diese Person kannst du nicht anstupsen.');
  end if;
  if exists (select 1 from public.rotation_entries where rotation_id = p_rotation and member_id = p_member and state <> 'dropped') then
    perform private.fail('has_lot', 'Diese Person hat schon ein Los im Topf.');
  end if;
  insert into public.pokes (rotation_id, from_member, to_member) values (p_rotation, v_me.id, p_member)
  on conflict do nothing;
  if not found then
    perform private.fail('already_nudged', 'Du hast diese Person schon angestupst.');
  end if;
  perform private.notify(v_r.group_id, 'nudged', jsonb_build_object('name', private.member_name(v_me.id)),
    jsonb_build_object('rotation_id', p_rotation), p_members => array[p_member]);
end;
$$;

-- 5. Auslosen und wieder auflösen

create or replace function public.draw_rotation(p_rotation uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_skipped uuid[];
  v_meal uuid;
  v_date public.meal_dates;
begin
  if not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'running' then
    perform private.fail('round_not_running', 'Der Topf ist noch offen oder die Runde ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  select id into v_meal from public.meals where rotation_id = v_r.id and status in ('planned', 'confirmed', 'running');
  if v_meal is not null then
    perform private.fail('already_drawn', 'Es ist schon ausgelost. Schließt erst dieses Festmahl ab.', jsonb_build_object('meal_id', v_meal));
  end if;
  if v_r.paused_at is not null then
    perform private.fail('round_paused', 'Die Runde ist pausiert.');
  end if;

  if (select scheduling from public.groups where id = v_r.group_id) = 'planned' then
    select * into v_date from public.meal_dates
     where rotation_id = v_r.id and status = 'open' and starts_at > now() for update;
    if v_date.id is null then
      perform private.fail('date_missing', 'Legt zuerst einen Termin fest und stimmt darüber ab.');
    end if;
  end if;

  select array_agg(id) into v_skipped from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and sits_out_next;

  -- Wer aussetzt, kommt nur dran, wenn sonst niemand übrig ist
  select e.* into v_e from public.rotation_entries e join public.group_members m on m.id = e.member_id
   where e.rotation_id = v_r.id and e.state = 'pot' and m.status = 'active'
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                        where a.date_id = v_date.id and a.member_id = e.member_id and a.available))
   order by e.sits_out_next, random() limit 1;
  if v_e.id is null then
    perform private.fail('nothing_to_draw', 'Gerade kann kein Los ausgelost werden. Entweder ist der Topf leer, oder niemand mit Los hat für den Termin zugesagt.');
  end if;

  update public.rotation_entries set state = 'drawn', updated_at = now() where id = v_e.id;
  update public.rotation_entries set sits_out_next = false
   where rotation_id = v_r.id and sits_out_next and id <> v_e.id;
  insert into public.draws (rotation_id, drawn_by, drawn_entry_id, skipped_entry_ids)
  values (v_r.id, v_m.id, v_e.id, coalesce(array_remove(v_skipped, v_e.id), '{}'));
  insert into public.meals (group_id, rotation_id, place_id, entry_id, host_member_id, reserved_for)
  values (v_r.group_id, v_r.id, v_e.place_id, v_e.id, v_e.member_id, v_date.starts_at)
  returning id into v_meal;
  if v_date.id is not null then
    update public.meal_dates set status = 'drawn', meal_id = v_meal where id = v_date.id;
  end if;
  return v_meal;
end;
$$;

-- Sperrt erst die Runde, dann das Festmahl
create function private.lock_meal(p_meal uuid) returns public.meals
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = (select rotation_id from public.meals where id = p_meal) for update;
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    perform private.fail('feast_not_found', 'Dieses Festmahl gibt es nicht.');
  end if;
  return v_meal;
end;
$$;

-- Der einzige Weg, ein Festmahl aufzulösen. p_lot sagt, was aus dem Los wird: pot, replace oder dropped.
-- Alle erfahren den Grund (on_meal_change), eine laufende Abstimmung ist damit vorbei.
create function private.cancel_drawn(p_meal uuid, p_reason text, p_lot text, p_by uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := (select m from public.meals m where m.id = p_meal);
  -- Der Termin gilt weiter, außer das Festmahl ist abgesagt, es steht schon ein neuer oder ihr lost inzwischen spontan aus
  v_keep_date boolean := p_reason <> 'admin' and (select scheduling from public.groups where id = v_meal.group_id) = 'planned'
    and not exists (select 1 from public.meal_dates where rotation_id = v_meal.rotation_id and status = 'open');
begin
  update public.entry_reports set status = 'rejected', resolved_at = now() where entry_id = v_meal.entry_id and status = 'open';
  update public.meals set status = 'cancelled', entry_id = null, cancel_reason = p_reason, cancelled_by = p_by, cancelled_at = now()
   where id = p_meal;
  -- Ohne die Person ist auch ihr Los raus, sonst wartet die Runde für immer auf sie
  update public.rotation_entries e set sits_out_next = p_reason in ('cant', 'no_table'), updated_at = now(),
         state = case when (select status from public.group_members where id = e.member_id) = 'active' then p_lot else 'dropped' end
   where id = v_meal.entry_id;
  update public.meal_dates
     set status = case when v_keep_date then 'open' else 'cancelled' end, meal_id = case when not v_keep_date then meal_id end
   where meal_id = p_meal;
  if p_reason = 'cant' and v_keep_date then
    insert into public.meal_date_answers (date_id, member_id, available)
    select id, v_meal.host_member_id, false from public.meal_dates where rotation_id = v_meal.rotation_id and status = 'open'
    on conflict (date_id, member_id) do update set available = false, answered_at = now();
  end if;
  if v_meal.rotation_id is not null then
    perform private.refresh_rotation(v_meal.rotation_id);
  end if;
end;
$$;

create or replace function public.skip_drawn(p_meal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  perform private.cancel_drawn(p_meal, 'cant', 'pot', v_m.id);
end;
$$;

create or replace function public.cancel_meal(p_meal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status = 'completed' then
    perform private.fail('feast_over', 'Das Festmahl ist schon vorbei.');
  end if;
  if exists (select 1 from public.ratings where meal_id = p_meal) then
    perform private.fail('has_ratings', 'Es gibt schon Bewertungen. Schließt das Festmahl lieber ab.');
  end if;
  perform private.cancel_drawn(p_meal, 'admin', 'pot', v_m.id);
end;
$$;

-- Zählt die Stimmen von allen, die abstimmen können: mit Konto und noch in der Gruppe
create or replace function private.resolve_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports := (select r from public.entry_reports r where r.id = p_report);
  v_meal public.meals := (select m from public.meals m where m.entry_id = v_rep.entry_id);
  v_active integer;
  v_yes integer;
  v_no integer;
begin
  select count(*), count(*) filter (where v.approve), count(*) filter (where not v.approve) into v_active, v_yes, v_no
    from public.group_members m left join public.entry_report_votes v on v.report_id = p_report and v.member_id = m.id
   where m.group_id = v_meal.group_id and m.status = 'active' and m.role <> 'guest' and m.user_id is not null;
  -- Was die ausgeloste Person meldet, gilt sofort
  if v_rep.kind <> 'veto' or v_yes * 2 > v_active then
    update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
    perform private.cancel_drawn(v_meal.id, v_rep.kind, case v_rep.kind when 'no_table' then 'pot' else 'replace' end,
      case when v_rep.kind <> 'veto' then v_rep.reported_by end);
  elsif v_no * 2 >= v_active then
    update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
  end if;
end;
$$;

create or replace function public.report_entry(p_entry uuid, p_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations;
  v_m public.group_members;
  v_meal public.meals;
  v_id uuid;
begin
  select * into v_r from public.rotations where id = (select rotation_id from public.rotation_entries where id = p_entry) for update;
  if v_r.id is null then
    perform private.fail('lot_not_found', 'Dieses Los gibt es nicht.');
  end if;
  v_m := private.my_active_member(v_r.group_id);
  if v_m.role = 'guest' then
    perform private.fail('guests_cannot', 'Gäste können das nicht.');
  end if;
  select * into v_meal from public.meals where entry_id = p_entry and status in ('planned', 'confirmed');
  if v_meal.id is null then
    perform private.fail('report_not_possible', 'Melden geht nur nach der Auslosung und bevor das Festmahl beginnt.');
  end if;
  if p_kind not in ('no_table', 'closed', 'veto') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "kind"}');
  end if;
  if p_kind <> 'veto' and v_meal.host_member_id is distinct from v_m.id then
    perform private.fail('veto_instead', 'Das meldet nur die ausgeloste Person. Du kannst ein Veto einlegen.');
  end if;
  if exists (select 1 from public.entry_reports where entry_id = p_entry and status = 'open') then
    perform private.fail('vote_running', 'Dazu läuft schon eine Abstimmung.');
  end if;
  insert into public.entry_reports (entry_id, kind, reported_by) values (p_entry, p_kind, v_m.id)
  returning id into v_id;
  insert into public.entry_report_votes (report_id, member_id, approve) values (v_id, v_m.id, true);
  perform private.resolve_report(v_id);
  return v_id;
end;
$$;

-- Sperrt die Runde, zu der die Meldung gehört, und liest die Meldung erst danach
create function private.lock_report(p_report uuid) returns public.entry_reports
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports;
begin
  perform 1 from public.rotations where id = (select e.rotation_id from public.entry_reports r
    join public.rotation_entries e on e.id = r.entry_id where r.id = p_report) for update;
  select * into v_rep from public.entry_reports where id = p_report;
  if v_rep.id is null then
    perform private.fail('report_not_found', 'Diese Meldung gibt es nicht.');
  end if;
  return v_rep;
end;
$$;

create or replace function public.vote_report(p_report uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports := private.lock_report(p_report);
  v_m public.group_members := private.my_active_member(private.entry_group(v_rep.entry_id));
begin
  if v_m.role = 'guest' then
    perform private.fail('guests_cannot', 'Gäste können das nicht.');
  end if;
  if v_rep.status <> 'open' or v_rep.created_at <= now() - interval '24 hours' then
    perform private.fail('vote_over', 'Diese Abstimmung ist schon vorbei.');
  end if;
  insert into public.entry_report_votes (report_id, member_id, approve)
  values (p_report, v_m.id, coalesce(p_approve, false))
  on conflict (report_id, member_id) do update set approve = excluded.approve, voted_at = now();
  perform private.resolve_report(p_report);
  return (select status from public.entry_reports where id = p_report);
end;
$$;

create or replace function public.withdraw_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports := private.lock_report(p_report);
  v_m public.group_members := private.my_active_member(private.entry_group(v_rep.entry_id));
begin
  if v_rep.reported_by is distinct from v_m.id then
    perform private.fail('not_your_report', 'Zurückziehen kann nur, wer gemeldet hat.');
  end if;
  if v_rep.status <> 'open' then
    perform private.fail('vote_over', 'Diese Abstimmung ist schon vorbei.');
  end if;
  update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
end;
$$;

-- 6. Das Festmahl

-- Auch Admins dürfen starten, falls die ausgeloste Person nicht reagiert. Dann ist dabei, wer in der Liste steht.
create or replace function public.start_meal(p_meal uuid, p_participants uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
  v_host boolean := v_meal.host_member_id is not distinct from v_m.id;
  v_ids uuid[];
  v_min smallint;
begin
  if not v_host and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;

  if v_host then
    p_participants := p_participants || v_m.id;
  end if;
  v_ids := array(select id from public.group_members
                  where group_id = v_meal.group_id and status = 'active' and role <> 'guest' and id = any (p_participants));
  if exists (select 1 from unnest(p_participants) x where (x = any (v_ids)) is not true) then
    perform private.fail('person_not_in_group', 'Mindestens eine Person ist nicht in der Gruppe.');
  end if;
  select min_participants into v_min from public.groups where id = v_meal.group_id;
  if cardinality(v_ids) < v_min then
    perform private.fail('too_few', 'Ihr müsst mindestens {need} sein.', jsonb_build_object('need', v_min, 'have', cardinality(v_ids)));
  end if;

  insert into public.meal_participants (meal_id, member_id) select p_meal, unnest(v_ids);
  update public.entry_reports set status = 'rejected', resolved_at = now() where entry_id = v_meal.entry_id and status = 'open';
  update public.meals set status = 'running', started_at = now() where id = p_meal;
end;
$$;

create or replace function public.finish_meal(p_meal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_m.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  if not exists (select 1 from public.ratings where meal_id = p_meal) then
    perform private.fail('no_ratings', 'Es gibt noch keine Bewertung. Bewertet zuerst oder sagt das Festmahl ab.');
  end if;
  perform private.complete_meal(p_meal);
end;
$$;

-- Ohne eine einzige Bewertung schließt nichts von selbst ab
create or replace function private.complete_meal_if_all_rated(p_meal uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.ratings where meal_id = p_meal) and not exists (
    select 1 from public.meal_participants p
      join public.group_members m on m.id = p.member_id
     where p.meal_id = p_meal and m.status <> 'left'
       and (m.user_id is not null or m.role = 'guest')
       and not exists (select 1 from public.ratings r where r.meal_id = p_meal and r.member_id = p.member_id)
  ) then
    perform private.complete_meal(p_meal);
  end if;
end;
$$;

-- Alles andere, was ein Festmahl ändert, sperrt auf dieselbe Weise
do $do$
declare
  v_f record;
  v_new text;
  v_n integer := 0;
begin
  for v_f in select oid, pg_get_functiondef(oid) as source from pg_proc
              where pronamespace = 'public'::regnamespace and prosrc ~ 'from public.meals where id = \S+ for update' loop
    v_new := replace(v_f.source, $$  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    perform private.fail('feast_not_found', 'Dieses Festmahl gibt es nicht.');
  end if;$$, $$  v_meal := private.lock_meal(p_meal);$$);
    v_new := replace(v_new, $$  select * into v_meal from public.meals where id = v_l.meal_id for update;$$, $$  v_meal := private.lock_meal(v_l.meal_id);$$);
    v_new := replace(v_new, 'v_meal.host_member_id <> v_m.id', 'v_meal.host_member_id is distinct from v_m.id');
    -- confirm_meal: Mit einer neuen Zeit kommen die Hinweise dazu nochmal
    v_new := replace(v_new, 'reserved_for = p_reserved_for', 'reserved_for = p_reserved_for, day_reminder_sent = false, overdue_reminder_sent = false');
    execute v_new;
    v_n := v_n + 1;
  end loop;
  -- add_meal_guest, confirm_meal, rate_meal, submit_guest_rating
  if v_n <> 4 or exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'from public.meals where id = \S+ for update') then
    raise exception 'Festmahl wird noch woanders gesperrt (% ersetzt)', v_n;
  end if;
end $do$;

-- 7. Jemand geht

-- Wer in einer Gruppe jemanden entfernt, selbst geht oder Rollen ändert, ist damit allein: zuerst die Runde, dann die Admins.
-- Sonst sehen zwei Admins, die zugleich gehen, jeweils den anderen noch, und am Ende ist keiner mehr da.
create function private.lock_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rotations where group_id = p_group and status <> 'finished' for update;
  perform 1 from public.group_members where group_id = p_group and role = 'admin' order by id for update;
end;
$$;

create or replace function private.retire_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.group_members;
  v_new uuid;
begin
  perform private.lock_group((select group_id from public.group_members where id = p_member));
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or v_m.status = 'left' then
    return;
  end if;
  update public.group_members
     set user_id = null, display_name = 'Gelöschter User', status = 'left', left_at = now(),
         role = case when role = 'guest' then 'guest' else 'member' end
   where id = v_m.id;
  -- Ausgelost, aber noch nicht gestartet: Es wird neu ausgelost
  perform private.cancel_drawn(id, 'host_left', 'dropped') from public.meals
   where host_member_id = v_m.id and status in ('planned', 'confirmed');
  -- Offene Vorschläge im Topf fliegen raus
  update public.rotation_entries e set state = 'dropped', updated_at = now()
    from public.rotations r
   where e.rotation_id = r.id and r.status <> 'finished'
     and e.member_id = v_m.id and e.state in ('pot', 'replace');
  -- Vielleicht fehlte nur noch diese Person: beim Bewerten oder für die Mehrheit
  perform private.complete_meal_if_all_rated(m.id) from public.meals m join public.meal_participants p on p.meal_id = m.id
   where p.member_id = v_m.id and m.status = 'running';
  perform private.resolve_report(r.id) from public.entry_reports r
   where r.status = 'open' and private.entry_group(r.entry_id) = v_m.group_id;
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
      perform private.notify(v_m.group_id, 'role', p_members => array[v_new]);
    end if;
  end if;
  -- Allein in der Gruppe: Gruppe geht mit (Mitglieder ohne Konto aus dem Import zählen mit)
  if not exists (select 1 from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role <> 'guest') then
    delete from public.groups where id = v_m.group_id;
  end if;
end;
$$;

do $do$
declare
  v_f record;
begin
  for v_f in select oid, prosrc, pg_get_functiondef(oid) as source from pg_proc
              where oid in ('public.remove_member(uuid)'::regprocedure, 'public.set_member_role(uuid, text)'::regprocedure) loop
    if v_f.prosrc !~ '\nbegin\n  select \* into v_m from' then
      raise exception '% sieht anders aus als gedacht', v_f.oid::regprocedure;
    end if;
    execute replace(v_f.source, E'\nbegin\n', E'\nbegin\n  perform private.lock_group((select group_id from public.group_members where id = p_member));\n');
  end loop;
end $do$;

-- Eine Gruppe ohne Admin gibt es nur, wenn niemand mit Konto übrig war: Wer dann kommt, übernimmt
do $do$
declare
  v_old text := pg_get_functiondef('public.join_group(text)'::regprocedure);
  v_new text := replace(v_old, $$  update public.group_invites set use_count$$, $$  update public.group_members set role = 'admin'
   where group_id = v_inv.group_id and user_id = auth.uid() and cardinality(private.admins(v_inv.group_id)) = 0;
  update public.group_invites set use_count$$);
begin
  if v_new = v_old then
    raise exception 'join_group sieht anders aus als gedacht';
  end if;
  execute v_new;
end $do$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  perform 1 from public.rotations where status <> 'finished'
     and group_id in (select group_id from public.group_members where user_id = auth.uid()) order by id for update;
  delete from auth.users where id = auth.uid();
end;
$$;

-- 8. Die Uhr. Läuft jede Minute für alle Gruppen und wartet dabei auf niemanden: Hat gerade jemand die Runde oder das Festmahl
-- in der Hand, ist es eine Minute später dran (skip locked). Klappt bei einer Gruppe etwas nicht, bekommen die anderen
-- trotzdem alles: Der Grund steht als Warnung im Protokoll der Datenbank, und die nächste Minute versucht es wieder.

-- Was ist zu diesem Festmahl gerade fällig? Drei Stunden vor dem Tisch, einen Tag danach, falls niemand gestartet hat,
-- zwölf Stunden nach dem Start und nach drei Tagen.
create function private.due_reminder(m public.meals) returns text
language sql stable set search_path = '' as $$
  select case
    when m.status in ('planned', 'confirmed') and not m.day_reminder_sent and m.reserved_for - interval '3 hours' <= now() then 'feast_day'
    when m.status in ('planned', 'confirmed') and not m.overdue_reminder_sent and m.reserved_for + interval '24 hours' <= now() then 'feast_overdue'
    when m.status = 'running' and not m.rating_reminder_sent and m.started_at + interval '12 hours' <= now() then 'rating_missing'
    when m.status = 'running' and not m.open_reminder_sent and m.started_at + interval '3 days' <= now() then 'feast_open' end
$$;

create or replace function private.tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_r public.rotations;
  v_off interval;
  v_due interval[];
  v_days integer;
  v_meal public.meals;
  v_rotation uuid;
  v_event text;
begin
  -- Das Ende der Pause ist erreicht
  for v_id in select id from public.rotations where paused_until <= now() loop
    begin
      perform 1 from public.rotations where id = v_id and paused_until <= now() for update skip locked;
      if found then
        perform private.resume(v_id);
      end if;
    exception when others then
      raise warning 'Pause beenden, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Frist vorbei: Der Topf schließt
  for v_id in select id from public.rotations where status = 'collecting' and paused_at is null and submit_until <= now() loop
    begin
      perform 1 from public.rotations where id = v_id for update skip locked;
      if found then
        perform private.refresh_rotation(v_id);
      end if;
    exception when others then
      raise warning 'Topf schließen, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Erinnerungen vor der Frist an alle, von denen kein Los im Topf ist. Nur die gerade fällige
  -- wird verschickt; ältere (z. B. bei kurzer Frist) werden still als erledigt markiert.
  for v_id in select id from public.rotations where status = 'collecting' and paused_at is null and submit_until > now() loop
    begin
      select * into v_r from public.rotations
       where id = v_id and status = 'collecting' and paused_at is null and submit_until > now() for update skip locked;
      select array_agg(o order by o desc) into v_due
        from unnest((select reminder_offsets from public.groups where id = v_r.group_id)) o
       where v_r.submit_until - o <= now() and not (o = any (v_r.reminders_sent));
      if v_due is not null then
        update public.rotations set reminders_sent = reminders_sent || v_due where id = v_r.id;
        v_off := v_due[array_length(v_due, 1)];
        -- „Morgen“ sagt der Kalender der Gruppe, nicht 24 Stunden: Bei der Zeitumstellung ist das nicht dasselbe
        v_days := case when v_off >= interval '1 day'
          then private.local_day(v_r.group_id, v_r.submit_until) - private.local_day(v_r.group_id) else 0 end;
        if v_r.submit_until - v_off > now() - interval '15 minutes' then
          perform private.notify(v_r.group_id, 'deadline_reminder',
            jsonb_build_object('time', v_r.submit_until, 'n', case when v_days > 0 then v_days
              else trunc(extract(epoch from v_off) / case when v_off >= interval '2 hours' then 3600 else 60 end) end),
            jsonb_build_object('rotation_id', v_r.id),
            p_members => array(select m.id from public.group_members m
                   where m.group_id = v_r.group_id and m.role <> 'guest'
                     and not exists (select 1 from public.rotation_entries e
                                      where e.rotation_id = v_r.id and e.member_id = m.id and e.state <> 'dropped')),
            p_text => 'deadline_reminder_' || case when v_days > 1 then 'days' when v_days = 1 then 'day'
              when v_off >= interval '2 hours' then 'hours' when v_off >= interval '1 hour' then 'hour' else 'minutes' end);
        end if;
      end if;
    exception when others then
      raise warning 'Erinnerung an die Frist, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Termin verstrichen, ohne dass ausgelost wurde
  for v_id in select r.id from public.meal_dates d join public.rotations r on r.id = d.rotation_id
               where d.status = 'open' and d.starts_at <= now() and r.paused_at is null loop
    begin
      select * into v_r from public.rotations where id = v_id and paused_at is null for update skip locked;
      update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open' and starts_at <= now();
      if found then
        perform private.notify(v_r.group_id, 'date_passed', '{}', jsonb_build_object('rotation_id', v_r.id),
          p_members => private.admins(v_r.group_id));
      end if;
    exception when others then
      raise warning 'Verstrichener Termin, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Hinweise zu einem Festmahl, jeder nur einmal
  for v_id in select m.id from public.meals m
               where m.status in ('planned', 'confirmed', 'running') and private.due_reminder(m) is not null loop
    begin
      select rotation_id into v_rotation from public.meals where id = v_id;
      perform 1 from public.rotations where id = v_rotation for update skip locked;
      continue when v_rotation is not null and not found;
      select * into v_meal from public.meals where id = v_id for update skip locked;
      v_event := private.due_reminder(v_meal);
      update public.meals
         set day_reminder_sent = day_reminder_sent or v_event = 'feast_day', overdue_reminder_sent = overdue_reminder_sent or v_event = 'feast_overdue',
             rating_reminder_sent = rating_reminder_sent or v_event = 'rating_missing', open_reminder_sent = open_reminder_sent or v_event = 'feast_open'
       where id = v_meal.id and v_event is not null;
      if found and (v_event <> 'feast_day' or v_meal.reserved_for > now()) then
        perform private.notify(v_meal.group_id, v_event,
          jsonb_build_object('place', (select name from private.places where id = v_meal.place_id),
            'clock', (select to_char(v_meal.reserved_for at time zone timezone, 'HH24:MI') from public.groups where id = v_meal.group_id)),
          jsonb_build_object('meal_id', v_meal.id),
          p_members => case v_event
            when 'feast_overdue' then private.admins(v_meal.group_id) || v_meal.host_member_id
            when 'feast_open' then private.admins(v_meal.group_id)
            when 'rating_missing' then array(select p.member_id from public.meal_participants p where p.meal_id = v_meal.id
              and not exists (select 1 from public.ratings r where r.meal_id = v_meal.id and r.member_id = p.member_id)) end);
      end if;
    exception when others then
      raise warning 'Hinweis zum Festmahl %: %', v_id, sqlerrm;
    end;
  end loop;

  return (select count(*) from public.notifications where sent_at is null)::integer;
end;
$$;

-- 9. Rechte: Nichts davon ruft die App direkt auf

revoke all on function private.admins(uuid), private.still_sent(interval[], timestamptz), private.resume(uuid, timestamptz),
  private.apply_rules(public.groups, public.groups), private.lock_meal(uuid), private.cancel_drawn(uuid, text, text, uuid),
  private.lock_report(uuid), private.lock_group(uuid), private.due_reminder(public.meals) from public, anon, authenticated;
