-- Schritt 30: Was der Umzug der alten Historie braucht (import/import.sql). Die Daten selbst kommen einmal von Hand, nicht als Migration.

-- 1. Merkliste gehört einem Konto. Bis die Person ihren Platz einlöst, wartet sie hier.
create table private.legacy_saved (
  member_id uuid not null references public.group_members (id) on delete cascade,
  place_id uuid not null references private.places (id) on delete cascade,
  note text check (char_length(note) <= 280),
  created_at timestamptz not null,
  primary key (member_id, place_id)
);
alter table private.legacy_saved enable row level security;
create index legacy_saved_place_idx on private.legacy_saved (place_id);
revoke all on private.legacy_saved from public, anon, authenticated;

-- 2. Alte Kommentare und Notizen sind teils länger als heute erlaubt und sollen ganz bleiben. Die App erlaubt weiter 500 und 140 Zeichen.
alter table public.ratings drop constraint ratings_comment_check, add constraint ratings_comment_check check (char_length(btrim(comment)) between 1 and 1000);
alter table public.saved_places drop constraint saved_places_note_check, add constraint saved_places_note_check check (char_length(note) <= 280);

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- 3. „Das bin ich“: Mit dem Platz gehören einem auch die Bewertungen und Fotos von früher, dazu die Merkliste
select pg_temp.patch('public.join_group(text)', $o$     where id = v_inv.claims_member_id;
$o$, $n$     where id = v_inv.claims_member_id;
    update public.ratings set user_id = auth.uid() where member_id = v_inv.claims_member_id;
    update public.photos set user_id = auth.uid() where member_id = v_inv.claims_member_id;
    with x as (delete from private.legacy_saved where member_id = v_inv.claims_member_id returning *)
    insert into public.saved_places (user_id, place_id, note, created_at) select auth.uid(), x.place_id, x.note, x.created_at from x on conflict do nothing;
$n$);
select pg_temp.patch('private.daily_cleanup()', $o$and not exists (select 1 from public.ratings x where x.place_id = p.id)$o$,
  $n$and not exists (select 1 from private.legacy_saved x where x.place_id = p.id) and not exists (select 1 from public.ratings x where x.place_id = p.id)$n$);
-- Ein Los, das schon draußen ist, darf dasselbe Restaurant haben wie eins im Topf
select pg_temp.patch('private.refuse_taken()', $o$  if exists (select 1$o$, $n$  if new.state <> 'dropped' and exists (select 1$n$);
