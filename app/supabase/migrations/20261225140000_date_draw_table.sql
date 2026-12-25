-- Schritt 18: Termin, Auslosung, Tisch. Nach Veto oder „gibt es nicht mehr“ bleiben Festmahl, Termin und ausgeloste Person,
-- nur das Restaurant wechselt. Zusagen haben eine Frist, und nach der Auslosung kann man weiter zu- und absagen.

-- 1. Spalten

-- Bis wann man antworten muss, um ausgelost werden zu können. Bisher zählte jede Antwort bis zur Auslosung.
alter table public.meal_dates add column answer_by timestamptz;
update public.meal_dates set answer_by = starts_at;
alter table public.meal_dates alter column answer_by set not null;

-- „Runde 4, Festmahl 3“: Abgesagte zählen nicht mit
alter table public.meals add column number integer;
update public.meals m set number = 1 + (select count(*) from public.meals o
  where o.rotation_id = m.rotation_id and o.status <> 'cancelled' and (o.created_at, o.id) < (m.created_at, m.id))
 where rotation_id is not null;

alter table public.meals drop constraint meals_cancel_reason_check;
update public.meals set cancel_reason = 'no_replacement' where cancel_reason in ('closed', 'veto');
alter table public.meals add constraint meals_cancel_reason_check
  check (cancel_reason in ('cant', 'no_table', 'no_replacement', 'admin', 'host_left'));
select private.let_app_read('public.meal_dates'), private.let_app_read('public.meals');

-- Vorhandene Runden: Bisher löschte „Tisch bestätigt“ ohne Zeit den Termin, und ein Los, das auf Ersatz wartet, hatte kein Festmahl
-- mehr. Solche Lose gehen raus (die Person kann neu einwerfen), sonst käme die Runde nie weiter.
update public.meals m set reserved_for = d.starts_at from public.meal_dates d
 where d.meal_id = m.id and d.status = 'drawn' and m.status in ('planned', 'confirmed') and m.reserved_for is null;
update public.rotation_entries e set state = 'dropped' where state = 'replace' and not exists (select 1 from public.meals where entry_id = e.id);
select private.refresh_rotation(id) from public.rotations where status = 'running';

-- 2. Mitteilungen

alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event in (
  'round_started', 'round_paused', 'round_resumed', 'deadline_reminder', 'deadline_changed', 'nudged', 'lot_removed', 'pot_empty',
  'pot_closed', 'date_set', 'date_passed', 'date_answer', 'drawn', 'meal_cancelled', 'veto_started', 'vote_result', 'place_closed',
  'place_replaced', 'table_confirmed', 'feast_day', 'feast_overdue', 'feast_started', 'feast_open', 'rating_missing', 'feast_closed',
  'friend_request', 'friend_accepted', 'role', 'rules', 'all'));

delete from private.texts where key in ('meal_cancelled_closed', 'meal_cancelled_veto', 'table_confirmed_open');
insert into private.texts (locale, key, title, body) values
  ('de', 'meal_cancelled_no_replacement', '{place} fällt aus', 'Es kam kein neues Restaurant. Es wird neu ausgelost.'),
  ('de', 'date_answer_yes', '{name} ist dabei', '{place}, {time}.'),
  ('de', 'date_answer_no', '{name} kann nicht', '{place}, {time}.'),
  ('de', 'vote_result_accepted', 'Veto angenommen', '{name} sucht statt {place} ein neues Restaurant aus.'),
  ('de', 'vote_result_rejected', 'Veto abgelehnt', 'Es bleibt bei {place}.'),
  ('de', 'vote_result_expired', 'Veto abgelaufen', 'Es kam keine Mehrheit zusammen. Es bleibt bei {place}.'),
  ('de', 'place_closed', '{place} gibt es nicht mehr', '{name} sucht ein neues Restaurant aus.'),
  ('de', 'place_replaced', 'Neues Restaurant: {place}', '{name} hat Ersatz gefunden. Der Tisch fehlt noch.'),
  ('de', 'table_confirmed_vote', 'Der Tisch steht', '{place}, {time}. Bist du dabei?'),
  ('de', 'table_confirmed_time', 'Neue Uhrzeit für {place}', 'Euer Tisch ist jetzt für {time} reserviert.');

-- Mitteilung zu einem Festmahl: {name} ist die ausgeloste Person
create function private.notify_meal(p_meal uuid, p_event text, p_text text default null, p_exclude uuid default null) returns void
language sql security definer set search_path = '' as $$
  select private.notify(m.group_id, p_event, jsonb_build_object('name', private.member_name(m.host_member_id), 'time', m.reserved_for,
      'place', (select name from private.places where id = m.place_id)), jsonb_build_object('meal_id', m.id), p_exclude => p_exclude, p_text => p_text)
    from public.meals m where m.id = p_meal
