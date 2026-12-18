-- Grundgerüst der nativen App: Profile, Gruppen, Mitgliedschaften, Einladungen,
-- gemeinsamer Restaurant-Katalog und Merkliste. Datenmodell: siehe Leinwand
-- "Datenmodell native App (ER-Diagramm)".
--
-- Grundsätze:
-- * Konto (profiles) und Mitgliedschaft (group_members) sind getrennt. Alles in einer
--   Gruppe zeigt auf group_members.id. user_id darf leer sein (Gast, importiertes Mitglied).
-- * Jede Tabelle hat RLS. Lesen direkt, Schreiben mit Spielregeln nur über Funktionen.
-- * Das Projekt vergibt keine automatischen Rechte: Jede Tabelle bekommt ihre GRANTs hier.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------- Profile
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Neu' check (char_length(btrim(display_name)) between 1 and 40),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  home_city text check (home_city is null or char_length(btrim(home_city)) between 1 and 80),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
alter table public.profiles enable row level security;

-- Beim ersten Login wird das Profil automatisch angelegt.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), ''), 'Neu')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- Gruppen
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  -- Gruppeneinstellungen, Standard = heutige Regeln der Web-App
  min_participants smallint not null default 4 check (min_participants between 2 and 30),
  tickets_per_rotation smallint not null default 1 check (tickets_per_rotation between 0 and 5),
  default_deadline_days smallint not null default 7 check (default_deadline_days between 1 and 60),
  default_deadline_time time not null default '20:00',
  reminder_offsets interval[] not null default array['2 days', '1 day', '2 hours', '1 hour', '30 minutes']::interval[],
  weight_food smallint not null default 3 check (weight_food between 0 and 10),
  weight_service smallint not null default 1 check (weight_service between 0 and 10),
  weight_ambience smallint not null default 1 check (weight_ambience between 0 and 10),
  weight_value smallint not null default 1 check (weight_value between 0 and 10),
  premium_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.groups enable row level security;

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  -- leer: Gast, importiertes Mitglied ohne Konto oder gelöschtes Konto
  user_id uuid references public.profiles (id) on delete set null,
  -- Name in dieser Gruppe; leer = Profilname
  display_name text check (display_name is null or char_length(btrim(display_name)) between 1 and 40),
  role text not null default 'member' check (role in ('admin', 'member', 'guest')),
  can_draw boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused', 'left')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  legacy_member_id uuid,
  check (user_id is not null or display_name is not null),
  check ((status = 'left') = (left_at is not null))
);
create unique index group_members_one_per_user on public.group_members (group_id, user_id) where user_id is not null;
create index group_members_user_idx on public.group_members (user_id);
alter table public.group_members enable row level security;

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  created_by uuid references public.group_members (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses integer check (max_uses is null or max_uses between 1 and 500),
  use_count integer not null default 0,
  -- Persönliche Einladung: übernimmt ein Mitglied ohne Konto samt Historie ("Das bin ich")
  claims_member_id uuid references public.group_members (id) on delete cascade,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index group_invites_group_idx on public.group_invites (group_id);
alter table public.group_invites enable row level security;

-- ---------------------------------------------------------------- Restaurants
-- Ein Katalog für die ganze App, nur öffentliche Fakten, keine Meinungen.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  address text check (address is null or char_length(address) <= 300),
  city text check (city is null or char_length(city) <= 120),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  provider text check (provider is null or provider in ('osm', 'manual')),
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 120),
  phone text check (phone is null or char_length(phone) between 3 and 40),
  website text check (website is null or (char_length(website) <= 500 and website ~* '^https?://')),
  opening_hours text check (opening_hours is null or char_length(opening_hours) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);
create unique index places_provider_ref_idx on public.places (provider, provider_ref) where provider_ref is not null;
alter table public.places enable row level security;

-- ---------------------------------------------------------------- Merkliste
create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (user_id, place_id)
);
alter table public.saved_places enable row level security;

-- ---------------------------------------------------------------- Hilfsfunktionen für RLS
create function private.member_id(p_group uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.group_members m
   where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
$$;

create function private.is_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
  )
$$;

create function private.is_admin(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid())
       and m.status <> 'left' and m.role = 'admin'
  )
$$;

create function private.can_draw(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid())
       and m.status = 'active' and m.can_draw
  )
$$;

-- Teilen zwei Konten eine Gruppe? (Profile von Mitspielern sind sichtbar)
create function private.shares_group(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members a
      join public.group_members b on b.group_id = a.group_id
     where a.user_id = (select auth.uid()) and a.status <> 'left'
       and b.user_id = p_user and b.status <> 'left'
  )
$$;

revoke all on function private.member_id(uuid), private.is_member(uuid), private.is_admin(uuid),
  private.can_draw(uuid), private.shares_group(uuid) from public, anon;
grant execute on function private.member_id(uuid), private.is_member(uuid), private.is_admin(uuid),
  private.can_draw(uuid), private.shares_group(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- Rechte
revoke all on public.profiles, public.groups, public.group_members, public.group_invites,
  public.places, public.saved_places from anon, authenticated;
grant all on public.profiles, public.groups, public.group_members, public.group_invites,
  public.places, public.saved_places to service_role;

-- Profile: eigenes lesen und ändern, Mitspieler lesen
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path, home_city) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_group(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Gruppen: Mitglieder lesen, Admins ändern Name, Bild und Regeln
grant select on public.groups to authenticated;
grant update (name, avatar_path, min_participants, tickets_per_rotation, default_deadline_days,
  default_deadline_time, reminder_offsets, weight_food, weight_service, weight_ambience, weight_value)
  on public.groups to authenticated;
create policy groups_read on public.groups for select to authenticated
  using (private.is_member(id));
create policy groups_admin_update on public.groups for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));

-- Mitgliedschaften: Mitglieder sehen die ganze Gruppe; ändern nur über Funktionen
grant select on public.group_members to authenticated;
create policy group_members_read on public.group_members for select to authenticated
  using (private.is_member(group_id));

-- Einladungen: nur Admins sehen sie; anlegen und einlösen über Funktionen
grant select on public.group_invites to authenticated;
create policy group_invites_admin_read on public.group_invites for select to authenticated
  using (private.is_admin(group_id));

-- Restaurants: alle Angemeldeten lesen; anlegen über upsert_place
grant select on public.places to authenticated;
create policy places_read on public.places for select to authenticated using (true);

-- Merkliste: nur die eigene
grant select, insert, delete on public.saved_places to authenticated;
grant update (note) on public.saved_places to authenticated;
create policy saved_places_own_read on public.saved_places for select to authenticated
  using (user_id = (select auth.uid()));
create policy saved_places_own_insert on public.saved_places for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy saved_places_own_update on public.saved_places for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy saved_places_own_delete on public.saved_places for delete to authenticated
  using (user_id = (select auth.uid()));
