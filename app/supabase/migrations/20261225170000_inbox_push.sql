-- Schritt 21: Postfach und Push. Alles landet im Postfach, die Schalter gelten nur für den Push. Ein Push geht sofort raus,
-- wird bei einem Fehler wiederholt und verfällt, wenn er zu spät käme.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

-- 1. Jedes Ereignis einmal: Schalter (leer: hat keinen eigenen), ob es als Push kommt, Symbol im Push und Ziel in der App
create table private.events (
  event text primary key,
  topic text,
  pushes boolean not null default true,
  emoji text not null,
  target text not null
);
alter table private.events enable row level security;
insert into private.events (event, topic, emoji, target) values
  ('round_started', 'round_starts', '🍲', 'home'),
  ('round_paused', null, '⏸️', 'home'),
  ('round_resumed', null, '▶️', 'home'),
  ('deadline_reminder', 'deadline', '⏰', 'propose'),
  ('deadline_changed', 'deadline', '⏰', 'home'),
  ('pot_empty', 'deadline', '🥣', 'home'),
  ('pot_closed', 'pot_closed', '🔒', 'home'),
  ('date_set', 'date', '📅', 'date'),
  ('date_passed', 'date', '📅', 'date'),
  ('date_answer', 'date', '🙋', 'date'),
  ('drawn', 'drawn', '🎉', 'drawn'),
  ('meal_cancelled', 'drawn', '🚫', 'home'),
  ('place_replaced', 'drawn', '🔁', 'home'),
  ('table_confirmed', 'table', '🍽️', 'home'),
  ('feast_day', 'feast_day', '🍴', 'home'),
  ('feast_overdue', 'feast_day', '🤔', 'home'),
  ('feast_started', 'feast_starts', '🥂', 'home'),
  ('feast_closed', 'feast_closed', '🏁', 'feast'),
  ('feast_open', 'feast_closed', '⏳', 'feast'),
  ('rating_missing', 'rating_missing', '⭐', 'rate'),
  ('veto_started', 'not_possible', '✋', 'vote'),
  ('vote_result', 'not_possible', '🗳️', 'home'),
  ('place_closed', 'not_possible', '🚪', 'home'),
  ('nudged', 'nudged', '👉', 'propose'),
  ('lot_removed', null, '🎟️', 'propose'),
  ('role', null, '👑', 'members'),
  ('rules', null, '📜', 'rules'),
  ('friend_request', 'friends', '👋', 'inbox'),
  ('friend_accepted', 'friends', '🤝', 'friend');
update private.events set pushes = false where event in ('round_paused', 'round_resumed');

-- 2. Die Schalter heißen wie im Design und nicht mehr wie die einzelnen Ereignisse
do $$ begin
  if exists (select 1 from public.notification_prefs) then
    raise exception 'Es gibt schon gespeicherte Schalter, die müssten erst umgezogen werden';
  end if;
end $$;
alter table public.notification_prefs rename column event to topic;
alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_topic_check check (topic in (
  'all', 'round_starts', 'deadline', 'pot_closed', 'date', 'drawn', 'table', 'feast_day', 'feast_starts', 'feast_closed', 'rating_missing',
  'not_possible', 'nudged', 'friends'));
select private.let_app_read('public.notification_prefs');

