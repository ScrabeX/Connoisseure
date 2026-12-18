-- Fotos zu Bewertungen (Board-Entscheidung 15.12.): bis zu 3 pro Bewertung, mit Pro (Gruppen-Premium)
-- bis zu 10. Optional mit Gang (Vorspeise, Hauptgang, Nachspeise).
--
-- Ablauf in der App: Bild verkleinern, nach rating-photos/<user_id>/<rating_id>/<name>.jpg hochladen
-- (plus Vorschaubild), dann add_rating_photo aufrufen. Sehen darf ein Foto, wer die Bewertung sieht.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rating-photos', 'rating-photos', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create table public.rating_photos (
  id uuid primary key default gen_random_uuid(),
  rating_id uuid not null references public.ratings (id) on delete cascade,
  path text not null unique check (char_length(path) <= 300),
  thumb_path text unique check (thumb_path is null or char_length(thumb_path) <= 300),
  course text check (course is null or course in ('starter', 'main', 'dessert', 'drink', 'other')),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index rating_photos_rating_idx on public.rating_photos (rating_id, position);
alter table public.rating_photos enable row level security;

revoke all on public.rating_photos from anon, authenticated;
grant all on public.rating_photos to service_role;
grant select on public.rating_photos to authenticated;
-- Die Unterabfrage läuft mit RLS von ratings: wer die Bewertung sieht, sieht die Fotos.
create policy rating_photos_read on public.rating_photos for select to authenticated
  using (exists (select 1 from public.ratings r where r.id = rating_id));

-- Speicher: hochladen und löschen nur im eigenen Ordner, lesen wie die Bewertung
create policy rating_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'rating-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rating_photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'rating-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rating_photos_read_files on storage.objects for select to authenticated
  using (bucket_id = 'rating-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.rating_photos p where p.path = name or p.thumb_path = name)
  ));

create function public.add_rating_photo(p_rating uuid, p_path text, p_thumb_path text default null, p_course text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.ratings;
  v_limit integer := 3;
  v_count integer;
  v_prefix text;
  v_id uuid;
begin
  select * into v_r from public.ratings where id = p_rating for update;
  if v_r.id is null or v_r.user_id is distinct from auth.uid() then
    raise exception 'Fotos nur zur eigenen Bewertung.';
  end if;
  v_prefix := auth.uid()::text || '/' || p_rating::text || '/';
  if left(p_path, length(v_prefix)) <> v_prefix
     or (p_thumb_path is not null and left(p_thumb_path, length(v_prefix)) <> v_prefix) then
    raise exception 'Falscher Speicherort für das Foto.';
  end if;
  if exists (select 1 from public.meals m join public.groups g on g.id = m.group_id
              where m.id = v_r.meal_id and g.premium_until > now()) then
    v_limit := 10;
  end if;
  select count(*) into v_count from public.rating_photos where rating_id = p_rating;
  if v_count >= v_limit then
    raise exception 'Mehr als % Fotos gehen nicht.', v_limit;
  end if;
  insert into public.rating_photos (rating_id, path, thumb_path, course, position)
  values (p_rating, p_path, p_thumb_path, p_course, v_count)
  returning id into v_id;
  return v_id;
end;
$$;

-- Entfernt den Eintrag. Die Dateien löscht die App danach selbst aus ihrem Ordner.
create function public.delete_rating_photo(p_photo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rating_photos p
   using public.ratings r
   where p.id = p_photo and r.id = p.rating_id and r.user_id = auth.uid();
  if not found then
    raise exception 'Nur eigene Fotos.';
  end if;
end;
$$;

revoke all on function public.add_rating_photo(uuid, text, text, text), public.delete_rating_photo(uuid) from public, anon;
grant execute on function public.add_rating_photo(uuid, text, text, text), public.delete_rating_photo(uuid)
  to authenticated, service_role;
