-- Schritt 15: Grundlage für Sprache und Zeit.
-- Jeder Fehler bekommt einen Schlüssel, Push und Postfach holen ihre Texte je Sprache aus einer Tabelle, jede Gruppe hat
-- ihre Zeitzone. Sichtbare Wörter ab jetzt: Runde, Festmahl, ausgelost, Los, Topf, Sonderfestmahl.

-- 1. Bausteine für Texte und Fehler

-- Setzt Werte ein: {name} wird zu p_params ->> 'name'. Alles in einem Durchgang, damit ein Name, der selbst {time} heißt,
-- nichts auslöst. Fehlt ein Wert, bleibt der Platzhalter stehen.
create function private.fill(p_text text, p_params jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(coalesce(x.found[1], p_params ->> x.found[2], '{' || x.found[2] || '}'), '' order by x.n), '')
    from regexp_matches(p_text, '([^{]+)|\{(\w+)\}', 'g') with ordinality as x (found, n)
$$;

-- Der einzige Weg, der App einen Fehler zu melden. Sie übersetzt über den Schlüssel (error.hint) und zeigt sonst den
-- deutschen Satz (error.message). Werte wie {max} stehen dazu als JSON in error.details.
-- Schlüssel und Satz stehen immer wörtlich im Aufruf, daraus entsteht types/errors.ts.
create function private.fail(p_key text, p_text text, p_data jsonb default '{}') returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = private.fill(p_text, p_data), hint = p_key, detail = p_data::text;
end;
$$;

-- 2. Zeitzone der Gruppe. Die App trägt beim Gründen die des Handys ein, Admins können sie ändern.

alter table public.groups add column timezone text not null default 'Europe/Berlin';
grant update (timezone) on public.groups to authenticated;

create function private.check_timezone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "timezone"}');
  end if;
  return new;
end;
$$;
create trigger check_timezone before insert or update of timezone on public.groups
  for each row execute function private.check_timezone();

-- Welcher Tag ist dort, und wann ist dort 20 Uhr? Rechnet die Zeitumstellung mit.
create function private.local_day(p_group uuid, p_at timestamptz default now()) returns date
language sql stable security definer set search_path = '' as $$
  select (p_at at time zone timezone)::date from public.groups where id = p_group
$$;
create function private.local_time(p_group uuid, p_day date, p_time time) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (p_day + p_time) at time zone timezone from public.groups where id = p_group
$$;

-- „Fr., 18. Dez., 19:30“, auf Englisch „Fri, 18 Dec, 19:30“
create function private.when_text(p_at timestamptz, p_tz text, p_locale text) returns text
language sql stable set search_path = '' as $$
  select case p_locale
           when 'en' then to_char(x.local, 'Dy, FMDD Mon, HH24:MI')
           else (array['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'])[extract(isodow from x.local)::int]
             || to_char(x.local, ', FMDD. ')
             || (array['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'])[extract(month from x.local)::int]
             || to_char(x.local, ', HH24:MI')
         end
    from (select p_at at time zone p_tz as local) x
$$;

-- 3. Texte für Push und Postfach. Der Schlüssel ist das Ereignis, eigene Fassungen heißen <ereignis>_<fassung>.
-- Ohne Emojis: Im Postfach steht ein Symbol daneben, der Push setzt später sein eigenes davor.

create table private.texts (
  key text not null,
  locale text not null,
  title text not null,
  body text not null default '',
  primary key (key, locale)
);

