-- Schritt 27: Profil anlegen mit Zustimmung, Konto löschen ohne Reste, Dateien aufräumen.
-- Mail-Versand und die Anmeldung mit Apple und Google brauchen Konten bei den Diensten und kommen als Einstellung dazu.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- 1. Neues Konto: Die Mail-Anmeldung gibt display_name mit, Google full_name und name. Ohne Namen (Apple) fragt die App danach.
create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce((select btrim(left(btrim(x.name), 30)) from unnest(array[v_meta ->> 'display_name', v_meta ->> 'full_name', v_meta ->> 'name']) with ordinality x (name, i)
                             where btrim(x.name) <> '' order by x.i limit 1), 'Neu'))
  on conflict (id) do nothing;
  insert into public.profile_private (user_id, locale) values (new.id, case when v_meta ->> 'locale' ilike 'en%' then 'en' else 'de' end)
  on conflict (user_id) do nothing;
  return new;
end $$;

-- 2. Zustimmung zu Bedingungen und Datenschutz. Vorher geht nichts, was andere sehen: Google Play verlangt sie vor dem ersten Beitrag.
alter table public.profile_private add column terms_version text check (char_length(btrim(terms_version)) between 1 and 20),
  add column terms_accepted_at timestamptz, add column setup_done_at timestamptz;
select private.let_app_read('public.profile_private');

