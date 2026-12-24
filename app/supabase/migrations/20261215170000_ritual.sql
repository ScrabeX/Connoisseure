-- Das Ritual pro Gruppe: Rotation, Vorschläge im Topf, Ziehung, Goldenes Ticket, Meldungen,
-- Fressung, Teilnahme, Bewertung. Datenmodell: siehe Leinwand "Datenmodell native App".
--
-- Entscheidungen (Cerell, 15.12.): nur die 4 festen Kategorien; wer geht oder sein Konto
-- löscht, bleibt in den Bewertungen als "Gelöschter User"; Zieh-Raum kommt später.
-- Lesen direkt über RLS, alles mit Spielregeln nur über Funktionen (nächste Migration).

-- ---------------------------------------------------------------- Rotation
create table public.rotations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  number integer not null check (number >= 1),
  -- collecting: Vorschläge sammeln (geheim) · running: wird gezogen · finished: Topf leer
  status text not null default 'collecting' check (status in ('collecting', 'running', 'finished')),
  submit_until timestamptz not null,
  paused boolean not null default false,
  reminders_sent interval[] not null default '{}',
  created_by uuid references public.group_members (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  unique (group_id, number)
);
-- Pro Gruppe höchstens eine offene Rotation
create unique index rotations_one_open on public.rotations (group_id) where status <> 'finished';
alter table public.rotations enable row level security;

create table public.rotation_entries (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null references public.rotations (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  place_id uuid not null references public.places (id),
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  -- pot: im Topf · drawn: gezogen · replace: muss ersetzt werden · done: gegessen · dropped: raus
  state text not null default 'pot' check (state in ('pot', 'drawn', 'replace', 'done', 'dropped')),
  away boolean not null default false,          -- Person ist gerade weg, wird nicht gezogen
  sits_out_next boolean not null default false, -- zu spät abgegeben: setzt eine Ziehung aus
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rotation_id, member_id)
);
create index rotation_entries_member_idx on public.rotation_entries (member_id);
alter table public.rotation_entries enable row level security;

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null references public.rotations (id) on delete cascade,
  drawn_by uuid references public.group_members (id) on delete set null,
  drawn_entry_id uuid not null references public.rotation_entries (id) on delete cascade,
  skipped_entry_ids uuid[] not null default '{}',
  drawn_at timestamptz not null default now()
);
create index draws_rotation_idx on public.draws (rotation_id);
alter table public.draws enable row level security;

create table public.ticket_uses (
  id uuid primary key default gen_random_uuid(),
  rotation_id uuid not null references public.rotations (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  reason text not null check (reason in ('change', 'late')),
  old_place_id uuid references public.places (id),
  new_place_id uuid references public.places (id),
  used_at timestamptz not null default now()
);
create index ticket_uses_rotation_idx on public.ticket_uses (rotation_id, member_id);
alter table public.ticket_uses enable row level security;

-- Meldungen: kein Tisch, Laden zu, Veto. Entscheidet die Mehrheit der aktiven Mitglieder.
create table public.entry_reports (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.rotation_entries (id) on delete cascade,
  kind text not null check (kind in ('no_table', 'closed', 'veto')),
  reported_by uuid references public.group_members (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status = 'open') = (resolved_at is null))
);
create unique index entry_reports_one_open on public.entry_reports (entry_id) where status = 'open';
alter table public.entry_reports enable row level security;

create table public.entry_report_votes (
  report_id uuid not null references public.entry_reports (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  approve boolean not null,
  voted_at timestamptz not null default now(),
  primary key (report_id, member_id)
);
alter table public.entry_report_votes enable row level security;

-- ---------------------------------------------------------------- Fressung
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  place_id uuid not null references public.places (id),
  entry_id uuid unique references public.rotation_entries (id) on delete set null, -- leer = ohne Rotation
  host_member_id uuid references public.group_members (id) on delete set null,
  status text not null default 'planned'
    check (status in ('planned', 'confirmed', 'running', 'completed', 'cancelled')),
  reserved_for timestamptz,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz
);
create index meals_group_idx on public.meals (group_id, created_at desc);
create index meals_place_idx on public.meals (place_id);
alter table public.meals enable row level security;