insert into private.texts (locale, key, title, body) values
  ('de', 'round_started', 'Runde {number} startet', 'Wirf bis {time} ein Restaurant in den Topf.'),
  ('de', 'deadline_reminder_days', 'Topf schließt in {n} Tagen', 'Dein Vorschlag fehlt noch. Frist: {time}.'),
  ('de', 'deadline_reminder_day', 'Topf schließt morgen', 'Dein Vorschlag fehlt noch. Frist: {time}.'),
  ('de', 'deadline_reminder_hours', 'Topf schließt in {n} Stunden', 'Dein Vorschlag fehlt noch. Frist: {time}.'),
  ('de', 'deadline_reminder_hour', 'Topf schließt in einer Stunde', 'Dein Vorschlag fehlt noch. Frist: {time}.'),
  ('de', 'deadline_reminder_minutes', 'Topf schließt in {n} Minuten', 'Dein Vorschlag fehlt noch. Frist: {time}.'),
  ('de', 'nudged', '{name} hat dich angestupst', 'Du hast noch keinen Vorschlag im Topf.'),
  ('de', 'pot_closed', 'Der Topf ist zu', 'Alle Vorschläge sind drin. Bald wird ausgelost.'),
  ('de', 'date_set', 'Termin steht fest', '{time}. Bist du dabei?'),
  ('de', 'drawn', '{name} ist ausgelost', '{name} organisiert das nächste Festmahl: {place}.'),
  ('de', 'drawn_you', 'Du bist ausgelost', 'Dein Vorschlag {place} ist dran. Kümmer dich um den Tisch.'),
  ('de', 'meal_cancelled_no_table', '{place} fällt aus', 'Dort ist kein Tisch frei. Es wird neu ausgelost.'),
  ('de', 'meal_cancelled_closed', '{place} fällt aus', 'Das Restaurant gibt es nicht mehr. Es wird neu ausgelost.'),
  ('de', 'veto_started', '{name} legt ein Veto ein', 'Es geht um {place}. Stimm in den nächsten 24 Stunden ab.'),
  ('de', 'table_confirmed', 'Der Tisch steht', '{place}, {time}.'),
  ('de', 'table_confirmed_open', 'Der Tisch steht', '{place}. Bis bald!'),
  ('de', 'feast_day', 'Heute ist Festmahl', '{place}, {clock} Uhr.'),
  ('de', 'feast_started', 'Das Festmahl läuft', '{place}: Guten Appetit! Vergiss nicht zu bewerten.'),
  ('de', 'rating_missing', 'Deine Bewertung fehlt noch', 'Wie war es bei {place}?'),
  ('de', 'feast_closed', 'Festmahl abgeschlossen', '{place}: Die Noten sind aufgedeckt.'),
  ('de', 'friend_request', '{name} möchte mit dir befreundet sein', ''),
  ('de', 'friend_accepted', 'Du und {name} seid jetzt befreundet', ''),
  ('de', 'role', 'Du bist jetzt Admin', 'In {group} gibt es keinen anderen Admin mehr. Du bist am längsten dabei.'),
  ('de', 'rules', 'Neue Regeln', '{name} hat die Regeln von {group} geändert. Sie gelten ab sofort.');

-- Der Text in der gewünschten Sprache, sonst auf Deutsch. {time} (Zeitpunkt, dazu tz als Zeitzone) wird so geschrieben,
-- wie es zur Sprache des Textes passt.
create function private.render(p_key text, p_locale text, p_params jsonb default '{}') returns table (title text, body text)
language sql stable security definer set search_path = '' as $$
  select private.fill(t.title, p.params), private.fill(t.body, p.params)
    from (select * from private.texts where key = p_key and locale in (p_locale, 'de') order by locale = 'de' limit 1) t,
         lateral (select p_params || jsonb_build_object('time',
                    private.when_text((p_params ->> 'time')::timestamptz, p_params ->> 'tz', t.locale)) as params) p
$$;

-- 4. Mitteilungen. Die Ereignisse heißen jetzt so, wie sie bleiben (Tabelle in Schritt 21 des Backend-Plans).

alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event in (
  'round_started', 'deadline_reminder', 'nudged', 'pot_closed', 'date_set', 'drawn', 'meal_cancelled', 'veto_started',
  'table_confirmed', 'feast_day', 'feast_started', 'rating_missing', 'feast_closed', 'friend_request', 'friend_accepted',
  'role', 'rules', 'all'));

-- An eine Person, in ihrer Sprache, falls sie das Ereignis nicht abgeschaltet hat. p_params füllt den Text (die Gruppe
-- kommt von allein dazu), p_data ist für die App, p_text der Textschlüssel, wenn er nicht wie das Ereignis heißt.
-- Fehlt ein Text, steht der Schlüssel da: Die Mitteilung geht nicht verloren und hält nichts auf.
create function private.notify_user(p_user uuid, p_group uuid, p_event text, p_params jsonb default '{}',
  p_data jsonb default '{}', p_text text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, group_id, event, title, body, data)
  select u.id, g.id, p_event, coalesce(t.title, p_text, p_event), coalesce(t.body, ''),
         p_data || jsonb_strip_nulls(jsonb_build_object('event', p_event, 'group_id', g.id))
    from public.profiles u
    left join public.groups g on g.id = p_group
    left join lateral private.render(coalesce(p_text, p_event), u.locale,
                p_params || jsonb_build_object('group', g.name, 'tz', g.timezone)) t on true
   where u.id = p_user and private.wants(u.id, p_group, p_event)
