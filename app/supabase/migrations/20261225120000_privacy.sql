-- Schritt 16: Rechte dichtmachen. Jede Person sieht genau das, was sie angeht:
-- Lose sind zu, bis sie ausgelost sind, auch für Admins. Stadt, Freundescode und Sprache gehören nur der Person selbst.
-- Restaurants sieht, wer damit zu tun hat. Codes lassen sich nicht vorhersagen, und Durchprobieren wird gebremst.
-- Auch Umwege sind zu: Systemspalten, Reihenfolge, Probeläufe, alte Abstimmungen und alte Einladungen.
-- Wer was sieht, steht als Tabelle in tests/privacy_test.sql.

-- 1. Codes: sicherer Zufall, eine Schreibweise, eine Bremse

-- 8 Zeichen ohne 0, O, 1 und I, für Freunde und Einladungen
create or replace function private.random_code() returns text
language sql set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(x.bytes, i) & 31), 1), '')
    from (select extensions.gen_random_bytes(8) as bytes) x, generate_series(0, 7) i
$$;

-- „k7m2 q9xa“ meint K7M2Q9XA
create function private.clean_code(p_code text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(p_code, '[^a-zA-Z0-9]', '', 'g'))
$$;

-- Falsche Versuche je Person. Wer einen zählt, darf danach keinen Fehler werfen, sonst rollt der Versuch mit zurück.
-- Falsche Codes kommen deshalb als Zustand zurück.
create table private.attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  tried_at timestamptz not null default now()
);
create index attempts_user_idx on private.attempts (user_id, kind, tried_at);

create function private.too_many(p_kind text, p_max integer, p_window interval) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= p_max from private.attempts
   where user_id = auth.uid() and kind = p_kind and tried_at > now() - p_window
$$;

-- Die Schnittstelle kann Aufrufe zur Probe ausführen (Prefer: tx=rollback): Die Antwort kommt, gespeichert wird nichts, also
-- auch kein Versuch und kein Goldenes Ticket. Das ist hiermit aus.
alter role authenticator set pgrst.db_tx_end = 'commit';
notify pgrst, 'reload config';

create or replace function private.daily_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from cron.job_run_details where start_time < now() - interval '7 days';
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from private.attempts where tried_at < now() - interval '1 day';
$$;

-- 2. Was nur die Person selbst sieht, steht nicht mehr in profiles: Das liest die ganze Gruppe.

create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  friend_code text not null unique default private.random_code() check (friend_code ~ '^[A-Z2-9]{8}$'),
  locale text not null default 'de' check (locale in ('de', 'en')),
  home_city text check (char_length(btrim(home_city)) between 1 and 80)
);
insert into public.profile_private (user_id, friend_code, locale, home_city)
select id, friend_code, locale, home_city from public.profiles;
alter table public.profiles drop column friend_code, drop column locale, drop column home_city;

alter table public.profile_private enable row level security;
revoke all on public.profile_private from anon, authenticated;
grant all on public.profile_private to service_role;
grant select, update (home_city) on public.profile_private to authenticated;
create policy profile_private_own_read on public.profile_private for select to authenticated
  using (user_id = (select auth.uid()));