create table public.meal_participants (
  meal_id uuid not null references public.meals (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  primary key (meal_id, member_id)
);
create index meal_participants_member_idx on public.meal_participants (member_id);
alter table public.meal_participants enable row level security;

-- ---------------------------------------------------------------- Bewertung
-- Vier feste Kategorien, 0 bis 5 in halben Schritten. Gewichte stehen in groups.weight_*.
create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid references public.meals (id) on delete cascade,             -- leer = Einzelbewertung (später)
  member_id uuid references public.group_members (id) on delete set null, -- bleibt bei "Gelöschter User"
  user_id uuid references public.profiles (id) on delete set null,
  place_id uuid not null references public.places (id),
  food numeric(2,1) not null check (food between 0 and 5 and food * 2 = trunc(food * 2)),
  service numeric(2,1) not null check (service between 0 and 5 and service * 2 = trunc(service * 2)),
  ambience numeric(2,1) not null check (ambience between 0 and 5 and ambience * 2 = trunc(ambience * 2)),
  value numeric(2,1) not null check (value between 0 and 5 and value * 2 = trunc(value * 2)),
  comment text not null check (char_length(btrim(comment)) between 1 and 2000),
  visibility text not null default 'group' check (visibility in ('group', 'friends', 'public')),
  rated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ratings_one_per_member on public.ratings (meal_id, member_id) where meal_id is not null;
create index ratings_place_idx on public.ratings (place_id);
create index ratings_user_idx on public.ratings (user_id);
alter table public.ratings enable row level security;

-- ---------------------------------------------------------------- Hilfsfunktionen für RLS
create function private.rotation_group(p_rotation uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select group_id from public.rotations where id = p_rotation
$$;

create function private.meal_group(p_meal uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select group_id from public.meals where id = p_meal
$$;

-- Darf ich einen Vorschlag sehen? Eigener immer, fremde erst nach dem Sammeln.
create function private.can_see_entry(p_entry uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rotation_entries e
      join public.rotations r on r.id = e.rotation_id
     where e.id = p_entry
       and private.is_member(r.group_id)
       and (r.status <> 'collecting' or e.member_id = private.member_id(r.group_id))
  )
$$;

-- Fremde Bewertungen erst, wenn ich selbst bewertet habe oder die Fressung abgeschlossen ist.
create function private.can_see_meal_ratings(p_meal uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.meals m
     where m.id = p_meal and private.is_member(m.group_id)
       and (m.status = 'completed' or exists (
         select 1 from public.ratings r
          where r.meal_id = m.id and r.member_id = private.member_id(m.group_id)))
  )
$$;

revoke all on function private.rotation_group(uuid), private.meal_group(uuid),
  private.can_see_entry(uuid), private.can_see_meal_ratings(uuid) from public, anon;
grant execute on function private.rotation_group(uuid), private.meal_group(uuid),
  private.can_see_entry(uuid), private.can_see_meal_ratings(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- Rechte: nur lesen
revoke all on public.rotations, public.rotation_entries, public.draws, public.ticket_uses,
  public.entry_reports, public.entry_report_votes, public.meals, public.meal_participants,
  public.ratings from anon, authenticated;
grant all on public.rotations, public.rotation_entries, public.draws, public.ticket_uses,
  public.entry_reports, public.entry_report_votes, public.meals, public.meal_participants,
  public.ratings to service_role;
grant select on public.rotations, public.rotation_entries, public.draws, public.ticket_uses,
  public.entry_reports, public.entry_report_votes, public.meals, public.meal_participants,
  public.ratings to authenticated;

create policy rotations_read on public.rotations for select to authenticated
  using (private.is_member(group_id));
create policy rotation_entries_read on public.rotation_entries for select to authenticated
  using (private.can_see_entry(id));
create policy draws_read on public.draws for select to authenticated
  using (private.is_member(private.rotation_group(rotation_id)));
create policy ticket_uses_read on public.ticket_uses for select to authenticated
  using (private.is_member(private.rotation_group(rotation_id)));
create policy entry_reports_read on public.entry_reports for select to authenticated
  using (private.can_see_entry(entry_id));
create policy entry_report_votes_read on public.entry_report_votes for select to authenticated
  using (exists (select 1 from public.entry_reports r where r.id = report_id and private.can_see_entry(r.entry_id)));
create policy meals_read on public.meals for select to authenticated
  using (private.is_member(group_id));
create policy meal_participants_read on public.meal_participants for select to authenticated
  using (private.is_member(private.meal_group(meal_id)));
create policy ratings_read on public.ratings for select to authenticated
  using (
    user_id = (select auth.uid())
    or (meal_id is not null and private.can_see_meal_ratings(meal_id))
  );