$$;

-- An alle Aktiven der Gruppe, an p_members oder an alle außer p_exclude
drop function private.notify(uuid, text, text, text, jsonb, uuid[], uuid);
create function private.notify(p_group uuid, p_event text, p_params jsonb default '{}', p_data jsonb default '{}',
  p_members uuid[] default null, p_exclude uuid default null, p_text text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_user(m.user_id, p_group, p_event, p_params, p_data, p_text)
     from public.group_members m
    where m.group_id = p_group and m.status = 'active' and m.user_id is not null
      and (p_members is null or m.id = any (p_members))
      and m.id is distinct from p_exclude;
end;
$$;

create or replace function private.on_rotation_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := jsonb_build_object('rotation_id', new.id);
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.group_id, 'round_started', jsonb_build_object('number', new.number, 'time', new.submit_until),
      v_data, p_exclude => new.created_by);
  elsif old.status = 'collecting' and new.status = 'running' then
    perform private.notify(new.group_id, 'pot_closed', '{}', v_data);
  end if;
  return new;
end;
$$;

create or replace function private.on_meal_date() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(private.rotation_group(new.rotation_id), 'date_set', jsonb_build_object('time', new.starts_at),
    jsonb_build_object('date_id', new.id, 'rotation_id', new.rotation_id), p_exclude => new.created_by);
  return new;
end;
$$;

create or replace function private.on_meal_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := jsonb_build_object('name', private.member_name(new.host_member_id), 'time', new.reserved_for,
                                       'place', (select name from public.places where id = new.place_id));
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
    end if;
  end if;
  return new;
end;
$$;

-- „Kein Tisch“ und „Gibt es nicht mehr“ meldet nur die ausgeloste Person, das gilt sofort. Alle anderen legen ein Veto ein.
create or replace function private.on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = new.entry_id);
begin
  perform private.notify(private.rotation_group(v_e.rotation_id),
    case when new.kind = 'veto' then 'veto_started' else 'meal_cancelled' end,
    jsonb_build_object('name', private.member_name(new.reported_by), 'place', (select name from public.places where id = v_e.place_id)),
    jsonb_build_object('report_id', new.id), p_exclude => new.reported_by,
    p_text => case when new.kind <> 'veto' then 'meal_cancelled_' || new.kind end);
  return new;
end;
$$;

create or replace function private.on_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_asked uuid := case when new.user_a = new.requested_by then new.user_b else new.user_a end;
begin
  if tg_op = 'INSERT' then
    perform private.notify_user(v_asked, null, 'friend_request',
      jsonb_build_object('name', (select display_name from public.profiles where id = new.requested_by)),
      jsonb_build_object('user_id', new.requested_by));
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform private.notify_user(new.requested_by, null, 'friend_accepted',
      jsonb_build_object('name', (select display_name from public.profiles where id = v_asked)),
      jsonb_build_object('user_id', v_asked));
  end if;
  return new;
end;
$$;

create or replace function private.on_rules_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_by uuid := private.member_id(new.id);
begin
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

create or replace function private.retire_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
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