create policy profile_private_own_update on public.profile_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), ''), 'Neu')
  )
  on conflict (id) do nothing;
  insert into public.profile_private (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create or replace function private.notify_user(p_user uuid, p_group uuid, p_event text, p_params jsonb default '{}',
  p_data jsonb default '{}', p_text text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, group_id, event, title, body, data)
  select u.user_id, g.id, p_event, coalesce(t.title, p_text, p_event), coalesce(t.body, ''),
         p_data || jsonb_strip_nulls(jsonb_build_object('event', p_event, 'group_id', g.id))
    from public.profile_private u
    left join public.groups g on g.id = p_group
    left join lateral private.render(coalesce(p_text, p_event), u.locale,
                p_params || jsonb_build_object('group', g.name, 'tz', g.timezone)) t on true
   where u.user_id = p_user and private.wants(u.user_id, p_group, p_event)
$$;

create or replace function public.set_my_locale(p_locale text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_locale not in ('de', 'en') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "locale"}');
  end if;
  update public.profile_private set locale = p_locale where user_id = auth.uid();
end;
$$;

-- 3. Lose, Tickets, Meldungen, Gast-Links

-- Das eigene Los und alle, die schon ausgelost wurden
create or replace function private.can_see_entry(p_entry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rotation_entries e join public.group_members m on m.id = e.member_id
     where e.id = p_entry
       and (m.user_id = (select auth.uid()) or (e.state in ('drawn', 'replace', 'done') and private.is_member(m.group_id)))
  )
$$;

-- Meldungen betreffen ein ausgelostes Los. Sie bleiben sichtbar, auch wenn es danach wieder im Topf liegt.
create function private.entry_group(p_entry uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.group_id from public.rotation_entries e join public.rotations r on r.id = e.rotation_id where e.id = p_entry
$$;
revoke all on function private.entry_group(uuid) from public, anon;
grant execute on function private.entry_group(uuid) to authenticated, service_role;
drop policy entry_reports_read on public.entry_reports;
create policy entry_reports_read on public.entry_reports for select to authenticated
  using (private.is_member(private.entry_group(entry_id)));
drop policy entry_report_votes_read on public.entry_report_votes;
create policy entry_report_votes_read on public.entry_report_votes for select to authenticated
  using (exists (select 1 from public.entry_reports r where r.id = report_id));

-- Eine Abstimmung zählt nur, solange das Los ausgelost ist und das Festmahl nicht begonnen hat. Sonst deckt ein altes Veto ein
-- Los auf, das längst wieder im Topf liegt.
create or replace function private.resolve_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rep public.entry_reports;
  v_e public.rotation_entries;
  v_group uuid;
  v_active integer;
  v_yes integer;
  v_no integer;
begin
  select * into v_rep from public.entry_reports where id = p_report for update;
  -- Erst das Festmahl sperren, dann das Los, wie skip_drawn: Andersherum blockieren sich beide
  perform 1 from public.meals where entry_id = v_rep.entry_id and status in ('planned', 'confirmed') for update;
  if not found then
    update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
    return;
  end if;
  select * into v_e from public.rotation_entries where id = v_rep.entry_id for update;
  v_group := private.rotation_group(v_e.rotation_id);
  select count(*) into v_active from public.group_members
   where group_id = v_group and status = 'active' and role <> 'guest';
  select count(*) filter (where approve), count(*) filter (where not approve)
    into v_yes, v_no from public.entry_report_votes where report_id = p_report;

  if v_yes * 2 > v_active
     or (v_rep.kind <> 'veto' and exists (
           select 1 from public.meals ml join public.entry_report_votes v
               on v.report_id = p_report and v.member_id = ml.host_member_id and v.approve
            where ml.entry_id = v_e.id and ml.status in ('planned', 'confirmed'))) then
    update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
    -- Der Termin gilt weiter (wie bei skip_drawn)
    update public.meal_dates d set status = 'open', meal_id = null
     where d.meal_id in (select id from public.meals where entry_id = v_e.id and status in ('planned', 'confirmed'))
       and not exists (select 1 from public.meal_dates o where o.rotation_id = d.rotation_id and o.status = 'open');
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
$$;

drop policy ticket_uses_read on public.ticket_uses;
create policy ticket_uses_own on public.ticket_uses for select to authenticated
  using (member_id = private.member_id(private.rotation_group(rotation_id)));

-- Den Gast-Link nennt nur add_meal_guest, und nur der Person, die einlädt
drop policy guest_links_read on public.guest_links;
revoke select on public.guest_links from authenticated;

-- Mit entry_id, sonst könnte ein Admin kein Los herausnehmen, das zu ist
drop function public.rotation_submitters(uuid);
create function public.rotation_submitters(p_rotation uuid) returns table (member_id uuid, submitted_at timestamptz, entry_id uuid)
language sql stable security definer set search_path = '' as $$
  select e.member_id, e.submitted_at, e.id from public.rotation_entries e
   where e.rotation_id = p_rotation and private.is_member(private.rotation_group(p_rotation))
   order by e.submitted_at, e.id
$$;
revoke all on function public.rotation_submitters(uuid) from public, anon;
grant execute on function public.rotation_submitters(uuid) to authenticated, service_role;

-- 4. Restaurants. Wer oder wann verrät ein Los, das noch zu ist: Man vergleicht nur, wer gerade etwas eingeworfen hat.
--    Deshalb steht beides nicht mehr an places, und die Liste zeigt jeder Person nur, womit sie zu tun hat.

alter table public.places drop column created_by, drop column created_at, drop column updated_at;
alter table public.places set schema private;
create table private.place_owners (
  place_id uuid primary key references private.places (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade
);
create index place_owners_user_idx on private.place_owners (user_id);

-- Die App liest eine Sicht, sortiert nach id. Aus der Tabelle käme ohne Sortierung zuerst, was zuerst angelegt wurde.
create view public.places with (security_invoker = true) as
  select id, name, address, city, lat, lng, provider, provider_ref, phone, website, opening_hours from private.places order by id;
revoke all on public.places from anon, authenticated;
grant select on public.places to authenticated, service_role;
-- Die Funktionen lesen weiter die Tabelle, denn mit der Sicht verbinden heißt jedes Mal alles sortieren
do $$
declare
  v_f regprocedure;
begin
  for v_f in select oid from pg_proc
              where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosrc like '%public.places%' loop
    execute replace(pg_get_functiondef(v_f), 'public.places', 'private.places');
  end loop;
end $$;

-- Angelegt, gemerkt, bewertet, vorgeschlagen, in einer meiner Gruppen ausgelost oder von Freunden geteilt.
-- Läuft einmal je Abfrage und hängt nur an der eigenen Datenmenge, nicht an der Zahl aller Restaurants.
create function private.my_places() returns setof uuid
language sql stable security definer set search_path = '' as $$
  with mine as (select id, group_id from public.group_members where user_id = auth.uid() and status <> 'left')
  select place_id from private.place_owners where user_id = auth.uid()
  union all select place_id from public.saved_places where user_id = auth.uid()
  union all select place_id from public.ratings where user_id = auth.uid()
  union all select e.place_id from public.rotation_entries e join mine on mine.id = e.member_id
  union all select p.id from public.ticket_uses u join mine on mine.id = u.member_id
      cross join lateral (values (u.old_place_id), (u.new_place_id)) p (id) where p.id is not null
  union all select m.place_id from public.meals m join mine on mine.group_id = m.group_id
  union all select r.place_id from public.friendships f
      join public.ratings r on r.user_id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
      left join public.meals m on m.id = r.meal_id
     where (f.user_a = auth.uid() or f.user_b = auth.uid()) and f.status = 'accepted'
       and r.visibility in ('friends', 'public') and (r.meal_id is null or m.status = 'completed')
$$;
revoke all on function private.my_places() from public, anon;
grant execute on function private.my_places() to authenticated, service_role;
drop policy places_read on private.places;
create policy places_read on private.places for select to authenticated using (id in (select private.my_places()));

-- Karten-Orte kann jede Person benutzen, von Hand angelegte nur, wer sie sieht
create function private.can_use_place(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.places
                  where id = p_place and (provider = 'osm' or id in (select private.my_places())))
$$;
revoke all on function private.can_use_place(uuid) from public, anon;
grant execute on function private.can_use_place(uuid) to authenticated, service_role;
drop policy saved_places_own_insert on public.saved_places;
create policy saved_places_own_insert on public.saved_places for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_use_place(place_id));

create or replace function public.upsert_place(p_name text, p_address text default null, p_city text default null,
  p_lat double precision default null, p_lng double precision default null, p_provider text default 'manual',
  p_provider_ref text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_provider = 'osm' and nullif(btrim(p_provider_ref), '') is null then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "provider_ref"}');
  end if;
  -- Karten-Orte gibt es einmal für alle, von Hand angelegte gehören der Person
  if p_provider = 'osm' then
    select id into v_id from private.places where provider = 'osm' and provider_ref = p_provider_ref;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  insert into private.places (name, address, city, lat, lng, provider, provider_ref)
  values (btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_city), ''), p_lat, p_lng,
          p_provider, case when p_provider = 'osm' then p_provider_ref end)
  returning id into v_id;
  if p_provider is distinct from 'osm' then
    insert into private.place_owners (place_id, user_id) values (v_id, auth.uid());
  end if;
  return v_id;
