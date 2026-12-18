-- Schritt 7: Push und Fristen.
-- * push_devices: Expo-Push-Token pro Handy. notification_prefs: was man bekommt (global oder pro Gruppe).
-- * notifications: Postausgang und zugleich Mitteilungs-Liste in der App. Ereignisse schreiben per
--   Trigger hinein; die Edge Function "push" holt neue Zeilen ab und schickt sie über Expo.
-- * private.tick(): läuft jede Minute (nächste Migration): Frist vorbei -> Rotation startet,
--   Erinnerungen vor der Frist und am Tag der Fressung, dann Push anstoßen.

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  expo_token text not null unique check (expo_token ~ '^(Exponent|Expo)PushToken\[.+\]$'),
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id);
alter table public.push_devices enable row level security;

create table public.notification_prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade, -- leer = alle Gruppen
  event text not null check (event in ('rotation_started', 'deadline_reminder', 'rotation_closed', 'meal_date',
    'drawn', 'meal_confirmed', 'meal_started', 'meal_completed', 'report', 'meal_day', 'friend', 'all')),
  enabled boolean not null,
  unique nulls not distinct (user_id, group_id, event)
);
alter table public.notification_prefs enable row level security;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  event text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz
);
create index notifications_unsent_idx on public.notifications (created_at) where sent_at is null;
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;

alter table public.meals add column day_reminder_sent boolean not null default false;

revoke all on public.push_devices, public.notification_prefs, public.notifications from anon, authenticated;
grant all on public.push_devices, public.notification_prefs, public.notifications to service_role;
grant select on public.push_devices, public.notification_prefs, public.notifications to authenticated;
create policy push_devices_own on public.push_devices for select to authenticated
  using (user_id = (select auth.uid()));
create policy notification_prefs_own on public.notification_prefs for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- App-Funktionen
create function public.register_push_device(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  insert into public.push_devices (user_id, expo_token, platform) values (auth.uid(), p_token, p_platform)
  on conflict (expo_token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end;
$$;

create function public.unregister_push_device(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_devices where expo_token = p_token and user_id = auth.uid()
$$;

-- p_group leer = gilt für alle Gruppen; event 'all' = alles stumm/an (z. B. Gruppe stummschalten)
create function public.set_notification_pref(p_event text, p_enabled boolean, p_group uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

revoke all on function public.register_push_device(text, text), public.unregister_push_device(text),
  public.set_notification_pref(text, boolean, uuid), public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.register_push_device(text, text), public.unregister_push_device(text),
  public.set_notification_pref(text, boolean, uuid), public.mark_notifications_read(uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------- Benachrichtigen (intern)
-- Gruppeneinstellung schlägt globale; 'all' schaltet alles; ohne Eintrag = an.
create function private.wants(p_user uuid, p_group uuid, p_event text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and event = p_event),
    (select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and event = 'all'),
    (select enabled from public.notification_prefs where user_id = p_user and group_id is null and event = p_event),
    (select enabled from public.notification_prefs where user_id = p_user and group_id is null and event = 'all'),
    true)
$$;

-- An aktive Mitglieder einer Gruppe (p_members leer = alle), ohne p_exclude.
create function private.notify(p_group uuid, p_event text, p_title text, p_body text, p_data jsonb default '{}',
                               p_members uuid[] default null, p_exclude uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, group_id, event, title, body, data)
  select m.user_id, p_group, p_event, p_title, p_body, p_data || jsonb_build_object('group_id', p_group, 'event', p_event)
    from public.group_members m
   where m.group_id = p_group and m.status = 'active' and m.user_id is not null
     and (p_members is null or m.id = any (p_members))
     and m.id is distinct from p_exclude
     and private.wants(m.user_id, p_group, p_event)
$$;

create function private.member_name(p_member uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(m.display_name, p.display_name, 'Jemand')
    from public.group_members m left join public.profiles p on p.id = m.user_id
   where m.id = p_member
$$;

create function private.when_text(p_at timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p_at at time zone 'Europe/Berlin', 'DD.MM. "um" HH24:MI "Uhr"')
$$;

revoke all on function private.wants(uuid, uuid, text),
  private.notify(uuid, text, text, text, jsonb, uuid[], uuid), private.member_name(uuid),
  private.when_text(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------- Trigger: Ereignisse -> Mitteilungen
create function private.on_rotation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
create trigger notify_rotation after insert or update of status on public.rotations
  for each row execute function private.on_rotation_change();

create function private.on_meal_date()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(private.rotation_group(new.rotation_id), 'meal_date', '📅 Termin: ' || private.when_text(new.starts_at),
    'Bist du dabei? Sag kurz zu oder ab, sonst landest du nicht im Topf.',
    jsonb_build_object('date_id', new.id, 'rotation_id', new.rotation_id), null, new.created_by);
  return new;
end;
$$;
create trigger notify_meal_date after insert on public.meal_dates
  for each row execute function private.on_meal_date();

create function private.on_meal_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
create trigger notify_meal after insert or update of status on public.meals
  for each row execute function private.on_meal_change();

create function private.on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = new.entry_id);
begin
  perform private.notify(private.rotation_group(v_e.rotation_id), 'report',
    '🚨 Meldung zu ' || (select name from public.places where id = v_e.place_id),
    case new.kind when 'no_table' then 'Kein Tisch frei' when 'closed' then 'Gibt es nicht mehr' else 'Veto' end
      || '. Stimm ab!', jsonb_build_object('report_id', new.id), null, new.reported_by);
  return new;
end;
$$;
create trigger notify_report after insert on public.entry_reports
  for each row execute function private.on_report();

create function private.on_friendship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;
create trigger notify_friendship after insert or update of status on public.friendships
  for each row execute function private.on_friendship();

revoke all on function private.on_rotation_change(), private.on_meal_date(), private.on_meal_change(),
  private.on_report(), private.on_friendship() from public, anon, authenticated;

-- ---------------------------------------------------------------- Jede Minute: Fristen und Erinnerungen
create function private.tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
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

  return (select count(*) from public.notifications where sent_at is null)::integer;
end;
$$;
revoke all on function private.tick() from public, anon, authenticated;

-- Für die Edge Function: neue Mitteilungen holen und als verschickt markieren (nur service_role)
create function public.claim_notifications(p_limit integer default 500)
returns setof public.notifications
language sql
security definer
set search_path = ''
as $$
  update public.notifications n set sent_at = now()
   where n.id in (select id from public.notifications where sent_at is null
                   order by created_at limit p_limit for update skip locked)
  returning n.*
$$;
revoke all on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;