drop function public.set_notification_pref(text, boolean, uuid);
create function public.set_notification_pref(p_topic text, p_enabled boolean, p_group uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_group is not null and not private.is_member(p_group) then
    perform private.fail('not_in_group', 'Du bist nicht in dieser Gruppe.');
  end if;
  insert into public.notification_prefs (user_id, group_id, topic, enabled)
  values (auth.uid(), p_group, p_topic, coalesce(p_enabled, true))
  on conflict (user_id, group_id, topic) do update set enabled = excluded.enabled;
end;
$$;
revoke all on function public.set_notification_pref(text, boolean, uuid) from public, anon;
grant execute on function public.set_notification_pref(text, boolean, uuid) to authenticated, service_role;

-- „Alle aus“ und „Gruppe stumm“ schlagen alles. Danach gilt das Thema in der Gruppe, dann das Thema allgemein, sonst an.
create function private.wants_push(p_user uuid, p_group uuid, p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.notification_prefs
                      where user_id = p_user and topic = 'all' and not enabled and (group_id is null or group_id = p_group))
     and coalesce((select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and topic = p_topic),
                  (select enabled from public.notification_prefs where user_id = p_user and group_id is null and topic = p_topic),
                  p_topic is distinct from 'pot_closed')
$$;
revoke all on function private.wants_push(uuid, uuid, text) from public, anon, authenticated;

-- 3. Das Postfach. Steht ein Name im Text, gehört der Eintrag auch zu diesem Konto und verschwindet mit ihm.
alter table public.notifications add column actor_id uuid references public.profiles (id) on delete cascade;
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;
drop index public.notifications_unsent_idx;
alter table public.notifications drop column sent_at;
select private.let_app_read('public.notifications');

-- 4. Was noch als Push raus muss. Eine Zeile ist weg, sobald der Push verschickt oder aufgegeben ist.
create table private.push_queue (
  notification_id uuid primary key references public.notifications (id) on delete cascade,
  expires_at timestamptz not null,
  due_at timestamptz not null default now(),
  tries smallint not null default 0
);
alter table private.push_queue enable row level security;
create index push_queue_due_idx on private.push_queue (due_at);
-- Quittungen des Push-Dienstes: Erst sie sagen, ob es das Gerät noch gibt
create table private.push_receipts (
  ticket_id text primary key,
  token text not null,
  sent_at timestamptz not null default now(),
  check_at timestamptz not null default now() + interval '15 minutes'
);
alter table private.push_receipts enable row level security;
create index push_receipts_check_idx on private.push_receipts (check_at);

-- Ruft die Edge Function, höchstens einmal je Transaktion. pg_net schickt erst nach dem Speichern ab. Geht das schief,
-- darf daran nie die eigentliche Aktion scheitern: Die Uhr holt es nach.
create function private.push_now(p_body jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := private.function_url('push');
begin
  if v_url is null or current_setting('app.push_called', true) = 'yes' then
    return;
  end if;
  perform set_config('app.push_called', 'yes', true);
  perform net.http_post(
    url := v_url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', private.push_secret()),
    timeout_milliseconds := 10000);
exception when others then
  raise warning 'Push anstoßen: %', sqlerrm;
end;
$$;
revoke all on function private.push_now(jsonb) from public, anon, authenticated;

-- 5. Mitteilungen schreiben. p_actor ist die Person, deren Name als {name} im Text steht: bei notify als Mitglied, bei notify_user
--    als Konto. Ein Push verfällt nach einem Tag, oder schon vorher mit der Uhrzeit, von der er spricht.
drop function private.notify(uuid, text, jsonb, jsonb, uuid[], uuid, text), private.notify_user(uuid, uuid, text, jsonb, jsonb, text),
  private.wants(uuid, uuid, text);
create function private.notify_user(p_user uuid, p_group uuid, p_event text, p_params jsonb default '{}', p_data jsonb default '{}',
  p_text text default null, p_actor uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_event private.events;
  v_key text := coalesce(p_text, p_event);
  v_time timestamptz := p_params ->> 'time';
  v_note uuid;
begin
  select * into strict v_event from private.events where event = p_event;
  insert into public.notifications (user_id, group_id, actor_id, event, title, body, data)
  select u.user_id, g.id, case when exists (select 1 from private.texts where key = v_key and concat(title, body) like '%{name}%') then p_actor end,
         p_event, coalesce(t.title, v_key), coalesce(t.body, ''),
         p_data || jsonb_strip_nulls(jsonb_build_object('event', p_event, 'group_id', g.id, 'target', v_event.target))
    from public.profile_private u
    left join public.groups g on g.id = p_group
    left join lateral private.render(v_key, u.locale, p_params || jsonb_build_object('group', g.name, 'tz', g.timezone)) t on true
   where u.user_id = p_user
  returning id into v_note;
  if v_note is not null and v_event.pushes and private.wants_push(p_user, p_group, v_event.topic)
     and exists (select 1 from public.push_devices where user_id = p_user) then
    insert into private.push_queue (notification_id, expires_at)
    values (v_note, least(now() + interval '1 day', case when v_time > now() then v_time end));
    perform private.push_now();
  end if;
end;
$$;
revoke all on function private.notify_user(uuid, uuid, text, jsonb, jsonb, text, uuid) from public, anon, authenticated;

create function private.notify(p_group uuid, p_event text, p_params jsonb default '{}', p_data jsonb default '{}', p_members uuid[] default null,
  p_exclude uuid default null, p_text text default null, p_actor uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_params jsonb := p_params || case when p_actor is null then '{}' else jsonb_build_object('name', private.member_name(p_actor)) end;
  v_actor uuid := (select user_id from public.group_members where id = p_actor);
begin
  perform private.notify_user(m.user_id, p_group, p_event, v_params, p_data, p_text, v_actor)
     from public.group_members m
    where m.group_id = p_group and m.status = 'active' and m.user_id is not null
      and (p_members is null or m.id = any (p_members))
      and m.id is distinct from p_exclude;
end;
$$;
revoke all on function private.notify(uuid, text, jsonb, jsonb, uuid[], uuid, text, uuid) from public, anon, authenticated;

create or replace function private.notify_meal(p_meal uuid, p_event text, p_text text default null, p_exclude uuid default null) returns void
language sql security definer set search_path = '' as $$
  select private.notify(m.group_id, p_event, jsonb_build_object('time', m.reserved_for,
      'place', (select name from private.places where id = m.place_id)), jsonb_build_object('meal_id', m.id),
      p_exclude => p_exclude, p_text => p_text, p_actor => m.host_member_id)
    from public.meals m where m.id = p_meal
$$;

-- Alle Stellen, die einen Namen nennen, sagen jetzt, wessen Name es ist
update private.texts set body = replace(body, '{by}', '{name}') where key = 'meal_cancelled_admin';
select pg_temp.patch('private.on_meal_change()', $$jsonb_build_object('name', private.member_name(new.host_member_id), 'time'$$, $$jsonb_build_object('time'$$);
select pg_temp.patch('private.on_meal_change()', $$p_members => array[new.host_member_id], p_text => 'drawn_you')$$,
  $$p_members => array[new.host_member_id], p_text => 'drawn_you', p_actor => new.host_member_id)$$);
select pg_temp.patch('private.on_meal_change()', $$p_exclude => new.host_member_id)$$, $$p_exclude => new.host_member_id, p_actor => new.host_member_id)$$);
select pg_temp.patch('private.on_meal_change()', $$v_params || jsonb_build_object('by', private.member_name(new.cancelled_by)),$$, 'v_params,');
select pg_temp.patch('private.on_meal_change()', $$p_text => 'meal_cancelled_' || new.cancel_reason)$$,
  $$p_text => 'meal_cancelled_' || new.cancel_reason,
        p_actor => case when new.cancel_reason = 'admin' then new.cancelled_by else new.host_member_id end)$$);