end;
$$;

create or replace function public.set_place_contact(p_place uuid, p_phone text default null, p_website text default null,
  p_opening_hours text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  update private.places set
    phone = coalesce(phone, nullif(left(btrim(p_phone), 40), '')),
    website = coalesce(website, nullif(left(btrim(p_website), 300), '')),
    opening_hours = coalesce(opening_hours, nullif(left(btrim(p_opening_hours), 300), ''))
   where id = p_place and private.can_use_place(id);
  if not found then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
end;
$$;

create or replace function public.save_solo_rating(p_place uuid, p_food numeric, p_service numeric, p_ambience numeric,
  p_value numeric, p_comment text, p_visibility text default 'friends', p_rating uuid default null,
  p_visited_on date default null) returns uuid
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
  if not private.can_use_place(p_place) then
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

-- „Hat schon jemand vorgeschlagen“ verrät ein Los. Das erfährt nur, wer gerade einwerfen darf, und erst beim Speichern: Wer
-- daneben rät, hat sein Los dann wirklich geändert. Früher geprüft wäre Raten umsonst, denn eine Anfrage kann nach dem Aufruf
-- noch scheitern (leeres Plädoyer oder ein Filter auf dem Ergebnis), und alles ist zurückgerollt.
create function private.refuse_taken() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.rotation_entries
              where rotation_id = new.rotation_id and place_id = new.place_id and id <> new.id and state <> 'dropped') then
    perform private.fail('place_taken', 'Dieses Restaurant hat in dieser Runde schon jemand vorgeschlagen.');
  end if;
  return null;
