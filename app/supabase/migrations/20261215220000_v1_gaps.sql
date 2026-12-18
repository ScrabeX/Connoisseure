-- Schritt 9: Lücken zu Version 1 (Abgleich mit dem Funktions-Board, 15.12.).
-- Rotation pausieren/Frist ändern, Fressung abbrechen, Meldung zurückziehen, Mitglied pausieren,
-- Abgabe-Stand, Anstupsen, Vorschlag aus dem Topf, Bewertungs-Erinnerung, Bilder-Speicher,
-- Restaurant-Kontakt, Restaurantnote.

-- ---------------------------------------------------------------- Rotation steuern (Admin)
create function public.set_rotation_paused(p_rotation uuid, p_paused boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.set_rotation_deadline(p_rotation uuid, p_submit_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Admin nimmt einen Vorschlag aus dem Topf (z. B. jemand hat nie Zeit)
create function public.remove_entry(p_entry uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------- Fressung abbrechen
-- Ausgeloster oder Admin. Der Vorschlag geht ohne Strafe zurück in den Topf.
create function public.cancel_meal(p_meal uuid)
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
$$;

-- ---------------------------------------------------------------- Meldung zurückziehen
create function public.withdraw_report(p_report uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------- Mitglied pausieren
-- Pausierte zählen nicht für den Start der Rotation, können nichts abgeben und bekommen keine Push.
create function public.set_member_paused(p_member uuid, p_paused boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.group_members := (select m from public.group_members m where m.id = p_member);
begin
  if v_m.id is null or v_m.status = 'left' then
    raise exception 'Dieses Mitglied gibt es nicht.';
  end if;
  if v_m.user_id is distinct from auth.uid() and not private.is_admin(v_m.group_id) then
    raise exception 'Nur Admins oder die Person selbst.';
  end if;
  update public.group_members set status = case when p_paused then 'paused' else 'active' end where id = p_member;
  -- Wer pausiert, hält die Rotation nicht mehr auf
  perform private.refresh_rotation(r.id) from public.rotations r
   where r.group_id = v_m.group_id and r.status = 'collecting';
end;
$$;

-- ---------------------------------------------------------------- Abgabe-Stand und Anstupsen
-- Wer hat schon abgegeben (ohne zu verraten, was)
create function public.rotation_submitters(p_rotation uuid)
returns table (member_id uuid, submitted_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.member_id, e.submitted_at from public.rotation_entries e
   where e.rotation_id = p_rotation and private.is_member(private.rotation_group(p_rotation))
$$;

create table public.pokes (
  rotation_id uuid not null references public.rotations (id) on delete cascade,
  from_member uuid not null references public.group_members (id) on delete cascade,
  to_member uuid not null references public.group_members (id) on delete cascade,
  poked_at timestamptz not null default now(),
  primary key (rotation_id, from_member, to_member)
);
alter table public.pokes enable row level security;
revoke all on public.pokes from anon, authenticated;
grant all on public.pokes to service_role;

alter table public.notification_prefs drop constraint notification_prefs_event_check;
alter table public.notification_prefs add constraint notification_prefs_event_check check (event in (
  'rotation_started', 'deadline_reminder', 'rotation_closed', 'meal_date', 'drawn', 'meal_confirmed', 'meal_started',
  'meal_completed', 'report', 'meal_day', 'friend', 'poke', 'rating_reminder', 'all'));

-- Einmal pro Rotation und Person anstupsen
create function public.poke_member(p_rotation uuid, p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------- Erinnerung, wenn die Bewertung fehlt
alter table public.meals add column rating_reminder_sent boolean not null default false;

create or replace function private.tick()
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
$$;
revoke all on function private.tick() from public, anon, authenticated;

-- ---------------------------------------------------------------- Profil- und Gruppenbilder
-- Öffentlicher Bucket (Bilder sind nicht geheim, Links ohne Ablauf). Pfade:
--   <uid>/avatar.jpg            eigenes Profilbild
--   groups/<group_id>/bild.jpg  Gruppenbild, nur Admins
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create function private.can_write_avatar(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (storage.foldername(p_name))[1] = (select auth.uid())::text then true
    when (storage.foldername(p_name))[1] = 'groups'
         and (storage.foldername(p_name))[2] ~ '^[0-9a-f-]{36}$'
      then private.is_admin(((storage.foldername(p_name))[2])::uuid)
    else false end
$$;
revoke all on function private.can_write_avatar(text) from public, anon;
grant execute on function private.can_write_avatar(text) to authenticated;

create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and private.can_write_avatar(name));
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and private.can_write_avatar(name));
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and private.can_write_avatar(name));

-- ---------------------------------------------------------------- Restaurant-Kontakt
-- Telefon, Website, Öffnungszeiten (die App sucht sie automatisch in OSM). Leere Werte überschreiben nichts.
create function public.set_place_contact(p_place uuid, p_phone text default null, p_website text default null,
                                         p_opening_hours text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  update public.places set
    phone = coalesce(nullif(left(btrim(p_phone), 40), ''), phone),
    website = coalesce(nullif(left(btrim(p_website), 300), ''), website),
    opening_hours = coalesce(nullif(left(btrim(p_opening_hours), 300), ''), opening_hours),
    updated_at = now()
   where id = p_place;
  if not found then
    raise exception 'Unbekanntes Restaurant.';
  end if;
end;
$$;

-- ---------------------------------------------------------------- Restaurantnote
-- Pro Restaurant einer Gruppe: Note mit Gewichten der Gruppe. score zählt Gäste mit,
-- ranking_score (für die Bestenliste) nur Mitglieder. Optional nur eine Rotation.
create function public.group_place_scores(p_group uuid, p_rotation uuid default null)
returns table (place_id uuid, name text, visits integer, ratings integer, score numeric, ranking_score numeric,
               last_visit timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.set_rotation_paused(uuid, boolean), public.set_rotation_deadline(uuid, timestamptz),
  public.remove_entry(uuid), public.cancel_meal(uuid), public.withdraw_report(uuid),
  public.set_member_paused(uuid, boolean), public.rotation_submitters(uuid), public.poke_member(uuid, uuid),
  public.set_place_contact(uuid, text, text, text), public.group_place_scores(uuid, uuid) from public, anon;
grant execute on function public.set_rotation_paused(uuid, boolean), public.set_rotation_deadline(uuid, timestamptz),
  public.remove_entry(uuid), public.cancel_meal(uuid), public.withdraw_report(uuid),
  public.set_member_paused(uuid, boolean), public.rotation_submitters(uuid), public.poke_member(uuid, uuid),
  public.set_place_contact(uuid, text, text, text), public.group_place_scores(uuid, uuid) to authenticated, service_role;