create or replace function public.poke_member(p_rotation uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
  v_me public.group_members;
  v_lot text := (select state from public.rotation_entries where rotation_id = p_rotation and member_id = p_member);
begin
  if v_r.id is null then
    perform private.fail('round_not_found', 'Diese Runde gibt es nicht.');
  end if;
  v_me := private.my_active_member(v_r.group_id);
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  -- Wessen Los herausgenommen wurde, kann gerade kein neues einwerfen
  if p_member = v_me.id or v_lot is not distinct from 'dropped' or not exists (select 1 from public.group_members
      where id = p_member and group_id = v_r.group_id and status = 'active' and role <> 'guest') then
    perform private.fail('cannot_nudge', 'Diese Person kannst du nicht anstupsen.');
  end if;
  if v_lot is not null then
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

-- Läuft jede Minute für alle Gruppen. Klappt bei einer etwas nicht, bekommen die anderen trotzdem alles: Der Grund steht als
-- Warnung im Protokoll der Datenbank, und die nächste Minute versucht es wieder.
create or replace function private.tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations;
  v_off interval;
  v_due interval[];
  v_days integer;
  v_meal public.meals;
begin
  -- Frist vorbei: Der Topf schließt
  for v_r in select * from public.rotations where status = 'collecting' and not paused and submit_until <= now() loop
    begin
      perform private.refresh_rotation(v_r.id);
    exception when others then
      raise warning 'Topf schließen, Runde %: %', v_r.id, sqlerrm;
    end;
  end loop;

  -- Erinnerungen vor der Frist an alle, die noch nichts abgegeben haben. Nur die gerade fällige
  -- wird verschickt; ältere (z. B. bei kurzer Frist) werden still als erledigt markiert.
  for v_r in select * from public.rotations where status = 'collecting' and not paused and submit_until > now() loop
    begin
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
                     and not exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = m.id)),
            p_text => 'deadline_reminder_' || case when v_days > 1 then 'days' when v_days = 1 then 'day'
              when v_off >= interval '2 hours' then 'hours' when v_off >= interval '1 hour' then 'hour' else 'minutes' end);
        end if;
      end if;
    exception when others then
      raise warning 'Erinnerung an die Frist, Runde %: %', v_r.id, sqlerrm;
    end;
  end loop;

  -- Am Tag des Festmahls (3 Stunden vorher)
  for v_meal in select * from public.meals
                 where status in ('planned', 'confirmed') and not day_reminder_sent
                   and reserved_for is not null and reserved_for - interval '3 hours' <= now() loop
    begin
      update public.meals set day_reminder_sent = true where id = v_meal.id;
      if v_meal.reserved_for > now() then
        perform private.notify(v_meal.group_id, 'feast_day',
          jsonb_build_object('place', (select name from public.places where id = v_meal.place_id),
            'clock', (select to_char(v_meal.reserved_for at time zone timezone, 'HH24:MI') from public.groups where id = v_meal.group_id)),
          jsonb_build_object('meal_id', v_meal.id));
      end if;
    exception when others then
      raise warning 'Tag des Festmahls %: %', v_meal.id, sqlerrm;
    end;
  end loop;

  -- Bewertung fehlt: 12 Stunden nach dem Start, einmal
  for v_meal in select * from public.meals
                 where status = 'running' and not rating_reminder_sent and started_at <= now() - interval '12 hours' loop
    begin
      update public.meals set rating_reminder_sent = true where id = v_meal.id;
      perform private.notify(v_meal.group_id, 'rating_missing',
        jsonb_build_object('place', (select name from public.places where id = v_meal.place_id)),
        jsonb_build_object('meal_id', v_meal.id),
        p_members => array(select p.member_id from public.meal_participants p
               where p.meal_id = v_meal.id
                 and not exists (select 1 from public.ratings r where r.meal_id = v_meal.id and r.member_id = p.member_id)));
    exception when others then
      raise warning 'Fehlende Bewertung, Festmahl %: %', v_meal.id, sqlerrm;
    end;
  end loop;

  return (select count(*) from public.notifications where sent_at is null)::integer;
end;
$$;
drop function private.when_text(timestamptz);

-- 5. Fristen und Tage rechnen mit der Zeitzone der Gruppe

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
  select * into v_g from public.groups where id = p_group;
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

-- Der Gast-Link gilt bis zum nächsten Tag um 12 Uhr, dort, wo die Gruppe ist
alter table public.guest_links alter column expires_at drop default;
create or replace function public.add_meal_guest(p_meal uuid, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_meal public.meals;
  v_m public.group_members;
  v_guest uuid;
  v_token text;
begin
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    perform private.fail('feast_not_found', 'Dieses Festmahl gibt es nicht.');
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  if not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_m.id) then
    perform private.fail('not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.');
  end if;
  if nullif(btrim(p_name), '') is null or char_length(btrim(p_name)) > 40 then
    perform private.fail('guest_name_invalid', 'Gib dem Gast einen Namen mit höchstens {max} Zeichen.', '{"max": 40}');
  end if;
  insert into public.group_members (group_id, display_name, role)
  values (v_meal.group_id, btrim(p_name), 'guest')
  returning id into v_guest;
  insert into public.meal_participants (meal_id, member_id) values (p_meal, v_guest);
  insert into public.guest_links (meal_id, guest_member_id, created_by, expires_at)
  values (p_meal, v_guest, v_m.id, private.local_time(v_meal.group_id, private.local_day(v_meal.group_id) + 1, '12:00'))
  returning token into v_token;
  return v_token;