end;
$$;
create constraint trigger refuse_taken after insert or update of place_id on public.rotation_entries
  deferrable initially deferred for each row execute function private.refuse_taken();

create or replace function public.submit_entry(p_rotation uuid, p_place uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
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
  if v_e.state <> 'pot' then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  if v_e.place_id is distinct from p_place then
    -- Topf zu: Ein neues Los und ein anderes Restaurant kosten ein Goldenes Ticket
    if v_r.status = 'running' then
      if (select count(*) from public.ticket_uses where rotation_id = v_r.id and member_id = v_m.id)
         >= (select tickets_per_rotation from public.groups where id = v_r.group_id) then
        perform private.fail('no_ticket_left', 'Der Topf ist zu, und du hast kein Goldenes Ticket.');
      end if;
      v_ticket := case when v_e.id is null then 'late' else 'change' end;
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
    values (v_r.id, v_m.id, v_ticket, v_e.place_id, p_place);
  end if;
  if v_e.id is null then
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, sits_out_next)
    values (v_r.id, v_m.id, p_place, btrim(p_note), v_r.status = 'running')
    returning * into v_e;
  else
    update public.rotation_entries
       set place_id = p_place, note = btrim(p_note), updated_at = now()
     where id = v_e.id;
  end if;
  return v_e.id;
end;
$$;