select pg_temp.patch('private.on_report()', $$jsonb_build_object('name', private.member_name(new.reported_by), 'place'$$, $$jsonb_build_object('place'$$);
select pg_temp.patch('private.on_report()', 'p_exclude => new.reported_by)', 'p_exclude => new.reported_by, p_actor => new.reported_by)');
select pg_temp.patch('private.on_rules_changed()', $$jsonb_build_object('name', coalesce(private.member_name(v_by), 'Ein Admin'))$$, $$'{"name": "Ein Admin"}'$$);
select pg_temp.patch('private.on_rules_changed()', 'p_exclude => v_by)', 'p_exclude => v_by, p_actor => v_by)');
select pg_temp.patch('public.answer_meal_date(uuid, boolean)', $$jsonb_build_object('name', private.member_name(v_m.id), 'time'$$, $$jsonb_build_object('time'$$);
select pg_temp.patch('public.answer_meal_date(uuid, boolean)', $$else 'date_answer_no' end)$$, $$else 'date_answer_no' end, p_actor => v_m.id)$$);
select pg_temp.patch('private.on_friendship()', $$jsonb_build_object('user_id', new.requested_by))$$, $$jsonb_build_object('user_id', new.requested_by), p_actor => new.requested_by)$$);
select pg_temp.patch('private.on_friendship()', $$jsonb_build_object('user_id', v_asked))$$, $$jsonb_build_object('user_id', v_asked), p_actor => v_asked)$$);