end;
$$;

-- Ein Sonderfestmahl gehört zu keiner Gruppe: Das Handy schickt seinen Tag. In der Zukunft liegt er erst, wenn er nirgends
-- auf der Welt schon da ist (Kiritimati ist am weitesten voraus). Nur beim Ändern darf er fehlen, dann bleibt der alte.
create or replace function public.save_solo_rating(p_place uuid, p_food numeric, p_service numeric, p_ambience numeric,
  p_value numeric, p_comment text, p_visibility text default 'friends', p_rating uuid default null, p_visited_on date default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if coalesce(p_visibility, 'friends') not in ('friends', 'private') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visibility"}');
  end if;
  if p_visited_on is null and p_rating is null then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visited_on"}');
  end if;
  if p_visited_on > (now() at time zone 'Pacific/Kiritimati')::date then
    perform private.fail('date_in_future', 'Das Datum liegt in der Zukunft.');
  end if;
  if not exists (select 1 from public.places where id = p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  if p_rating is null then
    insert into public.ratings (user_id, place_id, food, service, ambience, value, comment, visibility, visited_on)
    values (auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment),
            case when p_visibility = 'private' then 'private' else 'friends' end, p_visited_on)
    returning id into v_id;
  else
    update public.ratings
       set place_id = p_place, food = p_food, service = p_service, ambience = p_ambience, value = p_value,
           comment = btrim(p_comment), visibility = case when p_visibility = 'private' then 'private' else 'friends' end,
           visited_on = coalesce(p_visited_on, visited_on), updated_at = now()
     where id = p_rating and user_id = auth.uid() and meal_id is null
    returning id into v_id;
    if v_id is null then
      perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
    end if;
  end if;
  return v_id;
end;
$$;

-- 6. Alle übrigen Funktionen: Nur die Sätze werden ersetzt. Ein Schlüssel steht für eine Ursache, deshalb teilen sich mehrere
-- alte Sätze einen neuen, und wo ein alter Satz mehrere Ursachen hatte, wird die Prüfung geteilt. Was am Ende herauskommt,
-- zeigt types/functions.sql.

do $do$
declare
  v_f record;
  v_s record;
  v_new text;
  v_rest text;
begin
  for v_f in select oid, pg_get_functiondef(oid) as source from pg_proc
              where pronamespace in ('public'::regnamespace, 'private'::regnamespace) loop
    v_new := v_f.source;
    -- Geteilte Prüfungen
    for v_s in select * from (values
      -- Ausgelost ist etwas anderes, als auf ein neues Restaurant zu warten (draw_rotation)
      ($$  if exists (select 1 from public.rotation_entries
              where rotation_id = v_r.id and state in ('drawn', 'replace')) then$$,
       $$  if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'drawn') then$$),
      -- Ein abgesagtes Festmahl ist weder bestätigt noch gestartet noch vorbei (confirm_meal, start_meal, skip_drawn, cancel_meal)
      ($$  if v_meal.status <> 'planned' then
    raise exception 'Der Tisch ist schon bestätigt oder die Fressung läuft.';$$,
       $$  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status = 'confirmed' then
    perform private.fail('table_already_confirmed', 'Der Tisch ist schon bestätigt.');
  elsif v_meal.status <> 'planned' then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');$$),
      ($$  if v_meal.status not in ('planned', 'confirmed'$$,
       $$  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed'$$),
      ($$v_meal.id is null or v_meal.entry_id is null$$, $$v_meal.id is null$$)
    ) s (old, new) loop
      v_new := replace(v_new, v_s.old, v_s.new);
    end loop;
    -- Sätze
    for v_s in select * from (values
      ('Bitte zuerst anmelden.', 'not_signed_in', 'Bitte melde dich zuerst an.', null),
      ('Profil nicht gefunden.', 'profile_not_found', 'Dein Profil wurde nicht gefunden.', null),
      ('Unbekannte Sprache.', 'invalid_value', 'Dieser Wert geht nicht.', '{"field": "locale"}'),
      -- Wer darf was
      ('Nur Admins dürfen einladen.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins dürfen Einladungen zurückziehen.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins dürfen Mitglieder entfernen.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins dürfen Rollen vergeben.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins legen den Termin fest.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins nehmen Vorschläge aus dem Topf.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins schließen den Topf.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins steuern die Rotation.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur Admins ziehen.', 'admins_only', 'Das können nur Admins.', null),
      ('Nur der Ausgeloste oder Admins.', 'host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.', null),
      ('Nur der Ausgeloste oder Admins schließen ab.', 'host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.', null),
      ('Nur wer gezogen wurde, bestätigt den Tisch.', 'host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.', null),
      ('Nur wer gezogen wurde, startet die Fressung.', 'host_only', 'Das kann nur die ausgeloste Person.', null),
      ('Gäste geben keine Vorschläge ab.', 'guests_cannot', 'Gäste können das nicht.', null),
      ('Gäste können nichts melden.', 'guests_cannot', 'Gäste können das nicht.', null),
      ('Gäste stimmen nicht ab.', 'guests_cannot', 'Gäste können das nicht.', null),
      -- Gruppe und Einladung
      ('Du bist nicht (aktiv) in dieser Gruppe.', 'not_in_group', 'Du bist nicht in dieser Gruppe.', null),
      ('Du bist nicht in dieser Gruppe.', 'not_in_group', 'Du bist nicht in dieser Gruppe.', null),
      ('Diese Einladung gibt es nicht oder sie ist abgelaufen.', 'invite_invalid', 'Diese Einladung gibt es nicht oder sie gilt nicht mehr.', null),
      ('Eine Einladung gilt 1 bis 90 Tage.', 'invite_days_invalid', 'Eine Einladung gilt 1 bis 90 Tage.', null),
      ('Du bist schon in dieser Gruppe.', 'already_member', 'Du bist schon in dieser Gruppe.', null),
      ('Du warst schon einmal in dieser Gruppe. Bitte einen Admin um Hilfe.', 'was_member', 'Du warst schon einmal in dieser Gruppe. Bitte einen Admin um Hilfe.', null),
      ('Dieses Mitglied hat schon ein Konto oder gehört nicht zur Gruppe.', 'member_not_claimable', 'Dieses Mitglied hat schon ein Konto oder gehört nicht zur Gruppe.', null),
      ('Dieses Mitglied wurde schon übernommen.', 'member_already_claimed', 'Dieses Mitglied wurde schon übernommen.', null),
      ('Gäste und Mitglieder ohne Konto bekommen keine Rolle.', 'member_without_account', 'Nur Mitglieder mit Konto können eine Rolle bekommen.', null),
      ('Unbekannte Rolle.', 'invalid_value', 'Dieser Wert geht nicht.', '{"field": "role"}'),
      ('Eine Gruppe braucht mindestens einen Admin.', 'last_admin', 'Eine Gruppe braucht mindestens einen Admin.', null),
      ('Zum Gehen bitte "Gruppe verlassen" nutzen.', 'leave_instead', 'Zum Gehen nimm bitte „Gruppe verlassen“.', null),
      -- Runde und Topf
      ('Diese Rotation gibt es nicht.', 'round_not_found', 'Diese Runde gibt es nicht.', null),
      ('Diese Rotation ist schon vorbei.', 'round_over', 'Diese Runde ist schon vorbei.', null),
      ('Die Rotation ist schon fertig.', 'round_over', 'Diese Runde ist schon vorbei.', null),
      ('Der Topf ist schon zu.', 'pot_closed', 'Der Topf ist schon zu.', null),
      ('Die Frist lässt sich nur beim Sammeln ändern.', 'pot_closed', 'Der Topf ist schon zu.', null),
      ('Die Frist muss in der Zukunft liegen.', 'deadline_too_soon', 'Die Frist muss mindestens {minutes} Minuten in der Zukunft liegen.', '{"minutes": 10}'),
      ('Im Topf ist noch nichts.', 'pot_empty', 'Im Topf ist noch nichts.', null),
      ('Dieses Restaurant ist schon im Topf.', 'place_taken', 'Dieses Restaurant hat in dieser Runde schon jemand vorgeschlagen.', null),
      ('Unbekanntes Restaurant.', 'place_not_found', 'Dieses Restaurant gibt es nicht.', null),
      ('Abgabe ist vorbei und dein Goldenes Ticket ist schon weg.', 'no_ticket_left', 'Der Topf ist zu, und du hast kein Goldenes Ticket.', null),
      ('Dein Goldenes Ticket ist schon weg.', 'no_ticket_left', 'Der Topf ist zu, und du hast kein Goldenes Ticket.', null),
      ('Dein Vorschlag ist schon gezogen oder raus.', 'lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.', null),
      ('Der Vorschlag ist nicht mehr im Topf.', 'lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.', null),
      ('Diesen Vorschlag gibt es nicht.', 'lot_not_found', 'Dieses Los gibt es nicht.', null),
      ('Nur eigene Vorschläge, die ersetzt werden müssen.', 'nothing_to_replace', 'Ersetzen geht nur bei deinem eigenen Los, wenn es ein neues Restaurant braucht.', null),
      -- Termin und Auslosung
      ('Der Termin muss in der Zukunft liegen.', 'date_in_past', 'Der Termin muss in der Zukunft liegen.', null),
      ('Diesen Termin gibt es nicht.', 'date_not_found', 'Diesen Termin gibt es nicht.', null),
      ('Für diesen Termin wurde schon gezogen.', 'date_closed', 'Dieser Termin steht nicht mehr zur Abstimmung.', null),
      ('Erst einen Termin festlegen und abstimmen lassen.', 'date_missing', 'Legt zuerst einen Termin fest und stimmt darüber ab.', null),
      ('Es wird noch gesammelt oder die Rotation ist vorbei.', 'round_not_running', 'Der Topf ist noch offen oder die Runde ist vorbei.', null),
      ('Erst die laufende Fressung abschließen.', 'already_drawn', 'Es ist schon ausgelost. Schließt erst dieses Festmahl ab.', null),
      ('Im Topf ist nichts, was gezogen werden kann (oder niemand mit Vorschlag hat Zeit).', 'nothing_to_draw',
       'Gerade kann kein Los ausgelost werden. Entweder ist der Topf leer, oder niemand mit Los hat für den Termin zugesagt.', null),
      -- Meldung und Veto
      ('Melden geht nur, solange die gezogene Fressung noch nicht läuft.', 'report_not_possible', 'Melden geht nur nach der Auslosung und bevor das Festmahl beginnt.', null),
      ('Unbekannte Meldung.', 'invalid_value', 'Dieser Wert geht nicht.', '{"field": "kind"}'),
      ('Kein Tisch oder geschlossen meldet die/der Ausgeloste. Du kannst ein Veto einlegen.', 'veto_instead', 'Das meldet nur die ausgeloste Person. Du kannst ein Veto einlegen.', null),
      ('Dazu läuft schon eine Abstimmung.', 'vote_running', 'Dazu läuft schon eine Abstimmung.', null),
      ('Diese Meldung gibt es nicht.', 'report_not_found', 'Diese Meldung gibt es nicht.', null),
      ('Die Abstimmung ist schon entschieden.', 'vote_over', 'Diese Abstimmung ist schon vorbei.', null),
      ('Nur wer gemeldet hat, kann zurückziehen.', 'not_your_report', 'Zurückziehen kann nur, wer gemeldet hat.', null),
      -- Festmahl und Bewertung
      ('Diese Fressung gibt es nicht.', 'feast_not_found', 'Dieses Festmahl gibt es nicht.', null),
      ('Die Fressung läuft schon oder ist vorbei.', 'feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.', null),
      ('Diese Fressung läuft schon oder ist vorbei.', 'feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.', null),
      ('Die Fressung ist schon vorbei.', 'feast_over', 'Das Festmahl ist schon vorbei.', null),
      ('Diese Fressung läuft gerade nicht.', 'feast_not_running', 'Das geht nur, solange das Festmahl läuft.', null),
      ('Bewerten geht nur, solange die Fressung läuft.', 'feast_not_running', 'Das geht nur, solange das Festmahl läuft.', null),
      ('Es gibt schon Bewertungen. Schließt die Fressung lieber ab.', 'has_ratings', 'Es gibt schon Bewertungen. Schließt das Festmahl lieber ab.', null),
      ('Mindestens eine Person ist nicht in der Gruppe.', 'person_not_in_group', 'Mindestens eine Person ist nicht in der Gruppe.', null),
      ('Nur wer dabei war, bewertet.', 'not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.', null),
      ('Dieser Link gilt nicht mehr.', 'link_expired', 'Dieser Link gilt nicht mehr.', null),
      ('Nur eigene Bewertungen aus einem Festmahl.', 'not_your_feast_rating', 'Das geht nur bei deiner eigenen Bewertung aus einem Festmahl.', null),
      ('Nur eigene Sonderfressungen.', 'not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.', null),
      ('Fotos nur zur eigenen Bewertung.', 'not_your_rating', 'Das geht nur bei deiner eigenen Bewertung.', null),
      ('Nur eigene Fotos.', 'not_your_photo', 'Das geht nur bei deinen eigenen Fotos.', null),
      ('Falscher Speicherort für das Foto.', 'photo_path_invalid', 'Das Foto liegt am falschen Speicherort.', null),
      -- Freunde
      ('Diesen Freundescode gibt es nicht.', 'friend_code_unknown', 'Diesen Freundescode gibt es nicht.', null),
      ('Diese Person kannst du nicht hinzufügen.', 'cannot_befriend', 'Diese Person kannst du nicht hinzufügen.', null),
      ('Diesen Freund gibt es nicht.', 'cannot_befriend', 'Diese Person kannst du nicht hinzufügen.', null),
      ('Keine offene Anfrage von dieser Person.', 'no_friend_request', 'Von dieser Person gibt es keine offene Anfrage.', null)
    ) s (old, key, new, data) loop
      v_new := replace(v_new, format('raise exception %L;', v_s.old),
        format('perform private.fail(%L, %L%s);', v_s.key, v_s.new, ', ' || quote_literal(v_s.data)));
    end loop;
    -- Zwei Sätze mit Zahl
    v_new := replace(v_new, $$raise exception 'Ihr müsst mindestens % sein.', v_min;$$,
      $$perform private.fail('too_few', 'Ihr müsst mindestens {need} sein.', jsonb_build_object('need', v_min, 'have', cardinality(v_ids)));$$);
    v_new := replace(v_new, $$raise exception 'Mehr als % Fotos gehen nicht.', v_limit;$$,
      $$perform private.fail('too_many_photos', 'Mehr als {max} Fotos gehen nicht.', jsonb_build_object('max', v_limit));$$);
    -- Alte Wörter in Kommentaren
    v_new := replace(v_new, 'Sonderfressungen gehören nur dem Konto', 'Sonderfestmahle gehören nur dem Konto');
    v_new := replace(v_new, 'der Ausgeloste hat abgesagt', 'die ausgeloste Person hat abgesagt');
    if v_new <> v_f.source then
      execute v_new;
    end if;
  end loop;

  select string_agg(oid::regprocedure::text, ', ') into v_rest from pg_proc
   where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
     and prosrc ~ 'raise exception ''|Rotation|[Ff]ressung|[Gg]ezogen';
  if v_rest is not null then
    raise exception 'Alte Sätze oder Wörter übrig in: %', v_rest;
  end if;
end $do$;

-- 7. Rechte: Nichts davon ruft jemand direkt auf

revoke all on table private.texts from public, anon, authenticated;
revoke all on function private.fill(text, jsonb) from public, anon, authenticated;
revoke all on function private.fail(text, text, jsonb) from public, anon, authenticated;
revoke all on function private.check_timezone() from public, anon, authenticated;
revoke all on function private.local_day(uuid, timestamptz) from public, anon, authenticated;
revoke all on function private.local_time(uuid, date, time) from public, anon, authenticated;
revoke all on function private.when_text(timestamptz, text, text) from public, anon, authenticated;
revoke all on function private.render(text, text, jsonb) from public, anon, authenticated;
revoke all on function private.notify_user(uuid, uuid, text, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function private.notify(uuid, text, jsonb, jsonb, uuid[], uuid, text) from public, anon, authenticated;