create function public.finish_setup(p_name text, p_terms_version text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if coalesce(btrim(p_terms_version), '') = '' then
    perform private.fail('terms_missing', 'Stimm bitte zuerst den Bedingungen zu.');
  end if;
  update public.profiles set display_name = btrim(p_name) where id = auth.uid();
  if not found then
    perform private.fail('profile_not_found', 'Dein Profil wurde nicht gefunden.');
  end if;
  update public.profile_private set terms_version = btrim(p_terms_version), terms_accepted_at = now(), setup_done_at = coalesce(setup_done_at, now()) where user_id = auth.uid();
end $$;
revoke all on function public.finish_setup(text, text) from public, anon;
grant execute on function public.finish_setup(text, text) to authenticated, service_role;

create function private.require_setup() returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profile_private := (select p from public.profile_private p where p.user_id = auth.uid());
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  elsif v_me.user_id is null then
    perform private.fail('profile_not_found', 'Dein Profil wurde nicht gefunden.');
  elsif v_me.setup_done_at is null then
    perform private.fail('setup_missing', 'Leg zuerst dein Profil an.');
  end if;
end $$;
revoke all on function private.require_setup() from public, anon, authenticated;

select pg_temp.patch(f, $o$  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
$o$, $n$  perform private.require_setup();
$n$) from unnest(array['public.join_group(text)', 'public.add_friend_by_code(text)',
  'public.save_solo_rating(uuid, numeric, numeric, numeric, numeric, text, text, uuid, date, text, text)']::regprocedure[]) f;
select pg_temp.patch('public.create_group(text)', $o$  if v_user is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if not exists (select 1 from public.profiles where id = v_user and deleted_at is null) then
    perform private.fail('profile_not_found', 'Dein Profil wurde nicht gefunden.');
  end if;
$o$, $n$  perform private.require_setup();
$n$);
select pg_temp.patch('public.answer_friend(uuid, boolean)', $o$  if coalesce(p_accept, false) then
$o$, $n$  if coalesce(p_accept, false) then
    perform private.require_setup();
$n$);
-- Konten werden wirklich gelöscht, die Spalte war immer leer
alter table public.profiles drop column deleted_at;

-- 3. Papierkorb für Dateien: Löschen kann sie nur die Speicher-Schnittstelle, das macht die Edge Function „cleanup“
create table private.file_trash (
  id bigint generated always as identity primary key,
  bucket text not null,
  path text not null,
  tries smallint not null default 0,
  queued_at timestamptz not null default now(),
  due_at timestamptz not null default now(),
  unique (bucket, path)
);
alter table private.file_trash enable row level security;
create index file_trash_due_idx on private.file_trash (due_at);

-- Ein Bild ist nur in Gebrauch, wenn es die Person oder Gruppe eingetragen hat, der es gehört. Sonst hielte ein fremder Eintrag es fest.
create view private.used_files as
  select 'photos' as bucket, path from public.photos union all select 'photos', thumb_path from public.photos
  union all select 'avatars', avatar_path from public.profiles where starts_with(avatar_path, id || '/')
  union all select 'avatars', avatar_path from public.groups where starts_with(avatar_path, 'groups/' || id || '/');
revoke all on private.used_files, private.file_trash from public, anon, authenticated;

create function private.trash_photo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.file_trash (bucket, path) values ('photos', old.path), ('photos', old.thumb_path) on conflict do nothing;
  return null;
end $$;
create trigger file_trash after delete on public.photos for each row execute function private.trash_photo();

-- Weil ungenutzte Dateien verschwinden, trägt ein Foto nur ein, wer beide Dateien gerade hochgeladen hat
select pg_temp.patch('private.add_photo(public.photos, integer)', $o$  insert into public.photos (id,$o$, $n$  if (select count(*) from storage.objects where bucket_id = 'photos' and name in (p_photo.path, p_photo.thumb_path)) < 2 then
    perform private.fail('photo_missing', 'Das Foto ist nicht angekommen. Lade es noch mal hoch.');
  end if;
  insert into public.photos (id,$n$);

-- Bilder von Personen und Gruppen. Den Pfad schreibt die App: Weg kommt nur, was im eigenen Ordner liegt.
create function private.trash_avatar() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_folder text := case tg_table_name when 'groups' then 'groups/' else '' end || old.id || '/';
begin
  insert into private.file_trash (bucket, path)
  select 'avatars', x.path from (
    select old.avatar_path as path
    union select o.name from storage.objects o where tg_op = 'DELETE' and o.bucket_id = 'avatars' and starts_with(o.name, v_folder)) x
   where starts_with(x.path, v_folder)
  on conflict do nothing;
  return null;
end $$;
create trigger avatar_changed after update of avatar_path on public.profiles for each row when (old.avatar_path is distinct from new.avatar_path) execute function private.trash_avatar();
create trigger avatar_changed after update of avatar_path on public.groups for each row when (old.avatar_path is distinct from new.avatar_path) execute function private.trash_avatar();
create trigger avatar_deleted after delete on public.profiles for each row execute function private.trash_avatar();
create trigger avatar_deleted after delete on public.groups for each row execute function private.trash_avatar();

-- Abholen und bestätigen. Was nicht klappt, kommt nach 1, 2, 3 … Stunden wieder dran, höchstens nach einem Tag.
create function public.claim_trash(p_limit integer default 100) returns table (id bigint, bucket text, path text)
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.file_trash f where (f.bucket, f.path) in (select u.bucket, u.path from private.used_files u);
  return query
    update private.file_trash f set tries = f.tries + 1, due_at = now() + least(f.tries + 1, 24) * interval '1 hour'
     where f.id in (select x.id from private.file_trash x where x.due_at <= now() order by x.due_at, x.id limit least(greatest(p_limit, 1), 500) for update skip locked)
    returning f.id, f.bucket, f.path;
end $$;
create function public.trash_done(p_ids bigint[]) returns void language sql security definer set search_path = '' as $$
  delete from private.file_trash where id = any (p_ids) $$;
revoke all on function public.claim_trash(integer), public.trash_done(bigint[]), private.trash_photo(), private.trash_avatar() from public, anon, authenticated;
grant execute on function public.claim_trash(integer), public.trash_done(bigint[]) to service_role;

create function private.cron_files() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.file_trash where due_at <= now()) and private.function_url('cleanup') is not null then
    perform net.http_post(url := private.function_url('cleanup'), body := '{}',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', private.push_secret()), timeout_milliseconds := 30000);
  end if;
end $$;

-- Jede Nacht dazu: das Protokoll der Anmeldungen (enthält Mail-Adressen) nach 30 Tagen, Dateien ohne Eintrag (hochgeladen und nie benutzt) und Orte von Hand, die niemandem gehören und die niemand benutzt
create or replace function private.daily_cleanup() returns void language sql security definer set search_path = '' as $$
  delete from cron.job_run_details where start_time < now() - interval '7 days';
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from private.attempts where tried_at < now() - interval '1 day';
  delete from auth.audit_log_entries where created_at < now() - interval '30 days';
  insert into private.file_trash (bucket, path)
  select o.bucket_id, o.name from storage.objects o
   where o.bucket_id in ('photos', 'avatars') and o.created_at < now() - interval '24 hours'
     and not exists (select 1 from private.used_files u where u.bucket = o.bucket_id and u.path = o.name)
  on conflict do nothing;
  delete from private.places p
   where p.provider is distinct from 'osm'
     and not exists (select 1 from private.place_owners x where x.place_id = p.id) and not exists (select 1 from public.saved_places x where x.place_id = p.id)
     and not exists (select 1 from public.ratings x where x.place_id = p.id) and not exists (select 1 from public.rotation_entries x where x.place_id = p.id)
     and not exists (select 1 from public.meals x where x.place_id = p.id) and not exists (select 1 from public.ticket_uses x where p.id in (x.old_place_id, x.new_place_id));
$$;
revoke all on function private.cron_files(), private.daily_cleanup() from public, anon, authenticated;
select cron.schedule('file-cleanup', '*/5 * * * *', 'select private.cron_files()');

-- 4. Konto löschen: Fotos von gemeinsamen Festmahlen bleiben, aber niemand steht mehr daran
select pg_temp.patch('private.handle_profile_delete()', $o$  return old;$o$, $n$  update storage.objects set owner = null, owner_id = null where owner_id = old.id::text;
  delete from auth.audit_log_entries where payload ->> 'actor_id' = old.id::text;
  return old;$n$);