create or replace function public.replace_entry(p_entry uuid, p_place uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_rotation uuid := (select e.rotation_id from public.rotation_entries e join public.group_members m on m.id = e.member_id
                       where e.id = p_entry and m.user_id = auth.uid());
begin
  perform 1 from public.rotations where id = v_rotation for update;
  if v_rotation is null or (select state from public.rotation_entries where id = p_entry) <> 'replace' then
    perform private.fail('nothing_to_replace', 'Ersetzen geht nur bei deinem eigenen Los, wenn es ein neues Restaurant braucht.');
  end if;
  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  update public.rotation_entries set place_id = p_place, note = btrim(p_note), state = 'pot', updated_at = now()
   where id = p_entry;
end;
$$;

-- 5. Einladungen: Jeder Grund ist ein eigener Zustand, denn jeder hat einen eigenen Screen

alter table public.group_invites alter column code set default private.random_code();

create or replace function public.create_invite(p_group uuid, p_max_uses integer default null, p_valid_days integer default 14,
  p_claims_member uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  if not private.is_admin(p_group) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if p_valid_days is null or p_valid_days not between 1 and 90 then
    perform private.fail('invite_days_invalid', 'Eine Einladung gilt 1 bis 90 Tage.');
  end if;
  if p_claims_member is not null then
    if not exists (
      select 1 from public.group_members
       where id = p_claims_member and group_id = p_group and user_id is null and status <> 'left'
    ) then
      perform private.fail('member_not_claimable', 'Dieses Mitglied hat schon ein Konto oder gehört nicht zur Gruppe.');
    end if;
    p_max_uses := 1;
  end if;
  insert into public.group_invites (group_id, created_by, expires_at, max_uses, claims_member_id)
  values (p_group, private.member_id(p_group), now() + make_interval(days => p_valid_days), p_max_uses, p_claims_member)
  returning code into v_code;
  return v_code;
end;
$$;

-- Was ist mit diesem Code, von mir aus gesehen? invite_id fehlt, wenn es zu ihm nichts zu erzählen gibt.
-- Sperrt die Einladung und den Platz, den sie vergibt, damit beim Beitreten niemand dazwischenkommt.
create function private.check_invite(p_code text, out state text, out invite_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.group_invites;
  v_place public.group_members;
begin
  if private.too_many('invite', 20, '1 hour') then
    state := 'slow_down';
    return;
  end if;
  select * into v_inv from public.group_invites where code = private.clean_code(p_code) for update;
  if v_inv.id is null then
    insert into private.attempts (user_id, kind) values (auth.uid(), 'invite');
    state := 'unknown';
    return;
  end if;
  select * into v_place from public.group_members where id = v_inv.claims_member_id for update;
  state := case
    when private.is_member(v_inv.group_id) then 'already_member'
    when v_inv.revoked_at is not null or v_place.status = 'left' then 'revoked'
    when v_inv.use_count >= v_inv.max_uses or v_place.user_id is not null then 'used_up'
    when v_inv.expires_at <= now() then 'expired'
    else 'ok' end;
  if state <> 'revoked' then
    invite_id := v_inv.id;
  end if;
end;
$$;

drop function public.preview_invite(text);
create function public.preview_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
  v_id uuid;
  v_details jsonb;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  select c.state, c.invite_id into v_state, v_id from private.check_invite(p_code) c;
  select jsonb_build_object('group_name', g.name, 'valid_until', i.expires_at, 'max_uses', i.max_uses)
         || case v_state
              when 'already_member' then jsonb_build_object('group_id', g.id)
              when 'ok' then jsonb_build_object(
                'group_avatar', g.avatar_path,
                'member_count', (select count(*) from public.group_members m
                                  where m.group_id = g.id and m.status = 'active' and m.role <> 'guest'),
                'invited_by', (select private.member_name(m.id) from public.group_members m
                                where m.id = i.created_by and m.status <> 'left'),
                'claims_name', private.member_name(i.claims_member_id))
              else '{}' end
    into v_details
    from public.group_invites i join public.groups g on g.id = i.group_id
   where i.id = v_id;
  return jsonb_build_object('state', v_state) || coalesce(v_details, '{}');
end;
$$;
revoke all on function public.preview_invite(text) from public, anon;
grant execute on function public.preview_invite(text) to authenticated, service_role;

drop function public.join_group(text);
create function public.join_group(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
  v_id uuid;
  v_inv public.group_invites;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  select c.state, c.invite_id into v_state, v_id from private.check_invite(p_code) c;
  select * into v_inv from public.group_invites where id = v_id;
  if v_state = 'already_member' then
    return jsonb_build_object('state', v_state, 'group_id', v_inv.group_id);
  elsif v_state <> 'ok' then
    return jsonb_build_object('state', v_state);
  end if;

  if v_inv.claims_member_id is null then
    insert into public.group_members (group_id, user_id) values (v_inv.group_id, auth.uid());
  else
    -- „Das bin ich“: Das Konto übernimmt ein Mitglied ohne Konto samt Historie
    update public.group_members
       set user_id = auth.uid(), role = case when role = 'guest' then 'member' else role end
     where id = v_inv.claims_member_id;
  end if;
  update public.group_invites set use_count = use_count + 1 where id = v_inv.id;
  return jsonb_build_object('state', v_state, 'group_id', v_inv.group_id);
end;
$$;
revoke all on function public.join_group(text) from public, anon;
grant execute on function public.join_group(text) to authenticated, service_role;
drop function private.valid_invite(text);

-- Offene Einladungen zurückziehen: die persönlichen oder den Link der Gruppe. Was abgelaufen oder aufgebraucht ist, bleibt es.
create function private.revoke_invites(p_group uuid, p_personal boolean) returns void
language sql security definer set search_path = '' as $$
  update public.group_invites set revoked_at = now()
   where group_id = p_group and (claims_member_id is not null) = p_personal
     and revoked_at is null and expires_at > now() and (max_uses is null or use_count < max_uses)
$$;

create or replace function public.set_member_role(p_member uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if p_role not in ('admin', 'member') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "role"}');
  end if;
  if v_m.role = 'guest' or v_m.user_id is null then
    perform private.fail('member_without_account', 'Nur Mitglieder mit Konto können eine Rolle bekommen.');
  end if;
  if v_m.role = 'admin' and p_role <> 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left' and id <> v_m.id
  ) then
    perform private.fail('last_admin', 'Eine Gruppe braucht mindestens einen Admin.');
  end if;
  update public.group_members set role = p_role where id = p_member;
  -- Admins sehen alle Codes. Ohne die Rolle soll die Person mit den persönlichen nichts mehr anfangen können.
  if v_m.role = 'admin' and p_role = 'member' then
    perform private.revoke_invites(v_m.group_id, p_personal => true);
  end if;
end;
$$;

create or replace function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_m.user_id = auth.uid() then
    perform private.fail('leave_instead', 'Zum Gehen nimm bitte „Gruppe verlassen“.');
  end if;
  perform private.retire_member(v_m.id);
  -- Sonst käme die Person gleich zurück: mit dem Link der Gruppe, als Admin auch mit einem persönlichen Code
  if v_m.user_id is not null then
    perform private.revoke_invites(v_m.group_id, p_personal => false);
    if v_m.role = 'admin' then
      perform private.revoke_invites(v_m.group_id, p_personal => true);
    end if;
  end if;
end;
$$;

-- 6. Freunde: ein falscher Code ist ein Zustand, ein zweiter Tipp kein Fehler

create or replace function private.befriend(p_other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_a uuid := least(v_me, p_other);
  v_b uuid := greatest(v_me, p_other);
begin
  if v_me is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_other = v_me then
    return 'self';
  end if;
  insert into public.friendships (user_a, user_b, requested_by) values (v_a, v_b, v_me) on conflict do nothing;
  if found then
    return 'sent';
  end if;
  -- Die andere Person hat schon angefragt: dann seid ihr jetzt befreundet
  update public.friendships set status = 'accepted', accepted_at = now()
   where user_a = v_a and user_b = v_b and status = 'pending' and requested_by <> v_me;
  if found then
    return 'accepted';
  end if;
  return (select case status when 'accepted' then 'already_friends' else 'already_sent' end
            from public.friendships where user_a = v_a and user_b = v_b);
end;
$$;

drop function public.add_friend_by_code(text);
create function public.add_friend_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_other uuid := (select user_id from public.profile_private where friend_code = private.clean_code(p_code));
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if private.too_many('friend', 20, '1 hour') then
    return '{"state": "slow_down"}';
  end if;
  if v_other is null then
    insert into private.attempts (user_id, kind) values (auth.uid(), 'friend');
    return '{"state": "unknown"}';
  end if;
  return jsonb_build_object('state', private.befriend(v_other),
                            'name', (select display_name from public.profiles where id = v_other));
end;
$$;
revoke all on function public.add_friend_by_code(text) from public, anon;
grant execute on function public.add_friend_by_code(text) to authenticated, service_role;

-- Was die App nie selbst aufruft
revoke all on table private.attempts, private.place_owners from public, anon, authenticated;
revoke all on function private.random_code(), private.clean_code(text), private.too_many(text, integer, interval),
  private.refuse_taken(), private.check_invite(text), private.revoke_invites(uuid, boolean) from public, anon, authenticated;

-- 7. Die App liest nur benannte Spalten, nie eine ganze Tabelle. Sonst kämen die Systemspalten mit, und an xmax einer Zeile
--    sieht man, dass gerade etwas Neues auf sie zeigt: wer eben mit wem Freundschaft schließt oder welches Restaurant in den
--    Topf wandert. Neue Tabellen und neue Spalten gibt eine Migration mit private.let_app_read frei.

create function private.let_app_read(p_table regclass) returns void
language plpgsql set search_path = '' as $$
begin
  execute format('revoke select on %s from authenticated', p_table);
  execute (select format('grant select (%s) on %s to authenticated', string_agg(quote_ident(attname), ', ' order by attnum), p_table)
             from pg_catalog.pg_attribute where attrelid = p_table and attnum > 0 and not attisdropped);
end;
$$;
revoke all on function private.let_app_read(regclass) from public, anon, authenticated;
select private.let_app_read(oid) from pg_class
 where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind = 'r'
   and has_table_privilege('authenticated', oid, 'select');