$$;

-- 3. Der Termin

create or replace function private.on_meal_date() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'open' then  -- den Termin zu einem spontanen Festmahl nennt schon confirm_meal
    perform private.notify(private.rotation_group(new.rotation_id), 'date_set', jsonb_build_object('time', new.starts_at),
      jsonb_build_object('date_id', new.id, 'rotation_id', new.rotation_id), p_exclude => new.created_by);
  end if;
  return new;
end;
$$;

-- Antworten bis zum Vortag um 20 Uhr. Ist das schon vorbei: bis zwei Stunden vorher, und wenn auch das nicht reicht, bis es losgeht.
create function private.default_answer_by(p_group uuid, p_starts_at timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when x.eve > now() then x.eve when p_starts_at - interval '2 hours' > now() then p_starts_at - interval '2 hours' else p_starts_at end
    from (select private.local_time(p_group, private.local_day(p_group, p_starts_at) - 1, '20:00') as eve) x
$$;

drop function public.set_meal_date(uuid, timestamptz);
create function public.set_meal_date(p_rotation uuid, p_starts_at timestamptz, p_answer_by timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_id uuid;
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status = 'finished' then
    perform private.fail('round_over', 'Diese Runde ist schon vorbei.');
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    perform private.fail('date_in_past', 'Der Termin muss in der Zukunft liegen.');
  end if;
  if p_answer_by <= now() or p_answer_by > p_starts_at then
    perform private.fail('answer_by_invalid', 'Die Frist für Antworten muss zwischen jetzt und dem Termin liegen.');
  end if;
  update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  insert into public.meal_dates (rotation_id, starts_at, answer_by, created_by)
  values (v_r.id, p_starts_at, coalesce(p_answer_by, private.default_answer_by(v_r.group_id, p_starts_at)), v_m.id)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.set_meal_date(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.set_meal_date(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- Offen, bis das Festmahl startet. Für die Auslosung zählt nur, wer bis answer_by zugesagt hat.
create or replace function public.answer_meal_date(p_date uuid, p_available boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.meal_dates;
  v_m public.group_members;
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = (select rotation_id from public.meal_dates where id = p_date) for update;
  select * into v_d from public.meal_dates where id = p_date;
  if v_d.id is null then
    perform private.fail('date_not_found', 'Diesen Termin gibt es nicht.');
  end if;
  v_m := private.my_active_member(private.rotation_group(v_d.rotation_id));
  select * into v_meal from public.meals where id = v_d.meal_id and status in ('planned', 'confirmed');
  if not (v_d.status = 'open' and v_d.starts_at > now() or v_d.status = 'drawn' and v_meal.id is not null) then
    perform private.fail('date_closed', 'Dieser Termin steht nicht mehr zur Abstimmung.');
  end if;
  if v_meal.host_member_id = v_m.id and p_available is not true then
    perform private.fail('you_are_drawn', 'Du bist ausgelost. Gib zuerst das Los zurück, wenn du nicht kannst.');
  end if;
  insert into public.meal_date_answers as a (date_id, member_id, available) values (p_date, v_m.id, coalesce(p_available, false))
  on conflict (date_id, member_id) do update set available = excluded.available, answered_at = now()
   where a.available <> excluded.available;
  if found and v_meal.id is not null then
    perform private.notify(v_meal.group_id, 'date_answer', jsonb_build_object('name', private.member_name(v_m.id), 'time', v_meal.reserved_for,
        'place', (select name from private.places where id = v_meal.place_id)), jsonb_build_object('meal_id', v_meal.id),
      p_members => array[v_meal.host_member_id], p_text => case when p_available then 'date_answer_yes' else 'date_answer_no' end);
  end if;
end;
$$;

-- 4. Der Topf

-- Wer ist drin, wer setzt aus, wer kann am Termin? Ohne Restaurants. can_come heißt: rechtzeitig zugesagt, leer heißt: noch keine
-- Antwort. Goldene Tickets sieht nur die Person selbst, sonst verrät die Zahl, wer sein Los geändert hat.
create function public.pot_status(p_rotation uuid)
returns table (member_id uuid, entry_id uuid, submitted_at timestamptz, state text, sits_out boolean, can_come boolean, tickets_left integer)
language sql stable security definer set search_path = '' as $$
  select m.id, e.id, e.submitted_at, e.state, coalesce(e.sits_out_next and e.state = 'pot', false), a.available and a.answered_at <= d.answer_by,
         case when m.user_id = auth.uid() then greatest(0, g.tickets_per_rotation
           - (select count(*) from public.ticket_uses u where u.rotation_id = r.id and u.member_id = m.id))::integer end
    from public.rotations r
    join public.groups g on g.id = r.group_id
    join public.group_members m on m.group_id = r.group_id and m.status = 'active' and m.role <> 'guest'
    left join public.rotation_entries e on e.rotation_id = r.id and e.member_id = m.id and e.state <> 'dropped'
    left join public.meal_dates d on d.id = (
      select x.id from public.meal_dates x left join public.meals f on f.id = x.meal_id
       where x.rotation_id = r.id and (x.status = 'open' or x.status = 'drawn' and f.status in ('planned', 'confirmed', 'running'))
       order by x.status = 'drawn' desc limit 1)
    left join public.meal_date_answers a on a.date_id = d.id and a.member_id = m.id
   where r.id = p_rotation and private.is_member(r.group_id)
   order by e.submitted_at, m.id
$$;
revoke all on function public.pot_status(uuid) from public, anon;
grant execute on function public.pot_status(uuid) to authenticated, service_role;
drop function public.rotation_submitters(uuid);

create or replace function public.remove_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations;
  v_e public.rotation_entries;
  v_me uuid;
begin
  select * into v_r from public.rotations where id = (select rotation_id from public.rotation_entries where id = p_entry) for update;
  if v_r.id is null or not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  v_me := private.member_id(v_r.group_id);
  select * into v_e from public.rotation_entries where id = p_entry;
  if v_e.state = 'replace' then  -- Der Ersatz kommt nicht: neu auslosen
    perform private.cancel_drawn((select id from public.meals where entry_id = p_entry), 'no_replacement', 'dropped', v_me);
    return;
  elsif v_e.state <> 'pot' then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  update public.rotation_entries set state = 'dropped', updated_at = now() where id = p_entry;
  v_r := private.refresh_rotation(v_r.id);
  if v_e.member_id <> v_me then
    perform private.notify(v_r.group_id, 'lot_removed', '{}', jsonb_build_object('rotation_id', v_r.id), p_members => array[v_e.member_id],
      p_text => case v_r.status when 'running' then 'lot_removed_closed' when 'finished' then 'lot_removed_over' end);
  end if;
end;
$$;

-- 5. Kein Ersatz, kein Tisch, Veto

-- Zählt die Stimmen von allen, die abstimmen können: mit Konto und noch in der Gruppe
create or replace function private.resolve_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports := (select r from public.entry_reports r where r.id = p_report);
  v_meal public.meals := (select m from public.meals m where m.entry_id = v_rep.entry_id);
  v_active integer;
  v_yes integer;
  v_no integer;
  -- Wer mit der eigenen Stimme entscheidet, sieht das Ergebnis schon. Wer jemanden entfernt, noch nicht.
  v_voter uuid := (select member_id from public.entry_report_votes where report_id = p_report and member_id = private.member_id(v_meal.group_id));
begin
  select count(*), count(*) filter (where v.approve), count(*) filter (where not v.approve) into v_active, v_yes, v_no
    from public.group_members m left join public.entry_report_votes v on v.report_id = p_report and v.member_id = m.id
   where m.group_id = v_meal.group_id and m.status = 'active' and m.role <> 'guest' and m.user_id is not null;
  if v_rep.kind = 'veto' and v_yes * 2 <= v_active then
    if v_no * 2 >= v_active then
      update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
      perform private.notify_meal(v_meal.id, 'vote_result', 'vote_result_rejected', v_voter);
    end if;
    return;
  end if;
  -- Was die ausgeloste Person meldet, gilt sofort
  update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
  if v_rep.kind = 'no_table' then
    perform private.cancel_drawn(v_meal.id, 'no_table', 'pot', v_rep.reported_by);
    return;
  end if;
  -- Festmahl, Termin und ausgeloste Person bleiben. Das Los wartet auf ein neues Restaurant, und der Tisch ist wieder offen.
  update public.rotation_entries set state = 'replace', updated_at = now() where id = v_rep.entry_id;
  update public.meals set status = 'planned', confirmed_at = null where id = v_meal.id;
  if v_rep.kind = 'veto' then
    perform private.notify_meal(v_meal.id, 'vote_result', 'vote_result_accepted', v_voter);
  else
    perform private.notify_meal(v_meal.id, 'place_closed', p_exclude => v_rep.reported_by);
  end if;
end;
$$;

create or replace function public.replace_entry(p_entry uuid, p_place uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rotation uuid := (select e.rotation_id from public.rotation_entries e join public.group_members m on m.id = e.member_id
                       where e.id = p_entry and m.user_id = auth.uid());
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = v_rotation for update;
  if v_rotation is null or (select state from public.rotation_entries where id = p_entry) <> 'replace' then
    perform private.fail('nothing_to_replace', 'Ersetzen geht nur bei deinem eigenen Los, wenn es ein neues Restaurant braucht.');
  end if;
  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  if p_place = (select place_id from public.rotation_entries where id = p_entry) then
    perform private.fail('same_place', 'Nimm ein anderes Restaurant als bisher.');
  end if;
  -- Gebremst wie beim Einwerfen: Sonst probiert jemand mit „gibt es nicht mehr“ und Ersatz durch, was noch im Topf liegt
  if private.too_many('lot', 20, '1 day') then
    perform private.fail('too_many_lots', 'Du hast in den letzten 24 Stunden zu viele Lose eingeworfen. Probier es später nochmal.');
  end if;
  insert into private.attempts (user_id, kind) values (auth.uid(), 'lot');
  update public.rotation_entries set place_id = p_place, note = btrim(p_note), state = 'drawn', updated_at = now() where id = p_entry;
  update public.meals set place_id = p_place where entry_id = p_entry returning * into v_meal;
  perform private.notify_meal(v_meal.id, 'place_replaced', p_exclude => v_meal.host_member_id);
end;
$$;

-- Nach 24 Stunden ist eine Abstimmung vorbei. Wie die Uhr: jede für sich, und ohne auf jemanden zu warten.
create or replace function private.expire_reports() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rep record;
begin
  for v_rep in select r.id, r.entry_id, e.rotation_id from public.entry_reports r join public.rotation_entries e on e.id = r.entry_id
                where r.status = 'open' and r.created_at <= now() - interval '24 hours' loop
    begin
      perform 1 from public.rotations where id = v_rep.rotation_id for update skip locked;
      continue when not found;
      update public.entry_reports set status = 'rejected', resolved_at = now() where id = v_rep.id and status = 'open';
      if found then
        perform private.notify_meal((select id from public.meals where entry_id = v_rep.entry_id), 'vote_result', 'vote_result_expired');
      end if;
    exception when others then
      raise warning 'Abstimmung %: %', v_rep.id, sqlerrm;
    end;
  end loop;
end;
$$;

-- 6. Der Tisch

-- Ohne Zeit gilt der Termin. Haben alle über den Tag abgestimmt, ändert sich höchstens die Uhrzeit. Spontan sucht die ausgeloste
-- Person den Tag aus, und alle können dann zu- oder absagen; bei einem anderen Tag beginnen die Antworten von vorn. Genauso geht es,
-- wenn der abgestimmte Tag schon vorbei ist, zum Beispiel weil der Ersatz zu spät kam.
-- Nochmal aufrufen heißt ändern.
create or replace function public.confirm_meal(p_meal uuid, p_reserved_for timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
  v_time timestamptz := coalesce(p_reserved_for, v_meal.reserved_for);
  v_date uuid := (select id from public.meal_dates where meal_id = p_meal and status = 'drawn');
  v_new_day boolean;
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_m.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where id = v_meal.entry_id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if v_time is null then
    perform private.fail('time_missing', 'Sag dazu, für wann der Tisch reserviert ist.');
  end if;
  if v_time <= now() and (v_meal.status = 'planned' or v_time <> v_meal.reserved_for) then
    perform private.fail('date_in_past', 'Der Termin muss in der Zukunft liegen.');
  end if;
  v_new_day := v_date is null or private.local_day(v_meal.group_id, v_time) <> private.local_day(v_meal.group_id, v_meal.reserved_for);
  if v_new_day and v_date is not null and v_meal.reserved_for > now() and (select scheduling from public.groups where id = v_meal.group_id) = 'planned' then
    perform private.fail('day_is_fixed', 'Der Tag steht durch die Abstimmung fest. Ändern lässt sich nur die Uhrzeit.');
  end if;

  if v_new_day and v_meal.rotation_id is not null then
    update public.meal_dates set status = 'cancelled' where id = v_date;
    insert into public.meal_dates (rotation_id, starts_at, answer_by, created_by, status, meal_id)
    values (v_meal.rotation_id, v_time, v_time, v_m.id, 'drawn', p_meal) returning id into v_date;
    insert into public.meal_date_answers (date_id, member_id, available) values (v_date, v_meal.host_member_id, true);
  end if;
  update public.meals set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), reserved_for = v_time,
         day_reminder_sent = day_reminder_sent and not v_new_day, overdue_reminder_sent = overdue_reminder_sent and v_time = reserved_for
   where id = p_meal;
  if v_new_day or v_meal.status = 'planned' or v_time <> v_meal.reserved_for then
    perform private.notify_meal(p_meal, 'table_confirmed',
      case when v_new_day then 'table_confirmed_vote' when v_meal.status = 'confirmed' then 'table_confirmed_time' end, v_m.id);
  end if;
end;
$$;

-- 7. Kleine Änderungen an vorhandenen Funktionen. Fehlt eine Stelle, bricht die Migration ab.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_source text := pg_get_functiondef(p_function);
begin
  if (length(v_source) - length(replace(v_source, p_old, ''))) <> length(p_old) then
    raise exception '% sieht anders aus als gedacht: %', p_function, p_old;
  end if;
  execute replace(v_source, p_old, p_new);
end;
$$;

-- Ausgelost wird unter rechtzeitigen Zusagen, und das Festmahl bekommt seine Nummer
select pg_temp.patch('public.draw_rotation(uuid)', 'a.member_id = e.member_id and a.available)', 'a.member_id = e.member_id and a.available and a.answered_at <= v_date.answer_by)');
select pg_temp.patch('public.draw_rotation(uuid)', 'insert into public.meals (group_id, rotation_id, place_id, entry_id, host_member_id, reserved_for)
  values (v_r.group_id, v_r.id, v_e.place_id, v_e.id, v_e.member_id, v_date.starts_at)', 'insert into public.meals (group_id, rotation_id, number, place_id, entry_id, host_member_id, reserved_for)
  values (v_r.group_id, v_r.id, 1 + (select count(*) from public.meals where rotation_id = v_r.id and status <> ''cancelled''),
          v_e.place_id, v_e.id, v_e.member_id, v_date.starts_at)');

-- Fehlt der Ersatz noch, geht weder Melden noch Starten
select pg_temp.patch('public.report_entry(uuid, text)', '  if p_kind not in (', '  if (select state from public.rotation_entries where id = p_entry) = ''replace'' then
    perform private.fail(''replacement_missing'', ''Für das ausgeloste Los fehlt noch ein neues Restaurant.'');
  end if;
  if p_kind not in (');
select pg_temp.patch('public.start_meal(uuid, uuid[])', '  if v_host then
', '  if exists (select 1 from public.rotation_entries where id = v_meal.entry_id and state = ''replace'') then
    perform private.fail(''replacement_missing'', ''Für das ausgeloste Los fehlt noch ein neues Restaurant.'');
  end if;
  if v_host then
');

-- Ein Restaurant, das es nicht wird, kommt nicht zurück in den Topf. Und nur der gültige Termin geht wieder auf.
select pg_temp.patch('private.cancel_drawn(uuid, text, text, uuid)', '= ''active'' then p_lot', '= ''active'' and state <> ''replace'' then p_lot');
select pg_temp.patch('private.cancel_drawn(uuid, text, text, uuid)', 'where meal_id = p_meal;', 'where meal_id = p_meal and status = ''drawn'';');
select pg_temp.patch('private.cancel_drawn(uuid, text, text, uuid)', '-- Ohne die Person ist auch ihr Los raus, sonst wartet die Runde für immer auf sie',
  '-- Raus ist das Los ohne die Person, sonst wartet die Runde für immer auf sie, und wenn es ein neues Restaurant bräuchte');

-- Heute ist Festmahl: aber nicht in einem Restaurant, für das noch Ersatz fehlt
select pg_temp.patch('private.due_reminder(public.meals)', 'm.reserved_for - interval ''3 hours'' <= now() then', 'm.reserved_for - interval ''3 hours'' <= now()
      and not exists (select 1 from public.rotation_entries where id = m.entry_id and state = ''replace'') then');

-- „Der Tisch steht“ verschickt jetzt confirm_meal
select pg_temp.patch('private.on_meal_change()', $$    if new.status = 'confirmed' then
      perform private.notify(new.group_id, 'table_confirmed', v_params, v_data, p_exclude => new.host_member_id,
        p_text => case when new.reserved_for is null then 'table_confirmed_open' end);
    elsif$$, '    if');
drop function pg_temp.patch(regprocedure, text, text);

revoke all on function private.notify_meal(uuid, text, text, uuid), private.default_answer_by(uuid, timestamptz) from public, anon, authenticated;