-- Der Hinweis am Tag des Festmahls verfällt mit dessen Uhrzeit, und wer abgesagt hat, bekommt ihn nicht
select pg_temp.patch('private.tick()', $$jsonb_build_object('place', (select name from private.places where id = v_meal.place_id),
            'clock'$$, $$jsonb_build_object('place', (select name from private.places where id = v_meal.place_id), 'time', v_meal.reserved_for,
            'clock'$$);
select pg_temp.patch('private.tick()', $$p_members => case v_event$$, $$p_members => case v_event
            when 'feast_day' then array(select g.id from public.group_members g where g.group_id = v_meal.group_id
              and not exists (select 1 from public.meal_date_answers a join public.meal_dates d on d.id = a.date_id
                               where d.meal_id = v_meal.id and d.status = 'drawn' and a.member_id = g.id and not a.available))$$);

-- 6. Abholen, verschicken, wiederholen
select pg_temp.patch('private.tick()', 'from public.notifications where sent_at is null', 'from private.push_queue where due_at <= now()');
create or replace function private.cron_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.tick() > 0 then
    if private.function_url('push') is null then
      raise warning 'Push wartet, aber im Vault fehlt project_url (siehe README)';
    end if;
    perform private.push_now();
  end if;
end;
$$;

-- Was fällig ist, fertig zum Verschicken und für 2 Minuten gesperrt. Zu alt, abgelaufen, schon gelesen
-- oder kein Gerät mehr da: steht nur noch im Postfach.
drop function public.claim_notifications(integer);
create function public.claim_notifications(p_limit integer default 500)
returns table (id uuid, title text, body text, data jsonb, tokens text[], badge integer, expires_at timestamptz)
language sql security definer set search_path = '' as $$
  delete from private.push_queue where notification_id in (
    select q.notification_id from private.push_queue q join public.notifications n on n.id = q.notification_id
     where q.due_at <= now() and (q.expires_at <= now() or n.created_at < now() - interval '1 hour' or n.read_at is not null
         or not exists (select 1 from public.push_devices d where d.user_id = n.user_id))
       for update of q skip locked);
  with taken as (
    update private.push_queue set due_at = now() + interval '2 minutes', tries = tries + 1
     where notification_id in (select q.notification_id from private.push_queue q where q.due_at <= now() order by q.due_at limit p_limit for update skip locked)
    returning notification_id, push_queue.expires_at)
  select n.id, e.emoji || ' ' || n.title,
         concat_ws(' · ', case when position(g.name in n.title || ' ' || n.body) = 0 then g.name end, nullif(n.body, '')),
         n.data || jsonb_build_object('notification_id', n.id),
         array(select d.expo_token from public.push_devices d where d.user_id = n.user_id order by d.last_seen_at desc limit 10),
         (select count(*) from public.notifications u where u.user_id = n.user_id and u.read_at is null)::integer,
         t.expires_at
    from taken t
    join public.notifications n on n.id = t.notification_id
    join private.events e on e.event = n.event
    left join public.groups g on g.id = n.group_id
   order by n.created_at
$$;

-- Nach einem Fehler in 1, 5 und 30 Minuten noch einmal, dann ist Schluss
create function public.push_result(p_ids uuid[], p_ok boolean, p_tickets jsonb default '{}', p_dead text[] default '{}') returns void
language sql security definer set search_path = '' as $$
  delete from private.push_queue where notification_id = any (p_ids) and (p_ok or tries > 3);
  update private.push_queue set due_at = now() + case tries when 1 then interval '1 minute' when 2 then interval '5 minutes' else interval '30 minutes' end
   where notification_id = any (p_ids);
  insert into private.push_receipts (ticket_id, token) select key, value from jsonb_each_text(p_tickets) on conflict do nothing;
  delete from public.push_devices where expo_token = any (p_dead);
$$;

create function private.cron_receipts() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.push_receipts where check_at <= now()) then
    perform private.push_now('{"receipts": true}');
  end if;
end;
$$;
revoke all on function private.cron_receipts() from public, anon, authenticated;
select cron.schedule('push-receipts', '*/15 * * * *', 'select private.cron_receipts()');

-- Expo hebt Quittungen einen Tag auf. Fehlt eine noch, fragen wir in einer Stunde wieder.
create function public.claim_receipts() returns setof text
language sql security definer set search_path = '' as $$
  delete from private.push_receipts where sent_at < now() - interval '1 day';
  update private.push_receipts set check_at = now() + interval '1 hour'
   where ticket_id in (select ticket_id from private.push_receipts where check_at <= now() order by check_at limit 1000 for update skip locked)
  returning ticket_id
$$;

-- p_tickets: hat eine Antwort. p_dead: das Gerät gibt es nicht mehr, außer die App hat sich dort seitdem wieder gemeldet.
create function public.receipts_result(p_tickets text[], p_dead text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices d using private.push_receipts r
   where r.ticket_id = any (p_dead) and d.expo_token = r.token and d.last_seen_at <= r.sent_at;
  delete from private.push_receipts where ticket_id = any (p_tickets);
$$;

revoke all on function public.claim_notifications(integer), public.push_result(uuid[], boolean, jsonb, text[]), public.claim_receipts(),
  public.receipts_result(text[], text[]) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer), public.push_result(uuid[], boolean, jsonb, text[]), public.claim_receipts(),
  public.receipts_result(text[], text[]) to service_role;

-- 7. Anstupsen: ein Knopf für alle ohne Los. Zurück kommt, wie viele es neu getroffen hat. Jede Person einmal je Runde und Absender:in.
drop function public.poke_member(uuid, uuid);
create function public.poke_missing(p_rotation uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := (select r from public.rotations r where r.id = p_rotation);
  v_me public.group_members;
  v_poked uuid[];
begin
  if v_r.id is null then
    perform private.fail('round_not_found', 'Diese Runde gibt es nicht.');
  end if;
  v_me := private.my_active_member(v_r.group_id);
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  with poked as (
    insert into public.pokes (rotation_id, from_member, to_member)
    select p_rotation, v_me.id, m.id from public.group_members m
     where m.group_id = v_r.group_id and m.status = 'active' and m.role <> 'guest' and m.user_id is not null and m.id <> v_me.id
       and not exists (select 1 from public.rotation_entries e where e.rotation_id = p_rotation and e.member_id = m.id and e.state <> 'dropped')
    on conflict do nothing returning to_member)
  select coalesce(array_agg(to_member), '{}') into v_poked from poked;
  perform private.notify(v_r.group_id, 'nudged', '{}', jsonb_build_object('rotation_id', p_rotation), p_members => v_poked, p_actor => v_me.id);
  return cardinality(v_poked);
end;
$$;
revoke all on function public.poke_missing(uuid) from public, anon;
grant execute on function public.poke_missing(uuid) to authenticated, service_role;
