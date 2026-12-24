-- Zeitpunkt der Fressung (Cerell, 15.12.): Der Admin stellt pro Gruppe ein, wie geplant wird.
-- planned (Standard): Admin legt vor der Ziehung einen Termin fest, alle sagen zu oder ab.
--   Gezogen wird nur aus Vorschlägen von Leuten, die zugesagt haben. Der Termin wird reserved_for.
-- spontaneous: kein Termin, es wird einfach gezogen. Kann der Ausgeloste nicht, markieren ihn
--   Admin oder er selbst als "nicht dabei": Fressung fällt weg, Vorschlag bleibt im Topf und
--   setzt die nächste Ziehung aus, dann wird neu gezogen. (Geht auch bei planned, falls jemand absagt.)

alter table public.groups add column scheduling text not null default 'planned'
  check (scheduling in ('planned', 'spontaneous'));
grant update (scheduling) on public.groups to authenticated;

create table public.meal_dates (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null references public.rotations (id) on delete cascade,
  starts_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'drawn', 'cancelled')),
  meal_id uuid references public.meals (id) on delete set null,
  created_by uuid references public.group_members (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index meal_dates_one_open on public.meal_dates (rotation_id) where status = 'open';
alter table public.meal_dates enable row level security;

create table public.meal_date_answers (
  date_id uuid not null references public.meal_dates (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  available boolean not null,
  answered_at timestamptz not null default now(),
  primary key (date_id, member_id)
);
alter table public.meal_date_answers enable row level security;

revoke all on public.meal_dates, public.meal_date_answers from anon, authenticated;
grant all on public.meal_dates, public.meal_date_answers to service_role;
grant select on public.meal_dates, public.meal_date_answers to authenticated;
create policy meal_dates_read on public.meal_dates for select to authenticated
  using (private.is_member(private.rotation_group(rotation_id)));
create policy meal_date_answers_read on public.meal_date_answers for select to authenticated
  using (exists (select 1 from public.meal_dates d where d.id = date_id));

-- Termin festlegen (Admin). Ein offener Termin pro Rotation; ein neuer ersetzt den alten.
create function public.set_meal_date(p_rotation uuid, p_starts_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_id uuid;
begin
  if not private.is_admin(v_r.group_id) then
    raise exception 'Nur Admins legen den Termin fest.';
  end if;
  if v_r.status = 'finished' then
    raise exception 'Diese Rotation ist schon vorbei.';
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'Der Termin muss in der Zukunft liegen.';
  end if;
  update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  insert into public.meal_dates (rotation_id, starts_at, created_by) values (v_r.id, p_starts_at, v_m.id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Zu- oder absagen
create function public.answer_meal_date(p_date uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.meal_dates;
  v_m public.group_members;
begin
  select * into v_d from public.meal_dates where id = p_date;
  if v_d.id is null then
    raise exception 'Diesen Termin gibt es nicht.';
  end if;
  v_m := private.my_active_member(private.rotation_group(v_d.rotation_id));
  if v_d.status <> 'open' then
    raise exception 'Für diesen Termin wurde schon gezogen.';
  end if;
  insert into public.meal_date_answers (date_id, member_id, available)
  values (p_date, v_m.id, coalesce(p_available, false))
  on conflict (date_id, member_id) do update set available = excluded.available, answered_at = now();
end;
$$;

-- Ausgeloster kann nicht: raus aus dieser Ziehung, Vorschlag zurück in den Topf, neu ziehen
create function public.skip_drawn(p_meal uuid)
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
  if v_meal.id is null or v_meal.entry_id is null then
    raise exception 'Diese Fressung gibt es nicht.';
  end if;
  v_m := private.my_active_member(v_meal.group_id);
  if v_meal.host_member_id <> v_m.id and not private.is_admin(v_meal.group_id) then
    raise exception 'Nur der Ausgeloste oder Admins.';
  end if;
  if v_meal.status not in ('planned', 'confirmed') then
    raise exception 'Die Fressung läuft schon oder ist vorbei.';
  end if;
  update public.meals set status = 'cancelled', entry_id = null where id = p_meal;
  update public.rotation_entries set state = 'pot', sits_out_next = true, updated_at = now()
   where id = v_meal.entry_id;
  -- Bei Terminen: der Termin gilt weiter, der Ausgeloste hat abgesagt
  update public.meal_dates d set status = 'open', meal_id = null
   where d.meal_id = p_meal
     and not exists (select 1 from public.meal_dates o where o.rotation_id = d.rotation_id and o.status = 'open');
  insert into public.meal_date_answers (date_id, member_id, available)
  select d.id, v_meal.host_member_id, false from public.meal_dates d where d.status = 'open'
     and d.rotation_id = (select rotation_id from public.rotation_entries where id = v_meal.entry_id)
  on conflict (date_id, member_id) do update set available = false, answered_at = now();
end;
$$;

create or replace function public.draw_rotation(p_rotation uuid)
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
   where rotation_id = v_r.id and state = 'pot' and (away or sits_out_next);

  select * into v_e from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and not away and not sits_out_next
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                       where a.date_id = v_date.id and a.member_id = rotation_entries.member_id and a.available))
   order by random() limit 1;
  if v_e.id is null then
    -- Nur noch Aussetzer im Topf: dann dürfen sie doch
    select * into v_e from public.rotation_entries
     where rotation_id = v_r.id and state = 'pot' and not away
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
$$;

revoke all on function public.set_meal_date(uuid, timestamptz), public.answer_meal_date(uuid, boolean),
  public.skip_drawn(uuid) from public, anon;
grant execute on function public.set_meal_date(uuid, timestamptz), public.answer_meal_date(uuid, boolean),
  public.skip_drawn(uuid) to authenticated, service_role;
