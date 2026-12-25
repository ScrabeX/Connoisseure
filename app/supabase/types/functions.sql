-- Automatisch erzeugt aus den Migrationen, nicht von Hand ändern und nicht ausführen. Siehe ./generate.mjs.
-- Zum Nachlesen: So sehen die Funktionen heute aus. Ändern geht nur mit einer neuen Migration.

CREATE OR REPLACE FUNCTION private.add_photo(p_photo photos, p_max integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_old public.photos;
begin
  select * into v_old from public.photos where id = p_photo.id;
  if v_old.id is not null then  -- nochmal gesendet, weil die Antwort nicht ankam
    if (v_old.user_id, v_old.meal_id, v_old.rating_id) is distinct from (p_photo.user_id, p_photo.meal_id, p_photo.rating_id) then
      perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
    end if;
    return v_old.id;
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'photos' and name in (p_photo.path, p_photo.thumb_path) and owner_id <> auth.uid()::text) then
    perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
  end if;
  if (select count(*) from public.photos where (meal_id, member_id) = (p_photo.meal_id, p_photo.member_id) or rating_id = p_photo.rating_id) >= p_max then
    perform private.fail('too_many_photos', 'Mehr als {max} Fotos gehen nicht.', jsonb_build_object('max', p_max));
  end if;
  if (select count(*) from storage.objects where bucket_id = 'photos' and name in (p_photo.path, p_photo.thumb_path)) < 2 then
    perform private.fail('photo_missing', 'Das Foto ist nicht angekommen. Lade es noch mal hoch.');
  end if;
  insert into public.photos (id, meal_id, member_id, rating_id, user_id, path, thumb_path, course)
  values (p_photo.id, p_photo.meal_id, p_photo.member_id, p_photo.rating_id, p_photo.user_id, p_photo.path, p_photo.thumb_path, p_photo.course);
  return p_photo.id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admins(p_group uuid)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select array(select id from public.group_members where group_id = p_group and role = 'admin' and status = 'active')
$function$;

CREATE OR REPLACE FUNCTION private.announce_post(p_post uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.notify_user(s.viewer_id, null, 'friend_post', n.params, jsonb_build_object('post_id', s.id), n.key, s.author_id)
    from private.seen_posts s, private.post_notice(p_post) n
   where s.id = p_post and s.viewer_id <> s.author_id
     and not exists (select 1 from public.meal_participants mp join public.group_members gm on gm.id = mp.member_id
                      where mp.meal_id = s.meal_id and gm.user_id = s.viewer_id)
$function$;

CREATE OR REPLACE FUNCTION private.apply_rules(p_old groups, p_new groups)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Die laufende Frist rückt um den Unterschied, nach der Uhr vor Ort. Läge sie dann in der Vergangenheit, bleibt sie.
  -- In der Pause zählt, was bei ihrem Beginn noch übrig war.
  if (p_new.default_deadline_days, p_new.default_deadline_time, p_new.timezone)
     is distinct from (p_old.default_deadline_days, p_old.default_deadline_time, p_old.timezone) then
    update public.rotations r set submit_until = x.until, reminders_sent = private.still_sent(r.reminders_sent, x.until)
      from (select id, ((submit_until at time zone p_old.timezone)
                        + make_interval(days => p_new.default_deadline_days - p_old.default_deadline_days)
                        + (p_new.default_deadline_time - p_old.default_deadline_time)) at time zone p_new.timezone as until
              from public.rotations
             where group_id = p_new.id and status = 'collecting' and pause_reason is distinct from 'empty_pot' for update) x
     where r.id = x.id and x.until > coalesce(r.paused_at, now());
  end if;
  if p_old.scheduling = 'planned' and p_new.scheduling = 'spontaneous' then
    update public.meal_dates set status = 'cancelled'
     where status = 'open' and rotation_id in (select id from public.rotations where group_id = p_new.id);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.awards(p_rotation uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with r as (select * from public.rotations where id = p_rotation and private.is_member(group_id)),
  d as (select d.*, max(d.member_score) over () as top, min(d.member_score) over () as low from r, private.done_meals(r.group_id, r.id) d),
  s as (select s.*, min(s.avg_given) over () as low from r, public.group_member_stats(r.group_id, r.id) s join public.group_members m on m.id = s.member_id
         where s.avg_given is not null and m.status <> 'left'),
  f as (select p.member_id, count(*) as n, max(count(*)) over () as top from d join public.photos p on p.meal_id = d.meal_id
          join public.group_members m on m.id = p.member_id where m.status <> 'left' group by p.member_id)
  select jsonb_build_object(
    'best', (select coalesce(jsonb_agg(meal_id order by number), '[]') from d where member_score = top),
    'worst', (select coalesce(jsonb_agg(meal_id order by number), '[]') from d where member_score = low and low < top),
    'strictest', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('average', avg_given) order by name, member_id), '[]') from s where avg_given = low),
    'photographers', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('count', n) order by member_id), '[]') from f where n = top))
    from r
$function$;

CREATE OR REPLACE FUNCTION private.befriend(p_other uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.can_read_photo(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.photos p
    where p.id = substring(p_name from '/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:_t)?\.(?:jpg|webp)$')::uuid and p_name in (p.path, p.thumb_path)
      and (p.user_id = auth.uid()
        or exists (select 1 from public.meals m where m.id = p.meal_id and private.is_member(m.group_id))
        or exists (select 1 from private.seen_posts s where s.viewer_id = auth.uid() and s.photo_id = p.id)))
$function$;

CREATE OR REPLACE FUNCTION private.can_see_entry(p_entry uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.rotation_entries e join public.group_members m on m.id = e.member_id
     where e.id = p_entry
       and (m.user_id = (select auth.uid()) or (e.state in ('drawn', 'replace', 'done') and private.is_member(m.group_id)))
  )
$function$;

CREATE OR REPLACE FUNCTION private.can_see_meal_ratings(p_meal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.meals m
     where m.id = p_meal and private.is_member(m.group_id)
       and (m.status = 'completed' or exists (
         select 1 from public.ratings r
          where r.meal_id = m.id and r.member_id = private.member_id(m.group_id)))
  )
$function$;

CREATE OR REPLACE FUNCTION private.can_upload_photo(p_name text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_folder text[] := storage.foldername(p_name);
begin
  if p_name !~ '^(meals|solo)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(_t)?\.(jpg|webp)$'
     or (select count(*) from storage.objects where bucket_id = 'photos' and owner_id = auth.uid()::text
           and name like array_to_string(v_folder, '/') || '/%') >= 40 then
    return false;
  end if;
  if v_folder[1] = 'meals' then
    return exists (select 1 from public.meals m join public.meal_participants p on p.meal_id = m.id
                    where m.id = v_folder[2]::uuid and m.status in ('running', 'completed') and p.member_id = private.member_id(m.group_id));
  end if;
  return exists (select 1 from public.ratings where id = v_folder[2]::uuid and user_id = auth.uid() and meal_id is null);
end;
$function$;

CREATE OR REPLACE FUNCTION private.can_use_place(p_place uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from private.places
                  where id = p_place and (provider = 'osm' or id in (select private.my_places())))
$function$;

CREATE OR REPLACE FUNCTION private.can_write_avatar(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when (storage.foldername(p_name))[1] = (select auth.uid())::text then true
    when (storage.foldername(p_name))[1] = 'groups'
         and (storage.foldername(p_name))[2] ~ '^[0-9a-f-]{36}$'
      then private.is_admin(((storage.foldername(p_name))[2])::uuid)
    else false end
$function$;

CREATE OR REPLACE FUNCTION private.cancel_drawn(p_meal uuid, p_reason text, p_lot text, p_by uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := (select m from public.meals m where m.id = p_meal);
  -- Der Termin gilt weiter, außer das Festmahl ist abgesagt, es steht schon ein neuer oder ihr lost inzwischen spontan aus
  v_keep_date boolean := p_reason <> 'admin' and (select scheduling from public.groups where id = v_meal.group_id) = 'planned'
    and not exists (select 1 from public.meal_dates where rotation_id = v_meal.rotation_id and status = 'open');
begin
  update public.entry_reports set status = 'rejected', resolved_at = now() where entry_id = v_meal.entry_id and status = 'open';
  update public.meals set status = 'cancelled', entry_id = null, cancel_reason = p_reason, cancelled_by = p_by, cancelled_at = now()
   where id = p_meal;
  -- Raus ist das Los ohne die Person, sonst wartet die Runde für immer auf sie, und wenn es ein neues Restaurant bräuchte
  update public.rotation_entries e set sits_out_next = p_reason in ('cant', 'no_table'), updated_at = now(),
         state = case when (select status from public.group_members where id = e.member_id) = 'active' and state <> 'replace' then p_lot else 'dropped' end
   where id = v_meal.entry_id;
  update public.meal_dates
     set status = case when v_keep_date then 'open' else 'cancelled' end, meal_id = case when not v_keep_date then meal_id end
   where meal_id = p_meal and status = 'drawn';
  if p_reason = 'cant' and v_keep_date then
    insert into public.meal_date_answers (date_id, member_id, available)
    select id, v_meal.host_member_id, false from public.meal_dates where rotation_id = v_meal.rotation_id and status = 'open'
    on conflict (date_id, member_id) do update set available = false, answered_at = now();
  end if;
  if v_meal.rotation_id is not null then
    perform private.refresh_rotation(v_meal.rotation_id);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_invite(p_code text, OUT state text, OUT invite_id uuid)
 RETURNS record
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- Wer einen Platz von früher übernimmt, zählt dort schon mit
    when v_inv.claims_member_id is null and private.group_is_full(v_inv.group_id) then 'group_full'
    when private.in_too_many_groups() then 'too_many_groups'
    else 'ok' end;
  if state <> 'revoked' then
    invite_id := v_inv.id;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_timezone()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "timezone"}');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.clean_code(p_code text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select upper(regexp_replace(p_code, '[^a-zA-Z0-9]', '', 'g'))
$function$;

CREATE OR REPLACE FUNCTION private.complete_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
  v_rotation uuid;
begin
  update public.meals set status = 'completed', completed_at = now(),
         weights = (select array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value] from public.groups g where g.id = group_id)
   where id = p_meal and status = 'running' returning * into v_meal;
  update public.posts set shared_at = now() where rating_id in (select id from public.ratings where meal_id = v_meal.id);
  perform private.announce_post(p.id) from public.posts p join public.ratings r on r.id = p.rating_id where r.meal_id = v_meal.id;
  if v_meal.entry_id is not null then
    update public.rotation_entries set state = 'done', updated_at = now()
     where id = v_meal.entry_id returning rotation_id into v_rotation;
    perform private.refresh_rotation(v_rotation);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.complete_meal_if_all_rated(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from public.ratings where meal_id = p_meal) and not exists (
    select 1 from public.meal_participants p
      join public.group_members m on m.id = p.member_id
     where p.meal_id = p_meal and m.status <> 'left'
       and (m.user_id is not null or m.role = 'guest')
       and not exists (select 1 from public.ratings r where r.meal_id = p_meal and r.member_id = p.member_id)
  ) then
    perform private.complete_meal(p_meal);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.cron_files()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from private.file_trash where due_at <= now()) and private.function_url('cleanup') is not null then
    perform net.http_post(url := private.function_url('cleanup'), body := '{}',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', private.push_secret()), timeout_milliseconds := 30000);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION private.cron_receipts()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from private.push_receipts where check_at <= now()) then
    perform private.push_now('{"receipts": true}');
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.cron_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.tick() > 0 then
    if private.function_url('push') is null then
      raise warning 'Push wartet, aber im Vault fehlt project_url (siehe README)';
    end if;
    perform private.push_now();
  end if;
  update private.clock set ticked_at = now();
  update private.clock c set attempts_at = now(), attempts_id = s.n, guessing_at = case when s.n - c.attempts_id > 1000 then now() else c.guessing_at end
    from (select coalesce(pg_sequence_last_value('private.attempts_id_seq'), 0) as n) s where c.attempts_at < now() - interval '1 hour';
end;
$function$;

CREATE OR REPLACE FUNCTION private.daily_cleanup()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
     and not exists (select 1 from private.legacy_saved x where x.place_id = p.id) and not exists (select 1 from public.ratings x where x.place_id = p.id) and not exists (select 1 from public.rotation_entries x where x.place_id = p.id)
     and not exists (select 1 from public.meals x where x.place_id = p.id) and not exists (select 1 from public.ticket_uses x where p.id in (x.old_place_id, x.new_place_id));
$function$;

CREATE OR REPLACE FUNCTION private.default_answer_by(p_group uuid, p_starts_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when x.eve > now() then x.eve when p_starts_at - interval '2 hours' > now() then p_starts_at - interval '2 hours' else p_starts_at end
    from (select private.local_time(p_group, private.local_day(p_group, p_starts_at) - 1, '20:00') as eve) x
$function$;

CREATE OR REPLACE FUNCTION private.done_meals(p_group uuid, p_rotation uuid DEFAULT NULL::uuid, p_meal uuid DEFAULT NULL::uuid)
 RETURNS TABLE(meal_id uuid, rotation_id uuid, number integer, started_at timestamp with time zone, day date, host_member_id uuid, score numeric, member_score numeric, card jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id, m.rotation_id, m.number, m.started_at, d.day, m.host_member_id, n.score, n.member_score,
         jsonb_build_object('meal_id', m.id, 'number', m.number, 'round', r.number, 'day', d.day, 'score', n.score, 'member_score', n.member_score,
           'place', jsonb_build_object('id', p.id, 'name', p.name, 'district', p.district, 'city', p.city),
           'host', case when h.id is not null then jsonb_build_object('id', h.id, 'name', coalesce(h.display_name, hp.display_name, 'Jemand'), 'avatar_path', hp.avatar_path) end)
    from public.meals m
    join public.groups g on g.id = m.group_id
    join private.places p on p.id = m.place_id
    left join public.rotations r on r.id = m.rotation_id
    left join public.group_members h on h.id = m.host_member_id
    left join public.profiles hp on hp.id = h.user_id
    left join lateral (
      select round(avg(x.s), 2) as score, round(avg(x.s) filter (where x.role <> 'guest'), 2) as member_score
        from (select private.score(y.food, y.service, y.ambience, y.value, m.weights) as s, gm.role
                from public.ratings y join public.group_members gm on gm.id = y.member_id where y.meal_id = m.id
               offset 0) x) n on true  -- offset 0: Jede Note wird einmal gerechnet statt für jeden Schnitt neu
    cross join lateral (select (m.started_at at time zone g.timezone)::date as day) d
   where m.group_id = p_group and m.status = 'completed' and (p_rotation is null or m.rotation_id = p_rotation) and (p_meal is null or m.id = p_meal)
     and (select private.is_member(p_group))
$function$;

CREATE OR REPLACE FUNCTION private.due_reminder(m meals)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case
    when m.status in ('planned', 'confirmed') and not m.day_reminder_sent and m.reserved_for - interval '3 hours' <= now()
      and not exists (select 1 from public.rotation_entries where id = m.entry_id and state = 'replace') then 'feast_day'
    when m.status in ('planned', 'confirmed') and not m.overdue_reminder_sent and m.reserved_for + interval '24 hours' <= now() then 'feast_overdue'
    when m.status = 'running' and not m.rating_reminder_sent and m.started_at + interval '12 hours' <= now() then 'rating_missing'
    when m.status = 'running' and not m.open_reminder_sent and m.started_at + interval '3 days' <= now() then 'feast_open' end
$function$;

CREATE OR REPLACE FUNCTION private.entry_group(p_entry uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.group_id from public.rotation_entries e join public.rotations r on r.id = e.rotation_id where e.id = p_entry
$function$;

CREATE OR REPLACE FUNCTION private.expire_reports()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep record;
begin
  for v_rep in select r.id, r.entry_id, e.rotation_id from public.entry_reports r join public.rotation_entries e on e.id = r.entry_id
                where r.status = 'open' and r.created_at <= now() - interval '24 hours' loop
    begin
      perform 1 from public.rotations where id = v_rep.rotation_id for update skip locked;
      continue when not found;
      update public.entry_reports set status = 'rejected', resolved_at = now() where id = v_rep.id and status = 'open';
      if found then
        perform private.notify_meal((select id from public.meals where entry_id = v_rep.entry_id), 'vote_result', 'vote_result_expired');
      end if;
    exception when others then
      raise warning 'Abstimmung %: %', v_rep.id, sqlerrm;
    end;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION private.export_user(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_members uuid[] := array(select id from public.group_members where user_id = p_user);
  v_link record;
  v_rows jsonb;
  v jsonb := '{}';
begin
  for v_link in
    select c.conrelid::regclass as tab, format('%s.%s.%s', n.nspname, t.relname, a.attname) as name, a.attname as col, c.confrelid = 'public.group_members'::regclass as by_member
      from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid = c.conrelid join pg_catalog.pg_namespace n on n.oid = t.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname in ('public', 'private')
       and c.confrelid in ('public.group_members'::regclass, 'public.profiles'::regclass, 'auth.users'::regclass)
       and a.attname <> 'actor_id'  -- wer etwas ausgelöst hat, steht im Postfach der anderen
     order by name
  loop
    execute format('select jsonb_agg(to_jsonb(x)) from %s x where %I = any ($1)', v_link.tab, v_link.col)
      into v_rows using case when v_link.by_member then v_members else array[p_user] end;
    if v_rows is not null then
      v := v || jsonb_build_object(v_link.name, v_rows);
    end if;
  end loop;
  v := v || coalesce((select jsonb_build_object('auth.users', jsonb_build_array(jsonb_object_agg(key, value))) from auth.users u, jsonb_each(to_jsonb(u))
    where u.id = p_user and key in ('id', 'email', 'phone', 'created_at', 'last_sign_in_at', 'raw_user_meta_data') having count(*) > 0), '{}');
  return v || coalesce((select jsonb_build_object('storage.objects', jsonb_agg(o.bucket_id || '/' || o.name order by o.name))
    from storage.objects o where o.owner_id = p_user::text having count(*) > 0), '{}');
end $function$;

CREATE OR REPLACE FUNCTION private.fail(p_key text, p_text text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception using errcode = 'P0001', message = private.fill(p_text, p_data), hint = p_key, detail = p_data::text;
end;
$function$;

CREATE OR REPLACE FUNCTION private.fill(p_text text, p_params jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(string_agg(coalesce(x.found[1], p_params ->> x.found[2], '{' || x.found[2] || '}'), '' order by x.n), '')
    from regexp_matches(p_text, '([^{]+)|\{(\w+)\}', 'g') with ordinality as x (found, n)
$function$;

CREATE OR REPLACE FUNCTION private.function_url(p_name text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret || '/functions/v1/' || p_name from vault.decrypted_secrets where name = 'project_url'
$function$;

CREATE OR REPLACE FUNCTION private.group_is_full(p_group uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform pg_advisory_xact_lock(hashtextextended('group:' || p_group, 0));
  return (select count(*) from public.group_members where group_id = p_group and status = 'active' and role <> 'guest') >= 50;
end;
$function$;

CREATE OR REPLACE FUNCTION private.group_state(p_group uuid, OUT phase text, OUT due_at timestamp with time zone, OUT my_part text, OUT rotation_id uuid, OUT date_id uuid, OUT meal_id uuid)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_mode text := (select scheduling from public.groups where id = p_group and private.is_member(p_group));
  v_me uuid := private.member_id(p_group);
  v_r public.rotations;
  v_m public.meals;
  v_d public.meal_dates;
  v_lot text;
begin
  if v_mode is null then
    return;
  end if;
  select * into v_r from public.rotations r where r.group_id = p_group order by r.number desc limit 1;
  rotation_id := v_r.id;
  if v_r.id is null or v_r.status = 'finished' then
    phase := case when v_r.id is null then 'new' else 'round_done' end;
    return;
  end if;

  -- Ein ausgelostes Festmahl geht vor, auch in einer Pause: Der Tisch und die Bewertung warten nicht
  select * into v_m from public.meals m where m.rotation_id = v_r.id and m.status in ('planned', 'confirmed', 'running');
  if v_m.id is not null then
    meal_id := v_m.id;
    select d.id into date_id from public.meal_dates d where d.meal_id = v_m.id and d.status = 'drawn';
    if v_m.status = 'running' then
      phase := 'running';
      my_part := case when exists (select 1 from public.ratings x where x.meal_id = v_m.id and x.member_id = v_me) then 'rated'
                      when exists (select 1 from public.meal_participants x where x.meal_id = v_m.id and x.member_id = v_me) then 'rate' end;
      return;
    end if;
    due_at := v_m.reserved_for;
    phase := case when exists (select 1 from public.rotation_entries e where e.id = v_m.entry_id and e.state = 'replace') then 'replace'
                  when v_m.status = 'planned' then 'drawn'
                  when private.local_day(p_group, v_m.reserved_for) <= private.local_day(p_group) then 'feast_day'
                  else 'table' end;
    my_part := case when v_m.host_member_id = v_me then 'my_turn' end;
    return;
  end if;

  -- Ist die Frist um und die Uhr hat noch nicht getickt, gilt schon, was sie gleich tut
  if v_r.paused_at is not null or v_r.status = 'collecting' and v_r.submit_until <= now()
     and not exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.state = 'pot') then
    phase := 'paused';
    due_at := v_r.paused_until;
    return;
  end if;
  my_part := case when exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = v_me and e.state <> 'dropped')
                  then 'lot_in' else 'lot_missing' end;
  select * into v_d from public.meal_dates d where d.rotation_id = v_r.id and d.status = 'open' and d.starts_at > now();
  date_id := v_d.id;
  if v_r.status = 'collecting' and v_r.submit_until > now() then
    phase := 'collecting';
    due_at := v_r.submit_until;
  elsif v_mode = 'spontaneous' then
    phase := 'ready';
  elsif v_d.answer_by > now() and exists (
    select 1 from public.group_members m where m.group_id = p_group and m.status = 'active' and m.role <> 'guest' and m.user_id is not null
       and not exists (select 1 from public.meal_date_answers a where a.date_id = v_d.id and a.member_id = m.id)) then
    phase := 'date_vote';
    due_at := v_d.answer_by;
    if not exists (select 1 from public.meal_date_answers a where a.date_id = v_d.id and a.member_id = v_me) then
      my_part := 'answer_date';
    end if;
  elsif exists (
    select 1 from public.rotation_entries e join public.group_members m on m.id = e.member_id and m.status = 'active'
      join public.meal_date_answers a on a.member_id = m.id and a.date_id = v_d.id and a.available and a.answered_at <= v_d.answer_by
     where e.rotation_id = v_r.id and e.state = 'pot') then
    phase := 'ready';
  else
    phase := 'date_needed';  -- kein Termin, oder niemand mit Los kann an dem Tag
  end if;
end $function$;

CREATE OR REPLACE FUNCTION private.guest_state(p_link private.guest_links)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when p_link.id is null then 'unknown'
    when exists (select 1 from public.ratings where meal_id = p_link.meal_id and member_id = p_link.guest_member_id) then 'used'
    when (select status from public.meals where id = p_link.meal_id) <> 'running' then 'closed'
    when p_link.expires_at <= now() then 'expired'
    else 'ok' end
$function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.handle_profile_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  for v_id in select id from public.group_members where user_id = old.id loop
    perform private.retire_member(v_id);
  end loop;
  -- Auch frühere (schon verlassene) Mitgliedschaften verlieren den Bezug zum Konto
  update public.group_members set user_id = null, display_name = 'Gelöschter User'
   where user_id = old.id;
  -- Sonderfestmahle gehören nur dem Konto und gehen mit.
  delete from public.ratings where user_id = old.id and meal_id is null;
  update storage.objects set owner = null, owner_id = null where owner_id = old.id::text;
  delete from auth.audit_log_entries where payload ->> 'actor_id' = old.id::text;
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION private.in_too_many_groups()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform pg_advisory_xact_lock(hashtextextended('account:' || auth.uid(), 0));
  return (select count(*) from public.group_members where user_id = auth.uid()) >= 20;
end;
$function$;

CREATE OR REPLACE FUNCTION private.invite_open(p_invite group_invites)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select p_invite.revoked_at is null and p_invite.expires_at > now() and (p_invite.max_uses is null or p_invite.use_count < p_invite.max_uses)
$function$;

CREATE OR REPLACE FUNCTION private.is_admin(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid())
       and m.role = 'admin' and m.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.is_friend(p_user uuid, p_any boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.friendships f
     where f.user_a = least(p_user, (select auth.uid())) and f.user_b = greatest(p_user, (select auth.uid()))
       and (p_any or f.status = 'accepted')
  )
$function$;

CREATE OR REPLACE FUNCTION private.is_member(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.let_app_read(p_table regclass)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  execute format('revoke select on %s from authenticated', p_table);
  execute (select format('grant select (%s) on %s to authenticated', string_agg(quote_ident(attname), ', ' order by attnum), p_table)
             from pg_catalog.pg_attribute where attrelid = p_table and attnum > 0 and not attisdropped);
end;
$function$;

CREATE OR REPLACE FUNCTION private.local_day(p_group uuid, p_at timestamp with time zone DEFAULT now())
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (p_at at time zone timezone)::date from public.groups where id = p_group
$function$;

CREATE OR REPLACE FUNCTION private.local_time(p_group uuid, p_day date, p_time time without time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (p_day + p_time) at time zone timezone from public.groups where id = p_group
$function$;

CREATE OR REPLACE FUNCTION private.lock_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform 1 from public.rotations where group_id = p_group and status <> 'finished' for update;
  perform 1 from public.group_members where group_id = p_group and role = 'admin' order by id for update;
end;
$function$;

CREATE OR REPLACE FUNCTION private.lock_meal(p_meal uuid)
 RETURNS meals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = (select rotation_id from public.meals where id = p_meal) for update;
  select * into v_meal from public.meals where id = p_meal for update;
  if v_meal.id is null then
    perform private.fail('feast_not_found', 'Dieses Festmahl gibt es nicht.');
  end if;
  return v_meal;
end;
$function$;

CREATE OR REPLACE FUNCTION private.lock_my_rating(p_rating uuid)
 RETURNS ratings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rating public.ratings;
begin
  perform private.lock_meal(meal_id) from public.ratings where id = p_rating and user_id = auth.uid() and meal_id is not null;
  select * into v_rating from public.ratings where id = p_rating and user_id = auth.uid() for update;
  if v_rating.id is null then
    perform private.fail('not_your_rating', 'Das geht nur bei deiner eigenen Bewertung.');
  end if;
  return v_rating;
end;
$function$;

CREATE OR REPLACE FUNCTION private.lock_report(p_report uuid)
 RETURNS entry_reports
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports;
begin
  perform 1 from public.rotations where id = (select e.rotation_id from public.entry_reports r
    join public.rotation_entries e on e.id = r.entry_id where r.id = p_report) for update;
  select * into v_rep from public.entry_reports where id = p_report;
  if v_rep.id is null then
    perform private.fail('report_not_found', 'Diese Meldung gibt es nicht.');
  end if;
  return v_rep;
end;
$function$;

CREATE OR REPLACE FUNCTION private.may_listen(p_topic text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when p_topic = 'user:' || auth.uid() then true
              when p_topic ~ '^group:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then private.is_member(substr(p_topic, 7)::uuid)
              else false end
$function$;

CREATE OR REPLACE FUNCTION private.meal_group(p_meal uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select group_id from public.meals where id = p_meal
$function$;

CREATE OR REPLACE FUNCTION private.member_id(p_group uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id from public.group_members m
   where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status <> 'left'
$function$;

CREATE OR REPLACE FUNCTION private.member_name(p_member uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(m.display_name, p.display_name, 'Jemand')
    from public.group_members m left join public.profiles p on p.id = m.user_id
   where m.id = p_member
$function$;

CREATE OR REPLACE FUNCTION private.my_active_member(p_group uuid)
 RETURNS group_members
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members
   where group_id = p_group and user_id = auth.uid() and status = 'active';
  if v_m.id is null then
    perform private.fail('not_in_group', 'Du bist nicht in dieser Gruppe.');
  end if;
  return v_m;
end;
$function$;

CREATE OR REPLACE FUNCTION private.my_friend_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when user_a = auth.uid() then user_b else user_a end from public.friendships
   where status = 'accepted' and (user_a = auth.uid() or user_b = auth.uid())
$function$;

CREATE OR REPLACE FUNCTION private.my_places()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with mine as (select id, group_id from public.group_members where user_id = auth.uid() and status <> 'left')
  select place_id from private.place_owners where user_id = auth.uid()
  union all select place_id from public.saved_places where user_id = auth.uid()
  union all select place_id from public.ratings where user_id = auth.uid()
  union all select e.place_id from public.rotation_entries e join mine on mine.id = e.member_id
  union all select p.id from public.ticket_uses u join mine on mine.id = u.member_id
      cross join lateral (values (u.old_place_id), (u.new_place_id)) p (id) where p.id is not null
  union all select m.place_id from public.meals m join mine on mine.group_id = m.group_id
  union all select place_id from private.seen_posts where viewer_id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION private.new_guest(p_meal meals, p_name text, p_by uuid)
 RETURNS private.guest_links
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := btrim(p_name);
  v_until timestamptz := private.local_time(p_meal.group_id, private.local_day(p_meal.group_id) + 1, '12:00');
  v_guest uuid;
  v_link private.guest_links;
begin
  if (char_length(v_name) between 1 and 20) is not true then
    perform private.fail('guest_name_invalid', 'Gib dem Gast einen Namen mit höchstens {max} Zeichen.', '{"max": 20}');
  end if;
  select l.* into v_link from private.guest_links l join public.group_members m on m.id = l.guest_member_id
   where l.meal_id = p_meal.id and lower(m.display_name) = lower(v_name);
  if v_link.id is not null then
    if private.guest_state(v_link) <> 'expired' then
      perform private.fail('guest_name_taken', 'Es ist schon ein Gast namens {name} dabei.', jsonb_build_object('name', v_name));
    end if;
    update private.guest_links set code = private.random_code(), created_by = p_by, expires_at = v_until where id = v_link.id returning * into v_link;
    return v_link;
  end if;
  insert into public.group_members (group_id, display_name, role) values (p_meal.group_id, v_name, 'guest') returning id into v_guest;
  insert into public.meal_participants (meal_id, member_id) values (p_meal.id, v_guest);
  insert into private.guest_links (meal_id, guest_member_id, created_by, expires_at) values (p_meal.id, v_guest, p_by, v_until) returning * into v_link;
  return v_link;
end;
$function$;

CREATE OR REPLACE FUNCTION private.notify(p_group uuid, p_event text, p_params jsonb DEFAULT '{}'::jsonb, p_data jsonb DEFAULT '{}'::jsonb, p_members uuid[] DEFAULT NULL::uuid[], p_exclude uuid DEFAULT NULL::uuid, p_text text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.notify_meal(p_meal uuid, p_event text, p_text text DEFAULT NULL::text, p_exclude uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.notify(m.group_id, p_event, jsonb_build_object('time', m.reserved_for,
      'place', (select name from private.places where id = m.place_id)), jsonb_build_object('meal_id', m.id),
      p_exclude => p_exclude, p_text => p_text, p_actor => m.host_member_id)
    from public.meals m where m.id = p_meal
$function$;

CREATE OR REPLACE FUNCTION private.notify_user(p_user uuid, p_group uuid, p_event text, p_params jsonb DEFAULT '{}'::jsonb, p_data jsonb DEFAULT '{}'::jsonb, p_text text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    insert into private.push_queue (notification_id, expires_at, due_at)
    values (v_note, least(now() + interval '1 day', case when v_time > now() then v_time end), now() + v_event.push_delay);
    if v_event.push_delay = interval '0' then  -- sonst holt ihn die Uhr
      perform private.push_now();
    end if;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_group uuid;
begin
  if v_new - tg_argv = v_old - tg_argv then
    return null;
  end if;
  if tg_table_name in ('notifications', 'friendships', 'group_members') then
    perform private.signal('user:' || u) from (select distinct x.r ->> k as u from (values (v_new), (v_old)) x (r), unnest(array['user_id', 'user_a', 'user_b']) k) y where u is not null;
  end if;
  v_group := case tg_table_name
    when 'groups' then v_row ->> 'id'
    when 'group_members' then v_row ->> 'group_id'
    when 'rotations' then v_row ->> 'group_id'
    when 'meals' then v_row ->> 'group_id'
    when 'rotation_entries' then private.rotation_group((v_row ->> 'rotation_id')::uuid)::text
    when 'meal_dates' then private.rotation_group((v_row ->> 'rotation_id')::uuid)::text
    when 'meal_date_answers' then private.rotation_group((select rotation_id from public.meal_dates where id = (v_row ->> 'date_id')::uuid))::text
    when 'entry_reports' then private.entry_group((v_row ->> 'entry_id')::uuid)::text
    when 'entry_report_votes' then private.entry_group((select entry_id from public.entry_reports where id = (v_row ->> 'report_id')::uuid))::text
    when 'ratings' then private.meal_group((v_row ->> 'meal_id')::uuid)::text
    when 'photos' then private.meal_group((v_row ->> 'meal_id')::uuid)::text
  end;
  -- Ein neues Festmahl ist eine Auslosung. Das Los, das dabei aufgeht, kommt kurz davor und hat kein eigenes Signal.
  if v_group is not null and not (tg_table_name = 'rotation_entries' and v_row ->> 'state' = 'drawn') then
    perform private.signal('group:' || v_group, case when tg_table_name = 'meals' and tg_op = 'INSERT' then (v_row ->> 'id')::uuid end);
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION private.on_friendship()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_asked uuid := case when new.user_a = new.requested_by then new.user_b else new.user_a end;
begin
  if tg_op = 'INSERT' then
    perform private.notify_user(v_asked, null, 'friend_request',
      jsonb_build_object('name', (select display_name from public.profiles where id = new.requested_by)),
      jsonb_build_object('user_id', new.requested_by), p_actor => new.requested_by);
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform private.notify_user(new.requested_by, null, 'friend_accepted',
      jsonb_build_object('name', (select display_name from public.profiles where id = v_asked)),
      jsonb_build_object('user_id', v_asked), p_actor => v_asked);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_friendship_end()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notifications where event in ('friend_request', 'friend_accepted', 'friend_post')
     and (user_id, actor_id) in ((old.user_a, old.user_b), (old.user_b, old.user_a));
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_meal_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_params jsonb := jsonb_build_object('time', new.reserved_for,
                                       'place', (select name from private.places where id = new.place_id));
  v_data jsonb := jsonb_build_object('meal_id', new.id);
begin
  if tg_op = 'INSERT' then
    if new.entry_id is null then
      return new;
    end if;
    perform private.notify(new.group_id, 'drawn', v_params, v_data, p_members => array[new.host_member_id], p_text => 'drawn_you', p_actor => new.host_member_id);
    perform private.notify(new.group_id, 'drawn', v_params, v_data, p_exclude => new.host_member_id, p_actor => new.host_member_id);
  elsif new.status is distinct from old.status then
    if new.status = 'running' then
      perform private.notify(new.group_id, 'feast_started', v_params, v_data,
        p_members => array(select member_id from public.meal_participants where meal_id = new.id));
    elsif new.status = 'completed' then
      v_params := v_params || jsonb_build_object('score', (select round(avg(private.score(food, service, ambience, value, new.weights)), 1)::text
        from public.ratings where meal_id = new.id));
      perform private.notify(new.group_id, 'feast_closed', v_params, v_data);
    elsif new.status = 'cancelled' then
      perform private.notify(new.group_id, 'meal_cancelled', v_params,
        v_data, p_exclude => new.cancelled_by, p_text => 'meal_cancelled_' || new.cancel_reason,
        p_actor => case when new.cancel_reason = 'admin' then new.cancelled_by else new.host_member_id end);
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_meal_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'open' then  -- den Termin zu einem spontanen Festmahl nennt schon confirm_meal
    perform private.notify(private.rotation_group(new.rotation_id), 'date_set', jsonb_build_object('time', new.starts_at),
      jsonb_build_object('date_id', new.id, 'rotation_id', new.rotation_id), p_exclude => new.created_by);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_post_hidden()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notifications where actor_id = old.author_id and event = 'friend_post' and data ->> 'post_id' = old.id::text;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_e public.rotation_entries := (select e from public.rotation_entries e where e.id = new.entry_id);
begin
  if new.kind = 'veto' then
    perform private.notify(private.rotation_group(v_e.rotation_id), 'veto_started',
      jsonb_build_object('place', (select name from private.places where id = v_e.place_id)),
      jsonb_build_object('report_id', new.id), p_exclude => new.reported_by, p_actor => new.reported_by);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_rotation_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := private.member_id(new.group_id);  -- leer, wenn die Uhr es war
  v_params jsonb := jsonb_build_object('number', new.number, 'time', new.submit_until);
  v_data jsonb := jsonb_build_object('rotation_id', new.id);
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.group_id, 'round_started', v_params, v_data, p_exclude => new.created_by);
  elsif new.status <> old.status then
    if new.status = 'running' then
      perform private.notify(new.group_id, 'pot_closed', '{}', v_data);
    end if;
  elsif old.paused_at is null and new.pause_reason = 'empty_pot' then
    perform private.notify(new.group_id, 'pot_empty', v_params, v_data, p_members => private.admins(new.group_id));
  elsif old.paused_at is null and new.paused_at is not null then
    perform private.notify(new.group_id, 'round_paused', v_params || jsonb_build_object('time', new.paused_until), v_data,
      p_exclude => v_me, p_text => case when new.paused_until is not null then 'round_paused_until' end);
  elsif old.paused_at is not null and new.paused_at is null then
    perform private.notify(new.group_id, 'round_resumed', v_params, v_data, p_exclude => v_me,
      p_text => case when new.status = 'running' then 'round_resumed_closed' end);
  elsif new.paused_at is null and new.submit_until <> old.submit_until then
    perform private.notify(new.group_id, 'deadline_changed', v_params, v_data, p_exclude => v_me);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.on_rules_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_by uuid := private.member_id(new.id);
begin
  perform private.apply_rules(old, new);
  if (new.min_participants, new.tickets_per_rotation, new.default_deadline_days, new.default_deadline_time,
      new.reminder_offsets, new.weight_food, new.weight_service, new.weight_ambience, new.weight_value, new.scheduling)
     is distinct from
     (old.min_participants, old.tickets_per_rotation, old.default_deadline_days, old.default_deadline_time,
      old.reminder_offsets, old.weight_food, old.weight_service, old.weight_ambience, old.weight_value, old.scheduling) then
    perform private.notify(new.id, 'rules', '{"name": "Ein Admin"}',
      p_exclude => v_by, p_actor => v_by);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.person(p_member uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', m.id, 'name', coalesce(m.display_name, p.display_name, 'Jemand'), 'avatar_path', p.avatar_path)
    from public.group_members m left join public.profiles p on p.id = m.user_id where m.id = p_member
$function$;

CREATE OR REPLACE FUNCTION private.photo_cards(p_meal uuid, p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.path, 'thumb_path', x.thumb_path, 'course', x.course,
                                               'by', private.person(x.member_id), 'mine', x.user_id is not distinct from auth.uid()) order by x.created_at, x.id), '[]')
    from (select * from public.photos where meal_id = p_meal order by created_at, id limit p_limit) x
$function$;

CREATE OR REPLACE FUNCTION private.photo_id(p_folder text, p_path text, p_thumb_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_id text := substring(p_path from '^' || p_folder || '/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(?:jpg|webp)$');
begin
  if (p_thumb_path ~ ('^' || p_folder || '/' || v_id || '_t\.(jpg|webp)$')) is not true then
    perform private.fail('photo_path_invalid', 'Das Foto liegt am falschen Speicherort.');
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.place_card(p_place uuid, p_contact boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', id, 'name', name, 'district', district, 'city', city)
      || case when p_contact then jsonb_build_object('address', address, 'country', country, 'lat', lat, 'lng', lng,
                'phone', phone, 'website', website, 'opening_hours', opening_hours) else '{}' end
    from private.places where id = p_place
$function$;

CREATE OR REPLACE FUNCTION private.post_notice(p_post uuid, OUT key text, OUT params jsonb)
 RETURNS record
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when p.content = 'plea' then 'friend_post_plea' else 'friend_post' end,
         jsonb_build_object('name', a.display_name, 'place', pl.name,
           'score', round(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}')), 1)::text)
    from public.posts p
    join public.profiles a on a.id = p.author_id
    join public.ratings r on r.id = p.rating_id
    join private.places pl on pl.id = r.place_id
    left join public.meals m on m.id = r.meal_id
   where p.id = p_post
$function$;

CREATE OR REPLACE FUNCTION private.push_now(p_body jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.push_secret()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'
$function$;

CREATE OR REPLACE FUNCTION private.random_code()
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(x.bytes, i) & 31), 1), '')
    from (select extensions.gen_random_bytes(8) as bytes) x, generate_series(0, 7) i
$function$;

CREATE OR REPLACE FUNCTION private.refresh_rotation(p_rotation uuid)
 RETURNS rotations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations;
begin
  select * into v_r from public.rotations where id = p_rotation for update;
  if v_r.id is null then
    perform private.fail('round_not_found', 'Diese Runde gibt es nicht.');
  end if;

  if v_r.status = 'collecting' and v_r.paused_at is null and v_r.submit_until <= now() then
    if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'pot') then
      update public.rotations set status = 'running', started_at = now()
       where id = v_r.id returning * into v_r;
    else
      -- Leerer Topf: Es geht weiter, sobald ein Admin eine neue Frist festlegt
      update public.rotations set paused_at = now(), pause_reason = 'empty_pot'
       where id = v_r.id returning * into v_r;
    end if;
  end if;

  if v_r.status = 'running'
     and not exists (select 1 from public.rotation_entries e
                      where e.rotation_id = v_r.id and e.state in ('pot', 'drawn', 'replace'))
     and not exists (select 1 from public.meals m
                      where m.rotation_id = v_r.id and m.status in ('planned', 'confirmed', 'running')) then
    update public.rotations set status = 'finished', finished_at = now(), paused_at = null, paused_until = null, pause_reason = null
     where id = v_r.id returning * into v_r;
    update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  end if;
  return v_r;
end;
$function$;

CREATE OR REPLACE FUNCTION private.refuse_taken()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.state <> 'dropped' and exists (select 1 from public.rotation_entries
              where rotation_id = new.rotation_id and place_id = new.place_id and id <> new.id and state <> 'dropped') then
    perform private.fail('place_taken', 'Dieses Restaurant hat in dieser Runde schon jemand vorgeschlagen.');
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.render(p_key text, p_locale text, p_params jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(title text, body text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.fill(t.title, p.params), private.fill(t.body, p.params)
    from (select * from private.texts where key = p_key and locale in (p_locale, 'de') order by locale = 'de' limit 1) t,
         lateral (select p_params || jsonb_build_object('time',
                    private.when_text((p_params ->> 'time')::timestamptz, p_params ->> 'tz', t.locale), 'score', case when t.locale = 'de' then replace(p_params ->> 'score', '.', ',') else p_params ->> 'score' end) as params) p
$function$;

CREATE OR REPLACE FUNCTION private.require_setup()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.resolve_report(p_report uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports := (select r from public.entry_reports r where r.id = p_report);
  v_meal public.meals := (select m from public.meals m where m.entry_id = v_rep.entry_id);
  v_active integer;
  v_yes integer;
  v_no integer;
  -- Wer mit der eigenen Stimme entscheidet, sieht das Ergebnis schon. Wer jemanden entfernt, noch nicht.
  v_voter uuid := (select member_id from public.entry_report_votes where report_id = p_report and member_id = private.member_id(v_meal.group_id));
begin
  select count(*), count(*) filter (where v.approve), count(*) filter (where not v.approve) into v_active, v_yes, v_no
    from public.group_members m left join public.entry_report_votes v on v.report_id = p_report and v.member_id = m.id
   where m.group_id = v_meal.group_id and m.status = 'active' and m.role <> 'guest' and m.user_id is not null;
  if v_rep.kind = 'veto' and v_yes * 2 <= v_active then
    if v_no * 2 >= v_active then
      update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
      perform private.notify_meal(v_meal.id, 'vote_result', 'vote_result_rejected', v_voter);
    end if;
    return;
  end if;
  -- Was die ausgeloste Person meldet, gilt sofort
  update public.entry_reports set status = 'accepted', resolved_at = now() where id = p_report;
  if v_rep.kind = 'no_table' then
    perform private.cancel_drawn(v_meal.id, 'no_table', 'pot', v_rep.reported_by);
    return;
  end if;
  -- Festmahl, Termin und ausgeloste Person bleiben. Das Los wartet auf ein neues Restaurant, und der Tisch ist wieder offen.
  update public.rotation_entries set state = 'replace', updated_at = now() where id = v_rep.entry_id;
  update public.meals set status = 'planned', confirmed_at = null where id = v_meal.id;
  if v_rep.kind = 'veto' then
    perform private.notify_meal(v_meal.id, 'vote_result', 'vote_result_accepted', v_voter);
  else
    perform private.notify_meal(v_meal.id, 'place_closed', p_exclude => v_rep.reported_by);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.resume(p_rotation uuid, p_submit_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.rotations r
     set submit_until = x.until, reminders_sent = private.still_sent(r.reminders_sent, x.until),
         paused_at = null, paused_until = null, pause_reason = null
    from (select id, case when status = 'collecting'
                       then coalesce(p_submit_until, submit_until + (least(now(), paused_until) - paused_at)) else submit_until end as until
            from public.rotations where id = p_rotation) x
   where r.id = x.id
$function$;

CREATE OR REPLACE FUNCTION private.retire_member(p_member uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
  v_new uuid;
begin
  perform private.lock_group((select group_id from public.group_members where id = p_member));
  select * into v_m from public.group_members where id = p_member for update;
  if v_m.id is null or v_m.status = 'left' then
    return;
  end if;
  update public.group_members
     set user_id = null, display_name = 'Gelöschter User', status = 'left', left_at = now(),
         role = case when role = 'guest' then 'guest' else 'member' end
   where id = v_m.id;
  -- Ausgelost, aber noch nicht gestartet: Es wird neu ausgelost
  perform private.cancel_drawn(id, 'host_left', 'dropped') from public.meals
   where host_member_id = v_m.id and status in ('planned', 'confirmed');
  -- Offene Vorschläge im Topf fliegen raus
  update public.rotation_entries e set state = 'dropped', updated_at = now()
    from public.rotations r
   where e.rotation_id = r.id and r.status <> 'finished'
     and e.member_id = v_m.id and e.state in ('pot', 'replace');
  -- Vielleicht fehlte nur noch diese Person: beim Bewerten oder für die Mehrheit
  perform private.complete_meal_if_all_rated(m.id) from public.meals m join public.meal_participants p on p.meal_id = m.id
   where p.member_id = v_m.id and m.status = 'running';
  perform private.resolve_report(r.id) from public.entry_reports r
   where r.status = 'open' and private.entry_group(r.entry_id) = v_m.group_id;
  perform private.refresh_rotation(r.id) from public.rotations r
   where r.group_id = v_m.group_id and r.status = 'running';
  -- Letzter Admin weg: das am längsten aktive Mitglied mit Konto wird Admin
  if v_m.role = 'admin' and not exists (
    select 1 from public.group_members
     where group_id = v_m.group_id and role = 'admin' and status <> 'left') then
    update public.group_members set role = 'admin'
     where id = (select id from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role = 'member'
                    and user_id is not null
                  order by (status = 'active') desc, joined_at limit 1)
    returning id into v_new;
    if v_new is not null then
      perform private.notify(v_m.group_id, 'role', p_members => array[v_new]);
      perform private.notify(v_m.group_id, 'role', p_exclude => v_new, p_actor => v_new, p_text => 'role_admin');
    end if;
  end if;
  -- Allein in der Gruppe: Gruppe geht mit (Mitglieder ohne Konto aus dem Import zählen mit)
  if not exists (select 1 from public.group_members
                  where group_id = v_m.group_id and status <> 'left' and role <> 'guest') then
    delete from public.groups where id = v_m.group_id;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION private.revoke_invites(p_group uuid, p_personal boolean)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.group_invites i set revoked_at = now()
   where i.group_id = p_group and (i.claims_member_id is not null) = p_personal and private.invite_open(i)
$function$;

CREATE OR REPLACE FUNCTION private.rotation_group(p_rotation uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select group_id from public.rotations where id = p_rotation
$function$;

CREATE OR REPLACE FUNCTION private.save_post(p_rating ratings, p_content text, p_look text, p_photo uuid, p_only_me boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_old public.posts;
  v_id uuid;
begin
  select * into v_old from public.posts where rating_id = p_rating.id;
  p_content := coalesce(p_content, v_old.content, 'rating');
  p_look := coalesce(p_look, case when v_old.look <> 'photo' or p_photo is not null then v_old.look end, 'green');
  if p_content not in ('rating', 'detail', 'plea')
     or p_content = 'plea' and not exists (select 1 from public.meals where id = p_rating.meal_id and host_member_id = p_rating.member_id and entry_id is not null) then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "content"}');
  end if;
  perform 1 from public.photos where id = p_photo and user_id = p_rating.user_id and (meal_id = p_rating.meal_id or rating_id = p_rating.id) for key share;
  if p_photo is not null and not found then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "photo"}');
  end if;
  if p_look not in ('green', 'dark', 'copper', 'gingham', 'photo') or p_look = 'photo' and p_photo is null then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "look"}');
  end if;
  insert into public.posts as p (author_id, rating_id, content, look, photo_id, only_me)
  values (p_rating.user_id, p_rating.id, p_content, p_look, p_photo, p_only_me)
  on conflict (rating_id) do update
     set content = excluded.content, look = excluded.look, photo_id = excluded.photo_id, only_me = excluded.only_me,
         shared_at = case when p.only_me and not excluded.only_me then now() else p.shared_at end
  returning id into v_id;
  if v_old.id is null or v_old.only_me then
    perform private.announce_post(v_id);
  else
    update public.notifications n set title = t.title, body = t.body
      from private.post_notice(v_id) x, public.profile_private u, lateral private.render(x.key, u.locale, x.params) t
     where n.actor_id = p_rating.user_id and n.event = 'friend_post' and n.data ->> 'post_id' = v_id::text and u.user_id = n.user_id;
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.score(p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_weights smallint[])
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
  select (p_food * p_weights[1] + p_service * p_weights[2] + p_ambience * p_weights[3] + p_value * p_weights[4])
         / (p_weights[1] + p_weights[2] + p_weights[3] + p_weights[4])
$function$;

CREATE OR REPLACE FUNCTION private.shares_group(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members a
      join public.group_members b on b.group_id = a.group_id
     where a.user_id = (select auth.uid()) and a.status <> 'left'
       and b.user_id = p_user and b.status <> 'left'
  )
$function$;

CREATE OR REPLACE FUNCTION private.signal(p_topic text, p_meal uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sent text := coalesce(current_setting('app.signals', true), '');
begin
  if p_topic is null or position(p_topic in v_sent) > 0 then
    return;
  end if;
  perform set_config('app.signals', v_sent || ' ' || p_topic, true);
  perform realtime.send(case when p_meal is null then '{}' else jsonb_build_object('meal_id', p_meal) end, case when p_meal is null then 'changed' else 'drawn' end, p_topic, true);
end $function$;

CREATE OR REPLACE FUNCTION private.still_sent(p_sent interval[], p_until timestamp with time zone)
 RETURNS interval[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select array(select o from unnest(p_sent) o where p_until - o <= now())
$function$;

CREATE OR REPLACE FUNCTION private.tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_r public.rotations;
  v_off interval;
  v_due interval[];
  v_days integer;
  v_meal public.meals;
  v_rotation uuid;
  v_event text;
begin
  -- Das Ende der Pause ist erreicht
  for v_id in select id from public.rotations where paused_until <= now() loop
    begin
      perform 1 from public.rotations where id = v_id and paused_until <= now() for update skip locked;
      if found then
        perform private.resume(v_id);
      end if;
    exception when others then
      raise warning 'Pause beenden, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Frist vorbei: Der Topf schließt
  for v_id in select id from public.rotations where status = 'collecting' and paused_at is null and submit_until <= now() loop
    begin
      perform 1 from public.rotations where id = v_id for update skip locked;
      if found then
        perform private.refresh_rotation(v_id);
      end if;
    exception when others then
      raise warning 'Topf schließen, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Erinnerungen vor der Frist an alle, von denen kein Los im Topf ist. Nur die gerade fällige
  -- wird verschickt; ältere (z. B. bei kurzer Frist) werden still als erledigt markiert.
  for v_id in select id from public.rotations where status = 'collecting' and paused_at is null and submit_until > now() loop
    begin
      select * into v_r from public.rotations
       where id = v_id and status = 'collecting' and paused_at is null and submit_until > now() for update skip locked;
      select array_agg(o order by o desc) into v_due
        from unnest((select reminder_offsets from public.groups where id = v_r.group_id)) o
       where v_r.submit_until - o <= now() and not (o = any (v_r.reminders_sent));
      if v_due is not null then
        update public.rotations set reminders_sent = reminders_sent || v_due where id = v_r.id;
        v_off := v_due[array_length(v_due, 1)];
        -- „Morgen“ sagt der Kalender der Gruppe, nicht 24 Stunden: Bei der Zeitumstellung ist das nicht dasselbe
        v_days := case when v_off >= interval '1 day'
          then private.local_day(v_r.group_id, v_r.submit_until) - private.local_day(v_r.group_id) else 0 end;
        if v_r.submit_until - v_off > now() - interval '15 minutes' then
          perform private.notify(v_r.group_id, 'deadline_reminder',
            jsonb_build_object('time', v_r.submit_until, 'n', case when v_days > 0 then v_days
              else trunc(extract(epoch from v_off) / case when v_off >= interval '2 hours' then 3600 else 60 end) end),
            jsonb_build_object('rotation_id', v_r.id),
            p_members => array(select m.id from public.group_members m
                   where m.group_id = v_r.group_id and m.role <> 'guest'
                     and not exists (select 1 from public.rotation_entries e
                                      where e.rotation_id = v_r.id and e.member_id = m.id and e.state <> 'dropped')),
            p_text => 'deadline_reminder_' || case when v_days > 1 then 'days' when v_days = 1 then 'day'
              when v_off >= interval '2 hours' then 'hours' when v_off >= interval '1 hour' then 'hour' else 'minutes' end);
        end if;
      end if;
    exception when others then
      raise warning 'Erinnerung an die Frist, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Termin verstrichen, ohne dass ausgelost wurde
  for v_id in select r.id from public.meal_dates d join public.rotations r on r.id = d.rotation_id
               where d.status = 'open' and d.starts_at <= now() and r.paused_at is null loop
    begin
      select * into v_r from public.rotations where id = v_id and paused_at is null for update skip locked;
      update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open' and starts_at <= now();
      if found then
        perform private.notify(v_r.group_id, 'date_passed', '{}', jsonb_build_object('rotation_id', v_r.id),
          p_members => private.admins(v_r.group_id));
      end if;
    exception when others then
      raise warning 'Verstrichener Termin, Runde %: %', v_id, sqlerrm;
    end;
  end loop;

  -- Hinweise zu einem Festmahl, jeder nur einmal
  for v_id in select m.id from public.meals m
               where m.status in ('planned', 'confirmed', 'running') and private.due_reminder(m) is not null loop
    begin
      select rotation_id into v_rotation from public.meals where id = v_id;
      perform 1 from public.rotations where id = v_rotation for update skip locked;
      continue when v_rotation is not null and not found;
      select * into v_meal from public.meals where id = v_id for update skip locked;
      v_event := private.due_reminder(v_meal);
      update public.meals
         set day_reminder_sent = day_reminder_sent or v_event = 'feast_day', overdue_reminder_sent = overdue_reminder_sent or v_event = 'feast_overdue',
             rating_reminder_sent = rating_reminder_sent or v_event = 'rating_missing', open_reminder_sent = open_reminder_sent or v_event = 'feast_open'
       where id = v_meal.id and v_event is not null;
      if found and (v_event <> 'feast_day' or v_meal.reserved_for > now()) then
        perform private.notify(v_meal.group_id, v_event,
          jsonb_build_object('place', (select name from private.places where id = v_meal.place_id), 'time', v_meal.reserved_for,
            'clock', (select to_char(v_meal.reserved_for at time zone timezone, 'HH24:MI') from public.groups where id = v_meal.group_id)),
          jsonb_build_object('meal_id', v_meal.id),
          p_members => case v_event
            when 'feast_day' then array(select g.id from public.group_members g where g.group_id = v_meal.group_id
              and not exists (select 1 from public.meal_date_answers a join public.meal_dates d on d.id = a.date_id
                               where d.meal_id = v_meal.id and d.status = 'drawn' and a.member_id = g.id and not a.available))
            when 'feast_overdue' then private.admins(v_meal.group_id) || v_meal.host_member_id
            when 'feast_open' then private.admins(v_meal.group_id)
            when 'rating_missing' then array(select p.member_id from public.meal_participants p where p.meal_id = v_meal.id
              and not exists (select 1 from public.ratings r where r.meal_id = v_meal.id and r.member_id = p.member_id)) end);
      end if;
    exception when others then
      raise warning 'Hinweis zum Festmahl %: %', v_id, sqlerrm;
    end;
  end loop;

  return (select count(*) from private.push_queue where due_at <= now())::integer;
end;
$function$;

CREATE OR REPLACE FUNCTION private.too_many(p_kind text, p_max integer, p_window interval)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(*) >= p_max from private.attempts
   where user_id = auth.uid() and kind = p_kind and tried_at > now() - p_window
$function$;

CREATE OR REPLACE FUNCTION private.trash_avatar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.trash_photo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into private.file_trash (bucket, path) values ('photos', old.path), ('photos', old.thumb_path) on conflict do nothing;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION private.wants_push(p_user uuid, p_group uuid, p_topic text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select not exists (select 1 from public.notification_prefs
                      where user_id = p_user and topic = 'all' and not enabled and (group_id is null or group_id = p_group))
     and coalesce((select enabled from public.notification_prefs where user_id = p_user and group_id = p_group and topic = p_topic),
                  (select enabled from public.notification_prefs where user_id = p_user and group_id is null and topic = p_topic),
                  p_topic is distinct from 'pot_closed')
$function$;

CREATE OR REPLACE FUNCTION private.when_text(p_at timestamp with time zone, p_tz text, p_locale text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case p_locale
           when 'en' then to_char(x.local, 'Dy, FMDD Mon, HH24:MI')
           else (array['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'])[extract(isodow from x.local)::int]
             || to_char(x.local, ', FMDD. ')
             || (array['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'])[extract(month from x.local)::int]
             || to_char(x.local, ', HH24:MI')
         end
    from (select p_at at time zone p_tz as local) x
$function$;

CREATE OR REPLACE FUNCTION public.add_friend_by_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_other uuid := (select user_id from public.profile_private where friend_code = private.clean_code(p_code));
begin
  perform private.require_setup();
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
$function$;

CREATE OR REPLACE FUNCTION public.add_friend_from_group(p_member uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  select * into v_m from public.group_members where id = p_member;
  if v_m.id is null or v_m.user_id is null or v_m.status = 'left' or not private.is_member(v_m.group_id) then
    perform private.fail('cannot_befriend', 'Diese Person kannst du nicht hinzufügen.');
  end if;
  return private.befriend(v_m.user_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_meal_guest(p_meal uuid, p_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  if not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_m.id) then
    perform private.fail('not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.');
  end if;
  return (private.new_guest(v_meal, p_name, v_m.id)).code;
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_meal_photo(p_meal uuid, p_path text, p_thumb_path text, p_course text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_photo public.photos;
begin
  if v_meal.status in ('planned', 'confirmed') then
    perform private.fail('feast_not_started', 'Das Festmahl hat noch nicht angefangen.');
  elsif v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  end if;
  select meal_id, member_id into v_photo.meal_id, v_photo.member_id from public.meal_participants
   where meal_id = p_meal and member_id = private.member_id(v_meal.group_id);
  if not found then
    perform private.fail('photo_not_at_feast', 'Fotos können nur die hochladen, die beim Festmahl dabei sind oder waren.');
  end if;
  v_photo.id := private.photo_id('meals/' || p_meal, p_path, p_thumb_path);
  v_photo.user_id := auth.uid();
  v_photo.path := p_path; v_photo.thumb_path := p_thumb_path; v_photo.course := p_course;
  return private.add_photo(v_photo, (select case when premium_until > now() then 10 else 6 end from public.groups where id = v_meal.group_id));
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_solo_photo(p_rating uuid, p_path text, p_thumb_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_photo public.photos;
begin
  select id, user_id into v_photo.rating_id, v_photo.user_id from public.ratings
   where id = p_rating and user_id = auth.uid() and meal_id is null for update;
  if not found then
    perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
  end if;
  v_photo.id := private.photo_id('solo/' || p_rating, p_path, p_thumb_path);
  v_photo.path := p_path; v_photo.thumb_path := p_thumb_path;
  return private.add_photo(v_photo, 6);
end;
$function$;

CREATE OR REPLACE FUNCTION public.answer_friend(p_user uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := auth.uid();
begin
  if coalesce(p_accept, false) then
    perform private.require_setup();
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user)
       and status = 'pending' and requested_by <> v_me;
    if not found then
      perform private.fail('no_friend_request', 'Von dieser Person gibt es keine offene Anfrage.');
    end if;
  else
    delete from public.friendships where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.answer_meal_date(p_date uuid, p_available boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_d public.meal_dates;
  v_m public.group_members;
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = (select rotation_id from public.meal_dates where id = p_date) for update;
  select * into v_d from public.meal_dates where id = p_date;
  if v_d.id is null then
    perform private.fail('date_not_found', 'Diesen Termin gibt es nicht.');
  end if;
  v_m := private.my_active_member(private.rotation_group(v_d.rotation_id));
  select * into v_meal from public.meals where id = v_d.meal_id and status in ('planned', 'confirmed');
  if not (v_d.status = 'open' and v_d.starts_at > now() or v_d.status = 'drawn' and v_meal.id is not null) then
    perform private.fail('date_closed', 'Dieser Termin steht nicht mehr zur Abstimmung.');
  end if;
  if v_meal.host_member_id = v_m.id and p_available is not true then
    perform private.fail('you_are_drawn', 'Du bist ausgelost. Gib zuerst das Los zurück, wenn du nicht kannst.');
  end if;
  insert into public.meal_date_answers as a (date_id, member_id, available) values (p_date, v_m.id, coalesce(p_available, false))
  on conflict (date_id, member_id) do update set available = excluded.available, answered_at = now()
   where a.available <> excluded.available;
  if found and v_meal.id is not null then
    perform private.notify(v_meal.group_id, 'date_answer', jsonb_build_object('time', v_meal.reserved_for,
        'place', (select name from private.places where id = v_meal.place_id)), jsonb_build_object('meal_id', v_meal.id),
      p_members => array[v_meal.host_member_id], p_text => case when p_available then 'date_answer_yes' else 'date_answer_no' end, p_actor => v_m.id);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_config()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select to_jsonb(c) - 'one' from private.app_config c $function$;

CREATE OR REPLACE FUNCTION public.cancel_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status = 'completed' then
    perform private.fail('feast_over', 'Das Festmahl ist schon vorbei.');
  end if;
  if exists (select 1 from public.ratings where meal_id = p_meal) then
    perform private.fail('has_ratings', 'Es gibt schon Bewertungen. Schließt das Festmahl lieber ab.');
  end if;
  perform private.cancel_drawn(p_meal, 'admin', 'pot', v_m.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_push_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_secret is not null and p_secret = private.push_secret()
$function$;

CREATE OR REPLACE FUNCTION public.claim_notifications(p_limit integer DEFAULT 500)
 RETURNS TABLE(id uuid, title text, body text, data jsonb, tokens text[], badge integer, expires_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.claim_receipts()
 RETURNS SETOF text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from private.push_receipts where sent_at < now() - interval '1 day';
  update private.push_receipts set check_at = now() + interval '1 hour'
   where ticket_id in (select ticket_id from private.push_receipts where check_at <= now() order by check_at limit 1000 for update skip locked)
  returning ticket_id
$function$;

CREATE OR REPLACE FUNCTION public.claim_trash(p_limit integer DEFAULT 100)
 RETURNS TABLE(id bigint, bucket text, path text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from private.file_trash f where (f.bucket, f.path) in (select u.bucket, u.path from private.used_files u);
  return query
    update private.file_trash f set tries = f.tries + 1, due_at = now() + least(f.tries + 1, 24) * interval '1 hour'
     where f.id in (select x.id from private.file_trash x where x.due_at <= now() order by x.due_at, x.id limit least(greatest(p_limit, 1), 500) for update skip locked)
    returning f.id, f.bucket, f.path;
end $function$;

CREATE OR REPLACE FUNCTION public.close_pot(p_rotation uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if not exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'pot') then
    perform private.fail('pot_empty', 'Im Topf ist noch nichts.');
  end if;
  update public.rotations set status = 'running', started_at = now(), paused_at = null, paused_until = null, pause_reason = null
   where id = v_r.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_meal(p_meal uuid, p_reserved_for timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
  v_time timestamptz := coalesce(p_reserved_for, v_meal.reserved_for);
  v_date uuid := (select id from public.meal_dates where meal_id = p_meal and status = 'drawn');
  v_new_day boolean;
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_m.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where id = v_meal.entry_id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if v_time is null then
    perform private.fail('time_missing', 'Sag dazu, für wann der Tisch reserviert ist.');
  end if;
  if v_time <= now() and (v_meal.status = 'planned' or v_time <> v_meal.reserved_for) then
    perform private.fail('date_in_past', 'Der Termin muss in der Zukunft liegen.');
  end if;
  v_new_day := v_date is null or private.local_day(v_meal.group_id, v_time) <> private.local_day(v_meal.group_id, v_meal.reserved_for);
  if v_new_day and v_date is not null and v_meal.reserved_for > now() and (select scheduling from public.groups where id = v_meal.group_id) = 'planned' then
    perform private.fail('day_is_fixed', 'Der Tag steht durch die Abstimmung fest. Ändern lässt sich nur die Uhrzeit.');
  end if;

  if v_new_day and v_meal.rotation_id is not null then
    update public.meal_dates set status = 'cancelled' where id = v_date;
    insert into public.meal_dates (rotation_id, starts_at, answer_by, created_by, status, meal_id)
    values (v_meal.rotation_id, v_time, v_time, v_m.id, 'drawn', p_meal) returning id into v_date;
    insert into public.meal_date_answers (date_id, member_id, available) values (v_date, v_meal.host_member_id, true);
  end if;
  update public.meals set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), reserved_for = v_time,
         day_reminder_sent = day_reminder_sent and not v_new_day, overdue_reminder_sent = overdue_reminder_sent and v_time = reserved_for
   where id = p_meal;
  if v_new_day or v_meal.status = 'planned' or v_time <> v_meal.reserved_for then
    perform private.notify_meal(p_meal, 'table_confirmed',
      case when v_new_day then 'table_confirmed_vote' when v_meal.status = 'confirmed' then 'table_confirmed_time' end, v_m.id);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_group(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_group uuid;
begin
  perform private.require_setup();

  if private.in_too_many_groups() then
    perform private.fail('too_many_groups', 'Du bist schon in {max} Gruppen. Verlass erst eine davon.', '{"max": 20}');
  end if;
  insert into public.groups (name, created_by) values (btrim(p_name), v_user) returning id into v_group;
  -- Wer gründet, ist Admin.
  insert into public.group_members (group_id, user_id, role)
  values (v_group, v_user, 'admin');
  return v_group;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_invite(p_group uuid, p_max_uses integer DEFAULT NULL::integer, p_valid_days integer DEFAULT 7, p_claims_member uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.create_place(p_name text, p_address text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_website text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_district text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  -- Dasselbe nochmal gesendet, weil die Antwort nicht ankam: derselbe Ort
  select p.id into v_id from private.place_owners o join private.places p on p.id = o.place_id
   where o.user_id = auth.uid() and (p.name, p.address, p.city) is not distinct from (btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_city), ''))
   limit 1;
  if v_id is null then
    insert into private.places (provider, name, address, district, city, phone, website, lat, lng)
    values ('manual', btrim(p_name), nullif(btrim(p_address), ''), nullif(btrim(p_district), ''), nullif(btrim(p_city), ''),
            nullif(btrim(p_phone), ''), nullif(btrim(p_website), ''), p_lat, p_lng)
    returning id into v_id;
    insert into private.place_owners (place_id, user_id) values (v_id, auth.uid());
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.current_invite(p_group uuid)
 RETURNS TABLE(code text, valid_until timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.code, i.expires_at from public.group_invites i
   where i.group_id = p_group and i.claims_member_id is null and private.invite_open(i) and private.is_member(p_group)
   order by i.created_at desc, i.id limit 1
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  perform 1 from public.rotations where status <> 'finished'
     and group_id in (select group_id from public.group_members where user_id = auth.uid()) order by id for update;
  delete from auth.users where id = auth.uid();
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_photo(p_photo uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.photos where id = p_photo and user_id = auth.uid();
  if not found then
    perform private.fail('not_your_photo', 'Das geht nur bei deinen eigenen Fotos.');
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_solo_rating(p_rating uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.ratings where id = p_rating and user_id = auth.uid() and meal_id is null;
  if not found then
    perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.draw_rotation(p_rotation uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_skipped uuid[];
  v_meal uuid;
  v_date public.meal_dates;
begin
  if not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'running' then
    perform private.fail('round_not_running', 'Der Topf ist noch offen oder die Runde ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where rotation_id = v_r.id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  select id into v_meal from public.meals where rotation_id = v_r.id and status in ('planned', 'confirmed', 'running');
  if v_meal is not null then
    perform private.fail('already_drawn', 'Es ist schon ausgelost. Schließt erst dieses Festmahl ab.', jsonb_build_object('meal_id', v_meal));
  end if;
  if v_r.paused_at is not null then
    perform private.fail('round_paused', 'Die Runde ist pausiert.');
  end if;

  if (select scheduling from public.groups where id = v_r.group_id) = 'planned' then
    select * into v_date from public.meal_dates
     where rotation_id = v_r.id and status = 'open' and starts_at > now() for update;
    if v_date.id is null then
      perform private.fail('date_missing', 'Legt zuerst einen Termin fest und stimmt darüber ab.');
    end if;
  end if;

  select array_agg(id) into v_skipped from public.rotation_entries
   where rotation_id = v_r.id and state = 'pot' and sits_out_next;

  -- Wer aussetzt, kommt nur dran, wenn sonst niemand übrig ist
  select e.* into v_e from public.rotation_entries e join public.group_members m on m.id = e.member_id
   where e.rotation_id = v_r.id and e.state = 'pot' and m.status = 'active'
     and (v_date.id is null or exists (select 1 from public.meal_date_answers a
                                        where a.date_id = v_date.id and a.member_id = e.member_id and a.available and a.answered_at <= v_date.answer_by))
   order by e.sits_out_next, random() limit 1;
  if v_e.id is null then
    perform private.fail('nothing_to_draw', 'Gerade kann kein Los ausgelost werden. Entweder ist der Topf leer, oder niemand mit Los hat für den Termin zugesagt.');
  end if;

  update public.rotation_entries set state = 'drawn', updated_at = now() where id = v_e.id;
  update public.rotation_entries set sits_out_next = false
   where rotation_id = v_r.id and sits_out_next and id <> v_e.id;
  insert into public.draws (rotation_id, drawn_by, drawn_entry_id, skipped_entry_ids)
  values (v_r.id, v_m.id, v_e.id, coalesce(array_remove(v_skipped, v_e.id), '{}'));
  insert into public.meals (group_id, rotation_id, number, place_id, entry_id, host_member_id, reserved_for)
  values (v_r.group_id, v_r.id, 1 + (select count(*) from public.meals where rotation_id = v_r.id and status <> 'cancelled'),
          v_e.place_id, v_e.id, v_e.member_id, v_date.starts_at)
  returning id into v_meal;
  if v_date.id is not null then
    update public.meal_dates set status = 'drawn', meal_id = v_meal where id = v_date.id;
  end if;
  return v_meal;
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed(p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 20, p_author uuid DEFAULT NULL::uuid)
 RETURNS TABLE(post_id uuid, shared_at timestamp with time zone, author_id uuid, author_name text, author_avatar text, author_city text, occasion text, people integer, day date, place_id uuid, place_name text, place_city text, place_district text, content text, look text, score numeric, scores numeric[], text text, photo_path text, photo_thumb_path text, is_mine boolean, is_private boolean, saved boolean, rating_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with page as (
    select s.* from private.seen_posts s
     where s.viewer_id = auth.uid() and (p_author is null or s.author_id = p_author)
       and (p_before is null or (s.shared_at, s.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000')))
     order by s.shared_at desc, s.id desc limit least(greatest(p_limit, 1), 50)
  )
  select s.id, s.shared_at, s.author_id, a.display_name, a.avatar_path, ap.home_city,
         case when s.meal_id is null then 'solo' else 'meal' end,
         case when s.meal_id is not null then (select count(*)::integer from public.meal_participants mp
           join public.group_members gm on gm.id = mp.member_id where mp.meal_id = s.meal_id and gm.role <> 'guest') end,
         coalesce(r.visited_on, private.local_day(m.group_id, m.started_at)),
         s.place_id, pl.name, pl.city, pl.district,
         s.content, case when s.look = 'photo' and ph.id is null then 'green' else s.look end,
         case when s.content <> 'plea' then round(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}')), 2) end,
         case when s.content = 'detail' then array[r.food, r.service, r.ambience, r.value] end,
         case s.content when 'rating' then r.comment when 'plea' then (select note from public.rotation_entries where id = m.entry_id) end,
         ph.path, ph.thumb_path,
         s.author_id = auth.uid(), s.only_me,
         exists (select 1 from public.saved_places sp where sp.user_id = auth.uid() and sp.place_id = s.place_id),
         case when s.author_id = auth.uid() then s.rating_id end
    from page s
    join public.ratings r on r.id = s.rating_id
    left join public.meals m on m.id = s.meal_id
    join private.places pl on pl.id = s.place_id
    join public.profiles a on a.id = s.author_id
    left join public.profile_private ap on ap.user_id = s.author_id
    left join public.photos ph on ph.id = s.photo_id
   order by s.shared_at desc, s.id desc
$function$;

CREATE OR REPLACE FUNCTION public.finish_meal(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_m.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  if not exists (select 1 from public.ratings where meal_id = p_meal) then
    perform private.fail('no_ratings', 'Es gibt noch keine Bewertung. Bewertet zuerst oder sagt das Festmahl ab.');
  end if;
  perform private.complete_meal(p_meal);
end;
$function$;

CREATE OR REPLACE FUNCTION public.finish_setup(p_name text, p_terms_version text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.friend_profile(p_user uuid)
 RETURNS TABLE(user_id uuid, name text, avatar_path text, home_city text, shared integer, average numeric, common_groups integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.display_name, p.avatar_path, pp.home_city, x.shared, x.average,
         (select count(*)::integer from public.group_members a join public.group_members b on b.group_id = a.group_id
           where a.user_id = auth.uid() and a.status <> 'left' and b.user_id = p.id and b.status <> 'left')
    from public.profiles p
    join public.profile_private pp on pp.user_id = p.id
    cross join lateral (
      select count(*)::integer as shared,
             round(avg(private.score(r.food, r.service, r.ambience, r.value, coalesce(m.weights, '{3,1,1,1}'))) filter (where s.content <> 'plea'), 2) as average
        from private.seen_posts s join public.ratings r on r.id = s.rating_id left join public.meals m on m.id = s.meal_id
       where s.viewer_id = auth.uid() and s.author_id = p.id) x
   where p.id = p_user and p.id in (select private.my_friend_ids())
$function$;

CREATE OR REPLACE FUNCTION public.friend_requests()
 RETURNS TABLE(user_id uuid, name text, avatar_path text, group_name text, requested_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.display_name, p.avatar_path,
         (select min(g.name) from public.groups g join public.group_members a on a.group_id = g.id join public.group_members b on b.group_id = g.id
           where a.user_id = auth.uid() and a.status <> 'left' and b.user_id = p.id and b.status <> 'left'),
         f.created_at
    from public.friendships f join public.profiles p on p.id = f.requested_by
   where f.status = 'pending' and f.requested_by <> auth.uid() and (f.user_a = auth.uid() or f.user_b = auth.uid())
   order by f.created_at desc, p.id
$function$;

CREATE OR REPLACE FUNCTION public.group_home(p_group uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_s record;
  v_g public.groups;
  v_r public.rotations;
  v_m public.meals;
  v_me uuid := private.member_id(p_group);
  v_home jsonb;
  v_last uuid;
begin
  select * into v_g from public.groups where id = p_group;
  if v_g.id is null then
    return null;
  end if;
  select * into v_s from private.group_state(p_group);
  select * into v_r from public.rotations where id = v_s.rotation_id;
  select * into v_m from public.meals where id = v_s.meal_id;

  v_home := jsonb_build_object(
    'id', v_g.id, 'name', v_g.name, 'avatar_path', v_g.avatar_path, 'scheduling', v_g.scheduling, 'timezone', v_g.timezone,
    'min_participants', v_g.min_participants, 'tickets_per_rotation', v_g.tickets_per_rotation,
    'me', jsonb_build_object('member_id', v_me, 'role', (select role from public.group_members where id = v_me)),
    'phase', v_s.phase, 'due_at', v_s.due_at, 'my_part', v_s.my_part,
    'unread', (select count(*) from public.notifications where user_id = (select auth.uid()) and read_at is null),
    -- lot ist nur der Stand des Loses (null: fehlt), nie was darauf steht
    'members', (select jsonb_agg(private.person(m.id) || jsonb_build_object('user_id', m.user_id, 'role', m.role, 'lot', s.state, 'sits_out', coalesce(s.sits_out, false),
                                   'answer', a.available, 'can_come', s.can_come) order by m.joined_at, m.id)
                  from public.group_members m
                  left join public.pot_status(v_r.id) s on s.member_id = m.id
                  left join public.meal_date_answers a on a.date_id = v_s.date_id and a.member_id = m.id
                 where m.group_id = p_group and m.status = 'active' and m.role <> 'guest'));

  v_home := v_home || jsonb_build_object('round', case when v_r.id is not null then (
    with done as (select * from private.done_meals(p_group, v_r.id))
    select jsonb_build_object('id', v_r.id, 'number', v_r.number, 'status', v_r.status, 'submit_until', v_r.submit_until, 'started_at', v_r.started_at,
      'paused_at', v_r.paused_at, 'paused_until', v_r.paused_until, 'pause_reason', v_r.pause_reason,
      'tickets_left', (select tickets_left from public.pot_status(v_r.id) where member_id = v_me),
      'my_lot', (select jsonb_build_object('id', e.id, 'state', e.state, 'note', e.note, 'sits_out', e.sits_out_next, 'place', private.place_card(e.place_id))
                   from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = v_me and e.state <> 'dropped'),
      'meals', (select coalesce(jsonb_agg(card order by number), '[]') from done),
      'leading', (select meal_id from done order by member_score desc nulls last, score desc, number limit 1))) end);

  v_home := v_home || jsonb_build_object('date', (
    select jsonb_build_object('id', d.id, 'starts_at', d.starts_at, 'answer_by', d.answer_by, 'set_by', private.person(d.created_by),
             -- verschoben heißt: Der Termin davor lag noch in der Zukunft, als dieser kam
             'moved_from', (select case when x.status = 'cancelled' and x.meal_id is null and x.starts_at > d.created_at then x.starts_at end
                              from public.meal_dates x where x.rotation_id = d.rotation_id and x.created_at < d.created_at order by x.created_at desc limit 1))
      from public.meal_dates d where d.id = v_s.date_id));

  v_home := v_home || jsonb_build_object(
    'meal', case when v_m.id is not null then jsonb_build_object('id', v_m.id, 'number', v_m.number, 'status', v_m.status, 'entry_id', v_m.entry_id,
      'host', private.person(v_m.host_member_id), 'place', private.place_card(v_m.place_id, true),
      'plea', (select note from public.rotation_entries where id = v_m.entry_id),
      'reserved_for', v_m.reserved_for, 'confirmed_at', v_m.confirmed_at, 'started_at', v_m.started_at,
      'people', (select coalesce(jsonb_agg(private.person(x.member_id) || jsonb_build_object('guest', gm.role = 'guest', 'rated', x.rated_at is not null)
                                 order by gm.role = 'guest', gm.joined_at, gm.id), '[]') from public.meal_raters(v_m.id) x join public.group_members gm on gm.id = x.member_id),
      'photos', private.photo_cards(v_m.id),
      'score', (select score from public.meal_scores where meal_id = v_m.id)) end,
    'vote', (select jsonb_build_object('id', x.id, 'kind', x.kind, 'by', private.person(x.reported_by), 'created_at', x.created_at, 'ends_at', x.created_at + interval '24 hours',
                'yes', count(v.member_id) filter (where v.approve), 'no', count(v.member_id) filter (where not v.approve),
                'needed', (select count(*) / 2 + 1 from public.group_members gm where gm.group_id = p_group and gm.status = 'active' and gm.role <> 'guest' and gm.user_id is not null),
                'my_vote', bool_or(v.approve) filter (where v.member_id = v_me))
               from public.entry_reports x left join public.entry_report_votes v on v.report_id = x.id
              where x.entry_id = v_m.entry_id and x.status = 'open' and x.created_at > now() - interval '24 hours' group by x.id),
    -- Fällt weg, sobald wieder jemand ausgelost ist
    'last_cancel', case when v_m.id is null and v_r.status = 'running' then (
      select case when c.status = 'cancelled' then jsonb_build_object('meal_id', c.id, 'number', c.number, 'place', private.place_card(c.place_id), 'host', private.person(c.host_member_id),
                'reason', c.cancel_reason, 'by', private.person(c.cancelled_by), 'at', c.cancelled_at) end
        from public.meals c where c.rotation_id = v_r.id order by c.created_at desc limit 1) end,
    'awards', case when v_s.phase = 'round_done' then private.awards(v_r.id) end);

  select id into v_last from public.meals where group_id = p_group and status = 'completed' order by started_at desc, id limit 1;
  return v_home || jsonb_build_object('last_meal', (
    select d.card || jsonb_build_object('photo', private.photo_cards(v_last, 1) -> 0,
             'quote', (select jsonb_build_object('text', x.comment, 'by', private.member_name(x.member_id)) from public.ratings x
                        where x.meal_id = v_last order by private.score(x.food, x.service, x.ambience, x.value, m.weights) desc, x.rated_at, x.id limit 1))
      from private.done_meals(p_group, p_meal => v_last) d join public.meals m on m.id = d.meal_id where v_last is not null));
end $function$;

CREATE OR REPLACE FUNCTION public.group_member_stats(p_group uuid, p_rotation uuid DEFAULT NULL::uuid)
 RETURNS TABLE(member_id uuid, name text, ratings integer, avg_given numeric, strictness numeric, picks integer, pick_score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with g as (select * from public.groups where id = p_group and private.is_member(p_group)),
  ms as (
    select m.id meal_id, m.host_member_id, m.weights
      from g join public.meals m on m.group_id = g.id and m.status = 'completed'
      left join public.rotation_entries e on e.id = m.entry_id
     where p_rotation is null or e.rotation_id = p_rotation
  ),
  r as (
    select x.meal_id, x.member_id,
           private.score(x.food, x.service, x.ambience, x.value, ms.weights) as s
      from g join ms on true
      join public.ratings x on x.meal_id = ms.meal_id
      join public.group_members gm on gm.id = x.member_id and gm.role <> 'guest'
  ),
  meal_avg as (select meal_id, avg(s) s, count(*) n, sum(s) total from r group by meal_id),
  per as (
    select r.member_id, count(*)::integer ratings, round(avg(r.s), 2) avg_given,
           round(avg(r.s - (ma.total - r.s) / nullif(ma.n - 1, 0)), 2) strictness
      from r join meal_avg ma using (meal_id) group by r.member_id
  ),
  pk as (
    select ms.host_member_id member_id, count(*)::integer picks, round(avg(ma.s), 2) pick_score
      from ms join meal_avg ma using (meal_id) group by ms.host_member_id
  )
  select gm.id, private.member_name(gm.id), coalesce(per.ratings, 0), per.avg_given, per.strictness,
         coalesce(pk.picks, 0), pk.pick_score
    from g join public.group_members gm on gm.group_id = g.id and gm.role <> 'guest'
    left join per on per.member_id = gm.id
    left join pk on pk.member_id = gm.id
   where gm.status <> 'left' or per.ratings is not null or pk.picks is not null
$function$;

CREATE OR REPLACE FUNCTION public.group_photos(p_group uuid, p_rotation uuid DEFAULT NULL::uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 10)
 RETURNS TABLE(meal_id uuid, started_at timestamp with time zone, day date, round integer, number integer, place_name text, count integer, photos jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id, m.started_at, private.local_day(m.group_id, m.started_at), r.number, m.number, p.name,
         (select count(*)::integer from public.photos x where x.meal_id = m.id), private.photo_cards(m.id, 6)
    from public.meals m join private.places p on p.id = m.place_id left join public.rotations r on r.id = m.rotation_id
   where m.group_id = p_group and (select private.is_member(p_group)) and m.status in ('running', 'completed')
     and (p_rotation is null or m.rotation_id = p_rotation) and (p_before is null or m.started_at < p_before)
     and exists (select 1 from public.photos x where x.meal_id = m.id)
   order by m.started_at desc, m.id limit least(greatest(p_limit, 1), 50)
$function$;

CREATE OR REPLACE FUNCTION public.group_place_scores(p_group uuid, p_rotation uuid DEFAULT NULL::uuid)
 RETURNS TABLE(place_id uuid, name text, visits integer, ratings integer, score numeric, ranking_score numeric, last_visit timestamp with time zone, district text, city text, lat double precision, lng double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with g as (select * from public.groups where id = p_group and private.is_member(p_group)),
  r as (
    select m.place_id, m.id meal_id, m.completed_at, gm.role = 'guest' as guest,
           private.score(x.food, x.service, x.ambience, x.value, m.weights) as s
      from g
      join public.meals m on m.group_id = g.id and m.status = 'completed'
      join public.ratings x on x.meal_id = m.id
      left join public.group_members gm on gm.id = x.member_id
     where p_rotation is null or m.entry_id in (select id from public.rotation_entries where rotation_id = p_rotation)
  )
  select r.place_id, p.name, count(distinct r.meal_id)::integer, count(*)::integer,
         round(avg(r.s), 2), round(avg(r.s) filter (where not r.guest), 2), max(r.completed_at), p.district, p.city, p.lat, p.lng
    from r join private.places p on p.id = r.place_id
   group by r.place_id, p.id
   order by 6 desc nulls last
$function$;

CREATE OR REPLACE FUNCTION public.group_stats(p_group uuid, p_rotation uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with d as (select * from private.done_meals(p_group, p_rotation)),
  s as (select s.*, case when s.pick_score is not null then rank() over (order by s.pick_score desc nulls last) end as place from public.group_member_stats(p_group, p_rotation) s)
  select jsonb_build_object('visits', (select count(*) from d), 'average', (select round(avg(score), 2) from d),
    'my_place', (select place from s where member_id = private.member_id(p_group)), 'places', (select count(place) from s),
    'proposers', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('place', place, 'score', pick_score, 'picks', picks) order by place, name, member_id), '[]') from s where place is not null),
    'top', (select coalesce(jsonb_agg(card order by member_score desc nulls last, score desc, started_at desc), '[]')
              from (select * from d order by member_score desc nulls last, score desc, started_at desc limit 3) x),
    'critics', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('average', avg_given, 'strictness', strictness, 'ratings', ratings) order by avg_given, name, member_id), '[]')
                  from s where avg_given is not null))
   where private.is_member(p_group)
$function$;

CREATE OR REPLACE FUNCTION public.guest_meal(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_link private.guest_links;
  v_state text;
  v_details jsonb;
begin
  select * into v_link from private.guest_links where code = private.clean_code(p_code);
  v_state := private.guest_state(v_link);
  select jsonb_build_object('guest', private.member_name(v_link.guest_member_id), 'place', p.name,
           'invited_by', (select private.member_name(id) from public.group_members where id = v_link.created_by and status <> 'left'))
         || case when v_state = 'ok' then jsonb_build_object('group', g.name, 'city', p.city, 'time', coalesce(m.reserved_for, m.started_at),
              'timezone', g.timezone, 'valid_until', v_link.expires_at,
              'weights', array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value]) else '{}' end
    into v_details
    from public.meals m join public.groups g on g.id = m.group_id join private.places p on p.id = m.place_id
   where m.id = v_link.meal_id;
  return jsonb_build_object('state', v_state) || coalesce(v_details, '{}');
end;
$function$;

CREATE OR REPLACE FUNCTION public.health()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(nullif(concat_ws(', ',
    case when c.ticked_at < now() - interval '3 minutes' then 'clock_stopped' end,
    case when exists (select 1 from public.rotations r where r.status = 'collecting' and r.paused_at is null and r.submit_until < now() - interval '3 minutes')
           or exists (select 1 from public.rotations r where r.status <> 'finished' and r.paused_until < now() - interval '3 minutes')
           or exists (select 1 from public.rotations r where r.status = 'running'
                and not exists (select 1 from public.rotation_entries e where e.rotation_id = r.id and e.state in ('pot', 'drawn', 'replace'))
                and not exists (select 1 from public.meals m where m.rotation_id = r.id and m.status in ('planned', 'confirmed', 'running'))) then 'round_stuck' end,
    case when exists (select 1 from private.push_queue where due_at < now() - interval '5 minutes') then 'push_stuck' end,
    case when c.push_failed_at > now() - interval '1 day' then 'push_failed' end,
    case when exists (select 1 from private.file_trash where tries >= 3) then 'files_stuck' end,
    case when c.guessing_at > now() - interval '1 day' then 'guessing' end), ''), 'ok')
    from private.clock c $function$;

CREATE OR REPLACE FUNCTION public.join_group(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_state text;
  v_id uuid;
  v_inv public.group_invites;
begin
  perform private.require_setup();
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
       set user_id = auth.uid(), display_name = null, role = case when role = 'guest' then 'member' else role end
     where id = v_inv.claims_member_id;
    update public.ratings set user_id = auth.uid() where member_id = v_inv.claims_member_id;
    update public.photos set user_id = auth.uid() where member_id = v_inv.claims_member_id;
    with x as (delete from private.legacy_saved where member_id = v_inv.claims_member_id returning *)
    insert into public.saved_places (user_id, place_id, note, created_at) select auth.uid(), x.place_id, x.note, x.created_at from x on conflict do nothing;
  end if;
  update public.group_members set role = 'admin'
   where group_id = v_inv.group_id and user_id = auth.uid() and cardinality(private.admins(v_inv.group_id)) = 0;
  update public.group_invites set use_count = use_count + 1 where id = v_inv.id;
  return jsonb_build_object('state', v_state, 'group_id', v_inv.group_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.leave_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_member uuid := private.member_id(p_group);
begin
  if v_member is null then
    perform private.fail('not_in_group', 'Du bist nicht in dieser Gruppe.');
  end if;
  perform private.retire_member(v_member);
end;
$function$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$function$;

CREATE OR REPLACE FUNCTION public.meal_guests(p_meal uuid)
 RETURNS TABLE(member_id uuid, name text, state text, code text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.guest_member_id, private.member_name(l.guest_member_id), s.state,
         case when s.state = 'ok' and (private.is_admin(m.group_id) or private.member_id(m.group_id) in (m.host_member_id, l.created_by)) then l.code end
    from public.meals m join private.guest_links l on l.meal_id = m.id, lateral private.guest_state(l) s (state)
   where m.id = p_meal and private.is_member(m.group_id)
   order by l.created_at, l.id
$function$;

CREATE OR REPLACE FUNCTION public.meal_page(p_meal uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', m.id, 'group_id', m.group_id, 'number', m.number, 'round', r.number, 'round_id', r.id, 'status', m.status,
      'day', (coalesce(m.started_at, m.reserved_for) at time zone g.timezone)::date, 'reserved_for', m.reserved_for, 'started_at', m.started_at, 'completed_at', m.completed_at,
      'place', private.place_card(m.place_id, true), 'host', private.person(m.host_member_id), 'plea', (select note from public.rotation_entries where id = m.entry_id),
      'weights', w.weights, 'was_there', exists (select 1 from public.meal_participants x where x.meal_id = m.id and x.member_id = private.member_id(m.group_id)),
      'people', (select coalesce(jsonb_agg(private.person(x.member_id) || jsonb_build_object('guest', gm.role = 'guest', 'rated', x.rated_at is not null)
                                 order by gm.role = 'guest', gm.joined_at, gm.id), '[]') from public.meal_raters(m.id) x join public.group_members gm on gm.id = x.member_id),
      'photos', private.photo_cards(m.id), 'score', n.score, 'member_score', n.member_score, 'scores', n.scores, 'reviews', n.reviews, 'my_rating', n.mine,
      'my_post', (select jsonb_build_object('id', p.id, 'content', p.content, 'look', p.look, 'photo_id', p.photo_id, 'only_me', p.only_me, 'shared_at', p.shared_at)
                    from public.posts p join public.ratings x on x.id = p.rating_id where x.meal_id = m.id and p.author_id = (select auth.uid())))
    from public.meals m
    join public.groups g on g.id = m.group_id
    left join public.rotations r on r.id = m.rotation_id
    cross join lateral (select coalesce(m.weights, array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value]) as weights) w
    cross join lateral (
      select round(avg(s.score), 2) as score, round(avg(s.score) filter (where gm.role <> 'guest'), 2) as member_score,
             case when count(*) > 0 then jsonb_build_array(round(avg(x.food), 2), round(avg(x.service), 2), round(avg(x.ambience), 2), round(avg(x.value), 2)) end as scores,
             coalesce(jsonb_agg(jsonb_build_object('person', private.person(x.member_id), 'guest', gm.role = 'guest', 'score', round(s.score, 2),
               'scores', jsonb_build_array(x.food, x.service, x.ambience, x.value), 'comment', x.comment, 'rated_at', x.rated_at) order by x.rated_at, x.id), '[]') as reviews,
             (jsonb_agg(jsonb_build_object('id', x.id, 'food', x.food, 'service', x.service, 'ambience', x.ambience, 'value', x.value, 'comment', x.comment, 'score', round(s.score, 2)))
               filter (where x.member_id = private.member_id(m.group_id))) -> 0 as mine
        from public.ratings x join public.group_members gm on gm.id = x.member_id
        cross join lateral (select private.score(x.food, x.service, x.ambience, x.value, w.weights) as score) s
       where x.meal_id = m.id) n
   where m.id = p_meal
$function$;

CREATE OR REPLACE FUNCTION public.meal_raters(p_meal uuid)
 RETURNS TABLE(member_id uuid, rated_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.member_id, r.rated_at
    from public.meal_participants p left join public.ratings r on r.meal_id = p.meal_id and r.member_id = p.member_id
   where p.meal_id = p_meal and private.is_member(private.meal_group(p_meal))
$function$;

CREATE OR REPLACE FUNCTION public.my_friends()
 RETURNS TABLE(user_id uuid, name text, avatar_path text, home_city text, shared integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.display_name, p.avatar_path, pp.home_city, coalesce(x.shared, 0)
    from public.profiles p join public.profile_private pp on pp.user_id = p.id
    left join (select author_id, count(*)::integer as shared from private.seen_posts where viewer_id = auth.uid() group by author_id) x on x.author_id = p.id
   where p.id in (select private.my_friend_ids())
   order by lower(p.display_name), p.id
$function$;

CREATE OR REPLACE FUNCTION public.my_groups()
 RETURNS TABLE(group_id uuid, name text, avatar_path text, role text, members integer, round integer, phase text, due_at timestamp with time zone, my_part text, host_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.name, g.avatar_path, me.role,
         (select count(*)::integer from public.group_members x where x.group_id = g.id and x.status = 'active' and x.role <> 'guest'),
         r.number, s.phase, s.due_at, s.my_part, private.member_name(m.host_member_id)
    from public.group_members me
    join public.groups g on g.id = me.group_id
    cross join lateral private.group_state(g.id) s
    left join public.rotations r on r.id = s.rotation_id
    left join public.meals m on m.id = s.meal_id
   where me.user_id = auth.uid() and me.status <> 'left'
   order by me.joined_at, g.id
$function$;

CREATE OR REPLACE FUNCTION public.my_stats()
 RETURNS TABLE(visits integer, avg_given numeric, picks_drawn integer, solo integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    (select count(*)::integer from public.meals m where m.status = 'completed' and m.id in (
       select p.meal_id from public.meal_participants p join public.group_members gm on gm.id = p.member_id and gm.user_id = auth.uid()
       union select x.meal_id from public.ratings x where x.user_id = auth.uid())),
    (select round(avg(private.score(x.food, x.service, x.ambience, x.value, m.weights)), 2)
       from public.ratings x join public.meals m on m.id = x.meal_id and m.status = 'completed' where x.user_id = auth.uid()),
    (select count(*)::integer from public.meals m
       join public.group_members gm on gm.id = m.host_member_id and gm.user_id = auth.uid()
      where m.status = 'completed'),
    (select count(*)::integer from public.ratings where user_id = auth.uid() and meal_id is null)
$function$;

CREATE OR REPLACE FUNCTION public.pause_rotation(p_rotation uuid, p_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status = 'finished' then
    perform private.fail('round_over', 'Diese Runde ist schon vorbei.');
  end if;
  if v_r.pause_reason = 'empty_pot' then
    perform private.fail('deadline_missing', 'Die Frist ist vorbei. Leg zuerst eine neue fest.');
  end if;
  if p_until <= now() then
    perform private.fail('pause_end_in_past', 'Das Ende der Pause muss in der Zukunft liegen.');
  end if;
  update public.rotations set paused_at = coalesce(paused_at, now()), pause_reason = 'admin', paused_until = p_until
   where id = p_rotation;
end;
$function$;

CREATE OR REPLACE FUNCTION public.place_page(p_group uuid, p_place uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with done as (
    select m.*, r.number as round from public.meals m left join public.rotations r on r.id = m.rotation_id
     where m.group_id = p_group and private.is_member(p_group) and m.place_id = p_place and m.status = 'completed'
  ), notes as (
    select x.*, private.score(x.food, x.service, x.ambience, x.value, d.weights) as score from done d join public.ratings x on x.meal_id = d.id
  )
  select jsonb_build_object('id', p.id, 'name', p.name, 'address', p.address, 'district', p.district, 'city', p.city, 'country', p.country,
           'lat', p.lat, 'lng', p.lng, 'manual', p.provider is distinct from 'osm', 'phone', p.phone, 'website', p.website, 'opening_hours', p.opening_hours,
           'saved', s.id is not null, 'note', s.note)
      || (select jsonb_build_object('score', round(avg(score), 2), 'ratings', count(*), 'scores', case when count(*) > 0 then
            jsonb_build_array(round(avg(food), 2), round(avg(service), 2), round(avg(ambience), 2), round(avg(value), 2)) end) from notes)
      || jsonb_build_object('visits', (select coalesce(jsonb_agg(jsonb_build_object(
           'meal_id', d.id, 'number', d.number, 'round', d.round, 'day', private.local_day(d.group_id, d.started_at), 'host', private.member_name(d.host_member_id),
           'score', (select round(avg(score), 2) from notes where meal_id = d.id),
           'quote', (select jsonb_build_object('text', comment, 'by', private.member_name(member_id)) from notes where meal_id = d.id order by score desc, rated_at, id limit 1),
           'photos', (select coalesce(jsonb_agg(f), '[]') from (select path, thumb_path from public.photos where meal_id = d.id order by created_at, id limit 3) f))
           order by d.started_at desc, d.id), '[]') from done d))
    from private.places p left join public.saved_places s on s.place_id = p.id and s.user_id = auth.uid()
   where p.id = p_place and private.can_use_place(p.id)
$function$;

CREATE OR REPLACE FUNCTION public.place_request(p_action text, p_q text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if (p_action in ('search', 'pick', 'locate', 'city')) is not true then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "action"}');
  end if;
  if private.too_many('places', 60, '1 minute') or p_action = 'pick' and private.too_many('place_pick', 100, '1 day') then
    return '{"state": "slow_down"}';
  end if;
  insert into private.attempts (user_id, kind) select auth.uid(), 'places' union all select auth.uid(), 'place_pick' where p_action = 'pick';
  if p_action <> 'search' then
    return '{"state": "ok"}';
  end if;
  return (select jsonb_build_object('state', 'ok', 'lat', home_lat, 'lng', home_lng, 'places', (
      select coalesce(jsonb_agg(x), '[]') from (
        select id as place_id, name, address, district, city, lat, lng, provider is distinct from 'osm' as manual from private.places
         where id in (select private.my_places()) and strpos(lower(name), lower(btrim(p_q))) > 0
         order by name, id limit 20) x))
    from public.profile_private where user_id = auth.uid());
end;
$function$;

CREATE OR REPLACE FUNCTION public.poke_missing(p_rotation uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.pot_status(p_rotation uuid)
 RETURNS TABLE(member_id uuid, entry_id uuid, submitted_at timestamp with time zone, state text, sits_out boolean, can_come boolean, tickets_left integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id, e.id, e.submitted_at, e.state, coalesce(e.sits_out_next and e.state = 'pot', false), a.available and a.answered_at <= d.answer_by,
         case when m.user_id = auth.uid() then greatest(0, g.tickets_per_rotation
           - (select count(*) from public.ticket_uses u where u.rotation_id = r.id and u.member_id = m.id))::integer end
    from public.rotations r
    join public.groups g on g.id = r.group_id
    join public.group_members m on m.group_id = r.group_id and m.status = 'active' and m.role <> 'guest'
    left join public.rotation_entries e on e.rotation_id = r.id and e.member_id = m.id and e.state <> 'dropped'
    left join public.meal_dates d on d.id = (
      select x.id from public.meal_dates x left join public.meals f on f.id = x.meal_id
       where x.rotation_id = r.id and (x.status = 'open' or x.status = 'drawn' and f.status in ('planned', 'confirmed', 'running'))
       order by x.status = 'drawn' desc limit 1)
    left join public.meal_date_answers a on a.date_id = d.id and a.member_id = m.id
   where r.id = p_rotation and private.is_member(r.group_id)
   order by e.submitted_at, m.id
$function$;

CREATE OR REPLACE FUNCTION public.preview_invite(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                'members', (select jsonb_agg(jsonb_build_object('name', private.member_name(m.id), 'avatar', p.avatar_path) order by m.joined_at, m.id)
                              from public.group_members m left join public.profiles p on p.id = m.user_id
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
$function$;

CREATE OR REPLACE FUNCTION public.push_result(p_ids uuid[], p_ok boolean, p_tickets jsonb DEFAULT '{}'::jsonb, p_dead text[] DEFAULT '{}'::text[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update private.clock set push_failed_at = now() where not p_ok and exists (select 1 from private.push_queue where notification_id = any (p_ids) and tries > 3);
  delete from private.push_queue where notification_id = any (p_ids) and (p_ok or tries > 3);
  update private.push_queue set due_at = now() + case tries when 1 then interval '1 minute' when 2 then interval '5 minutes' else interval '30 minutes' end
   where notification_id = any (p_ids);
  insert into private.push_receipts (ticket_id, token) select key, value from jsonb_each_text(p_tickets) on conflict do nothing;
  delete from public.push_devices where expo_token = any (p_dead);
$function$;

CREATE OR REPLACE FUNCTION public.rate_meal(p_meal uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_member uuid := private.member_id(v_meal.group_id);
  v_mine public.ratings;
begin
  if v_member is null or not exists (select 1 from public.meal_participants where meal_id = p_meal and member_id = v_member) then
    perform private.fail('not_at_feast', 'Das geht nur, wenn du beim Festmahl dabei bist.');
  end if;
  -- Dasselbe nochmal ist kein Fehler: Vielleicht kam nur die Antwort nicht an, und mit dieser Bewertung war das Festmahl fertig.
  select * into v_mine from public.ratings where meal_id = p_meal and member_id = v_member;
  if v_mine.id is not null then
    if (v_mine.food, v_mine.service, v_mine.ambience, v_mine.value, v_mine.comment)
       is distinct from (p_food, p_service, p_ambience, p_value, btrim(p_comment)) then
      perform private.fail('already_rated', 'Du hast dieses Festmahl schon bewertet.');
    end if;
    return v_mine.id;
  end if;
  if v_meal.status <> 'running' then
    perform private.fail('feast_not_running', 'Das geht nur, solange das Festmahl läuft.');
  end if;
  insert into public.ratings (meal_id, member_id, user_id, place_id, food, service, ambience, value, comment)
  values (p_meal, v_member, auth.uid(), v_meal.place_id, p_food, p_service, p_ambience, p_value, btrim(p_comment))
  returning * into v_mine;
  perform private.complete_meal_if_all_rated(p_meal);
  return v_mine.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.receipts_result(p_tickets text[], p_dead text[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.push_devices d using private.push_receipts r
   where r.ticket_id = any (p_dead) and d.expo_token = r.token and d.last_seen_at <= r.sent_at;
  delete from private.push_receipts where ticket_id = any (p_tickets);
$function$;

CREATE OR REPLACE FUNCTION public.register_push_device(p_token text, p_platform text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  insert into public.push_devices (user_id, expo_token, platform) values (auth.uid(), p_token, p_platform)
  on conflict (expo_token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_entry(p_entry uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations;
  v_e public.rotation_entries;
  v_me uuid;
begin
  select * into v_r from public.rotations where id = (select rotation_id from public.rotation_entries where id = p_entry) for update;
  if v_r.id is null or not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  v_me := private.member_id(v_r.group_id);
  select * into v_e from public.rotation_entries where id = p_entry;
  if v_e.state = 'replace' then  -- Der Ersatz kommt nicht: neu auslosen
    perform private.cancel_drawn((select id from public.meals where entry_id = p_entry), 'no_replacement', 'dropped', v_me);
    return;
  elsif v_e.state <> 'pot' then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  update public.rotation_entries set state = 'dropped', updated_at = now() where id = p_entry;
  v_r := private.refresh_rotation(v_r.id);
  if v_e.member_id <> v_me then
    perform private.notify(v_r.group_id, 'lot_removed', '{}', jsonb_build_object('rotation_id', v_r.id), p_members => array[v_e.member_id],
      p_text => case v_r.status when 'running' then 'lot_removed_closed' when 'finished' then 'lot_removed_over' end);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_member(p_member uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  perform private.lock_group((select group_id from public.group_members where id = p_member));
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
$function$;

CREATE OR REPLACE FUNCTION public.replace_entry(p_entry uuid, p_place uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rotation uuid := (select e.rotation_id from public.rotation_entries e join public.group_members m on m.id = e.member_id
                       where e.id = p_entry and m.user_id = auth.uid());
  v_meal public.meals;
begin
  perform 1 from public.rotations where id = v_rotation for update;
  if v_rotation is null or (select state from public.rotation_entries where id = p_entry) <> 'replace' then
    perform private.fail('nothing_to_replace', 'Ersetzen geht nur bei deinem eigenen Los, wenn es ein neues Restaurant braucht.');
  end if;
  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  if p_place = (select place_id from public.rotation_entries where id = p_entry) then
    perform private.fail('same_place', 'Nimm ein anderes Restaurant als bisher.');
  end if;
  -- Gebremst wie beim Einwerfen: Sonst probiert jemand mit „gibt es nicht mehr“ und Ersatz durch, was noch im Topf liegt
  if private.too_many('lot', 20, '1 day') then
    perform private.fail('too_many_lots', 'Du hast in den letzten 24 Stunden zu viele Lose eingeworfen. Probier es später nochmal.');
  end if;
  insert into private.attempts (user_id, kind) values (auth.uid(), 'lot');
  update public.rotation_entries set place_id = p_place, note = btrim(p_note), state = 'drawn', updated_at = now() where id = p_entry;
  update public.meals set place_id = p_place where entry_id = p_entry returning * into v_meal;
  perform private.notify_meal(v_meal.id, 'place_replaced', p_exclude => v_meal.host_member_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.report_entry(p_entry uuid, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations;
  v_m public.group_members;
  v_meal public.meals;
  v_id uuid;
begin
  select * into v_r from public.rotations where id = (select rotation_id from public.rotation_entries where id = p_entry) for update;
  if v_r.id is null then
    perform private.fail('lot_not_found', 'Dieses Los gibt es nicht.');
  end if;
  v_m := private.my_active_member(v_r.group_id);
  if v_m.role = 'guest' then
    perform private.fail('guests_cannot', 'Gäste können das nicht.');
  end if;
  select * into v_meal from public.meals where entry_id = p_entry and status in ('planned', 'confirmed');
  if v_meal.id is null then
    perform private.fail('report_not_possible', 'Melden geht nur nach der Auslosung und bevor das Festmahl beginnt.');
  end if;
  if (select state from public.rotation_entries where id = p_entry) = 'replace' then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if p_kind not in ('no_table', 'closed', 'veto') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "kind"}');
  end if;
  if p_kind <> 'veto' and v_meal.host_member_id is distinct from v_m.id then
    perform private.fail('veto_instead', 'Das meldet nur die ausgeloste Person. Du kannst ein Veto einlegen.');
  end if;
  if exists (select 1 from public.entry_reports where entry_id = p_entry and status = 'open') then
    perform private.fail('vote_running', 'Dazu läuft schon eine Abstimmung.');
  end if;
  insert into public.entry_reports (entry_id, kind, reported_by) values (p_entry, p_kind, v_m.id)
  returning id into v_id;
  insert into public.entry_report_votes (report_id, member_id, approve) values (v_id, v_m.id, true);
  perform private.resolve_report(v_id);
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.resume_rotation(p_rotation uuid, p_submit_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.paused_at is null then
    return;  -- läuft schon wieder, zum Beispiel zweimal getippt
  end if;
  if p_submit_until is not null and v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if p_submit_until is null and v_r.pause_reason = 'empty_pot' then
    perform private.fail('deadline_missing', 'Die Frist ist vorbei. Leg zuerst eine neue fest.');
  end if;
  if p_submit_until <= now() + interval '10 minutes' then
    perform private.fail('deadline_too_soon', 'Die Frist muss mindestens {minutes} Minuten in der Zukunft liegen.', '{"minutes": 10}');
  end if;
  perform private.resume(p_rotation, p_submit_until);
end;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_invite(p_invite uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_group uuid;
begin
  select group_id into v_group from public.group_invites where id = p_invite;
  if v_group is null or not private.is_admin(v_group) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  update public.group_invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite;
end;
$function$;

CREATE OR REPLACE FUNCTION public.round_page(p_rotation uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', r.id, 'group_id', r.group_id, 'number', r.number, 'status', r.status, 'paused', r.paused_at is not null, 'started_at', r.started_at,
           'lots', (select count(*) from public.rotation_entries e where e.rotation_id = r.id and e.state = 'pot'))
      || (select jsonb_build_object('first_day', min(d.day), 'last_day', max(d.day), 'average', round(avg(d.score), 2), 'meals', coalesce(jsonb_agg(d.card order by d.number), '[]'))
            from private.done_meals(r.group_id, r.id) d)
      || jsonb_build_object('awards', private.awards(r.id))
    from public.rotations r where r.id = p_rotation and private.is_member(r.group_id)
$function$;

CREATE OR REPLACE FUNCTION public.rounds(p_group uuid)
 RETURNS TABLE(rotation_id uuid, number integer, status text, paused boolean, first_day date, last_day date, meals integer, average numeric, lots integer, hosts jsonb, best jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with d as (select d.*, max(d.member_score) over (partition by d.rotation_id) as top from private.done_meals(p_group) d),
  per as (select d.rotation_id, min(d.day) as first_day, max(d.day) as last_day, count(*)::integer as meals, round(avg(d.score), 2) as average,
                 jsonb_agg(d.card -> 'host' order by d.number) as hosts, jsonb_agg(d.card order by d.number) filter (where d.member_score = d.top) as best
            from d group by d.rotation_id)
  select r.id, r.number, r.status, r.paused_at is not null, per.first_day, per.last_day, coalesce(per.meals, 0), per.average,
         (select count(*)::integer from public.rotation_entries e where e.rotation_id = r.id and e.state = 'pot'), coalesce(per.hosts, '[]'), coalesce(per.best, '[]')
    from public.rotations r left join per on per.rotation_id = r.id
   where r.group_id = p_group and private.is_member(p_group)
   order by r.number desc
$function$;

CREATE OR REPLACE FUNCTION public.save_map_place(p_ref text, p_place jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v private.places := jsonb_populate_record(null::private.places, p_place);
  v_id uuid;
begin
  if (p_ref ~ '^(node|way|relation)/[0-9]+$') is not true then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "ref"}');
  end if;
  insert into private.places as p (provider, provider_ref, name, address, district, city, country, lat, lng, phone, website, opening_hours)
  values ('osm', p_ref, left(btrim(v.name), 160), nullif(left(btrim(v.address), 300), ''), nullif(left(btrim(v.district), 120), ''),
          nullif(left(btrim(v.city), 120), ''), case when v.country ~ '^[A-Z]{2}$' then v.country end, v.lat, v.lng,
          case when char_length(btrim(v.phone)) between 3 and 40 then btrim(v.phone) end,
          case when btrim(v.website) ~* '^https?://' and char_length(btrim(v.website)) <= 500 then btrim(v.website) end,
          nullif(left(btrim(v.opening_hours), 500), ''))
  on conflict (provider, provider_ref) where provider_ref is not null do update
     set name = excluded.name, address = coalesce(excluded.address, p.address), district = coalesce(excluded.district, p.district),
         city = coalesce(excluded.city, p.city), country = coalesce(excluded.country, p.country), lat = coalesce(excluded.lat, p.lat),
         lng = coalesce(excluded.lng, p.lng), phone = coalesce(excluded.phone, p.phone), website = coalesce(excluded.website, p.website),
         opening_hours = coalesce(excluded.opening_hours, p.opening_hours)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_solo_rating(p_place uuid, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text, p_visibility text DEFAULT NULL::text, p_rating uuid DEFAULT NULL::uuid, p_visited_on date DEFAULT NULL::date, p_content text DEFAULT NULL::text, p_look text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rating public.ratings;
  v_post public.posts;
begin
  perform private.require_setup();
  if p_visibility not in ('friends', 'private') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visibility"}');
  end if;
  if p_visited_on > (now() at time zone 'Pacific/Kiritimati')::date then
    perform private.fail('date_in_future', 'Das Datum liegt in der Zukunft.');
  end if;
  if not private.can_use_place(p_place) then
    perform private.fail('place_not_found', 'Dieses Restaurant gibt es nicht.');
  end if;
  update public.ratings
     set place_id = p_place, food = p_food, service = p_service, ambience = p_ambience, value = p_value,
         comment = btrim(p_comment), visited_on = coalesce(p_visited_on, visited_on), updated_at = now()
   where id = p_rating and user_id = auth.uid() and meal_id is null
  returning * into v_rating;
  if v_rating.id is null then
    if p_rating is not null and exists (select 1 from public.ratings where id = p_rating) then
      perform private.fail('not_your_solo_rating', 'Das geht nur bei deinem eigenen Sonderfestmahl.');
    end if;
    if p_visited_on is null then
      perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "visited_on"}');
    end if;
    insert into public.ratings (id, user_id, place_id, food, service, ambience, value, comment, visited_on)
    values (coalesce(p_rating, gen_random_uuid()), auth.uid(), p_place, p_food, p_service, p_ambience, p_value, btrim(p_comment), p_visited_on)
    returning * into v_rating;
  end if;
  select * into v_post from public.posts where rating_id = v_rating.id;
  perform private.save_post(v_rating, p_content, p_look, v_post.photo_id, coalesce(p_visibility = 'private', v_post.only_me, false));
  return v_rating.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_meal_date(p_rotation uuid, p_starts_at timestamp with time zone, p_answer_by timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_id uuid;
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status = 'finished' then
    perform private.fail('round_over', 'Diese Runde ist schon vorbei.');
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    perform private.fail('date_in_past', 'Der Termin muss in der Zukunft liegen.');
  end if;
  if p_answer_by <= now() or p_answer_by > p_starts_at then
    perform private.fail('answer_by_invalid', 'Die Frist für Antworten muss zwischen jetzt und dem Termin liegen.');
  end if;
  update public.meal_dates set status = 'cancelled' where rotation_id = v_r.id and status = 'open';
  insert into public.meal_dates (rotation_id, starts_at, answer_by, created_by)
  values (v_r.id, p_starts_at, coalesce(p_answer_by, private.default_answer_by(v_r.group_id, p_starts_at)), v_m.id)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_member_role(p_member uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members;
begin
  perform private.lock_group((select group_id from public.group_members where id = p_member));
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
  if v_m.role = p_role then
    return;
  end if;
  update public.group_members set role = p_role where id = p_member;
  if v_m.user_id <> auth.uid() then
    perform private.notify(v_m.group_id, 'role', p_members => array[p_member], p_actor => private.member_id(v_m.group_id),
      p_text => case p_role when 'admin' then 'role_given' else 'role_taken' end);
  end if;
  perform private.notify(v_m.group_id, 'role', p_actor => p_member, p_text => 'role_' || p_role,
    p_members => array(select id from public.group_members where group_id = v_m.group_id and id <> p_member and user_id <> auth.uid()));
  -- Admins sehen alle Codes. Ohne die Rolle soll die Person mit den persönlichen nichts mehr anfangen können.
  if v_m.role = 'admin' and p_role = 'member' then
    perform private.revoke_invites(v_m.group_id, p_personal => true);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_my_group_name(p_group uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.group_members
     set display_name = nullif(btrim(p_name), '')
   where id = private.member_id(p_group) and user_id = auth.uid();
  if not found then
    perform private.fail('not_in_group', 'Du bist nicht in dieser Gruppe.');
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_my_locale(p_locale text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    perform private.fail('not_signed_in', 'Bitte melde dich zuerst an.');
  end if;
  if p_locale not in ('de', 'en') then
    perform private.fail('invalid_value', 'Dieser Wert geht nicht.', '{"field": "locale"}');
  end if;
  update public.profile_private set locale = p_locale where user_id = auth.uid();
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_notification_pref(p_topic text, p_enabled boolean, p_group uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.set_rotation_deadline(p_rotation uuid, p_submit_until timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
begin
  if not private.is_admin(v_r.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if v_r.status <> 'collecting' then
    perform private.fail('pot_closed', 'Der Topf ist schon zu.');
  end if;
  if v_r.paused_at is not null then
    perform private.fail('round_paused', 'Die Runde ist pausiert.');
  end if;
  if p_submit_until is null or p_submit_until <= now() + interval '10 minutes' then
    perform private.fail('deadline_too_soon', 'Die Frist muss mindestens {minutes} Minuten in der Zukunft liegen.', '{"minutes": 10}');
  end if;
  update public.rotations set submit_until = p_submit_until, reminders_sent = private.still_sent(reminders_sent, p_submit_until)
   where id = p_rotation;
end;
$function$;

CREATE OR REPLACE FUNCTION public.share_rating(p_rating uuid, p_content text, p_look text, p_photo uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.save_post(private.lock_my_rating(p_rating), p_content, p_look, p_photo, false)
$function$;

CREATE OR REPLACE FUNCTION public.skip_drawn(p_meal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
begin
  if v_meal.host_member_id is distinct from v_m.id and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  perform private.cancel_drawn(p_meal, 'cant', 'pot', v_m.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_meal(p_meal uuid, p_participants uuid[], p_guests text[] DEFAULT '{}'::text[])
 RETURNS TABLE(guest_member_id uuid, name text, code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_meal public.meals := private.lock_meal(p_meal);
  v_m public.group_members := private.my_active_member(v_meal.group_id);
  v_host boolean := v_meal.host_member_id is not distinct from v_m.id;
  v_ids uuid[];
  v_min smallint;
  v_link private.guest_links;
begin
  if not v_host and not private.is_admin(v_meal.group_id) then
    perform private.fail('host_or_admin_only', 'Das können nur die ausgeloste Person und Admins.');
  end if;
  if v_meal.status = 'cancelled' then
    perform private.fail('feast_cancelled', 'Dieses Festmahl fällt aus.');
  elsif v_meal.status not in ('planned', 'confirmed') then
    perform private.fail('feast_already_started', 'Das Festmahl läuft schon oder ist vorbei.');
  end if;
  if exists (select 1 from public.rotation_entries where id = v_meal.entry_id and state = 'replace') then
    perform private.fail('replacement_missing', 'Für das ausgeloste Los fehlt noch ein neues Restaurant.');
  end if;
  if v_host then
    p_participants := p_participants || v_m.id;
  end if;
  v_ids := array(select id from public.group_members
                  where group_id = v_meal.group_id and status = 'active' and role <> 'guest' and id = any (p_participants));
  if exists (select 1 from unnest(p_participants) x where (x = any (v_ids)) is not true) then
    perform private.fail('person_not_in_group', 'Mindestens eine Person ist nicht in der Gruppe.');
  end if;
  select min_participants into v_min from public.groups where id = v_meal.group_id;
  if cardinality(v_ids) < v_min then
    perform private.fail('too_few', 'Ihr müsst mindestens {need} sein.', jsonb_build_object('need', v_min, 'have', cardinality(v_ids)));
  end if;

  insert into public.meal_participants (meal_id, member_id) select p_meal, unnest(v_ids);
  update public.entry_reports set status = 'rejected', resolved_at = now() where entry_id = v_meal.entry_id and status = 'open';
  update public.meals set status = 'running', started_at = now() where id = p_meal;
  foreach name in array coalesce(p_guests, '{}') loop
    v_link := private.new_guest(v_meal, name, v_m.id);
    guest_member_id := v_link.guest_member_id; name := btrim(name); code := v_link.code;
    return next;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_rotation(p_group uuid, p_submit_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.group_members := private.my_active_member(p_group);
  v_g public.groups;
  v_until timestamptz := p_submit_until;
  v_id uuid;
begin
  if not private.is_admin(v_m.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  select * into v_g from public.groups where id = p_group for no key update;
  if exists (select 1 from public.rotations where group_id = p_group and status <> 'finished') then
    perform private.fail('round_running', 'Es läuft schon eine Runde.');
  end if;
  if v_until is null then
    v_until := private.local_time(p_group, private.local_day(p_group) + v_g.default_deadline_days, v_g.default_deadline_time);
  end if;
  if v_until <= now() then
    perform private.fail('deadline_in_past', 'Die Frist muss in der Zukunft liegen.');
  end if;
  insert into public.rotations (group_id, number, submit_until, created_by)
  values (p_group,
          coalesce((select max(number) from public.rotations where group_id = p_group), 0) + 1,
          v_until, v_m.id)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_entry(p_rotation uuid, p_place uuid, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_r public.rotations := private.refresh_rotation(p_rotation);
  v_m public.group_members := private.my_active_member(v_r.group_id);
  v_e public.rotation_entries;
  v_new boolean;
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
  if v_e.state not in ('pot', 'dropped') then
    perform private.fail('lot_not_in_pot', 'Dieses Los ist nicht mehr im Topf.');
  end if;
  -- Wessen Los herausgenommen wurde, fängt neu an, auch mit demselben Restaurant
  v_new := v_e.id is null or v_e.state = 'dropped';
  if v_new or v_e.place_id is distinct from p_place then
    -- Topf zu: Ein neues Los und ein anderes Restaurant kosten ein Goldenes Ticket
    if v_r.status = 'running' then
      if (select count(*) from public.ticket_uses where rotation_id = v_r.id and member_id = v_m.id)
         >= (select tickets_per_rotation from public.groups where id = v_r.group_id) then
        perform private.fail('no_ticket_left', 'Der Topf ist zu, und du hast kein Goldenes Ticket.');
      end if;
      v_ticket := case when v_new then 'late' else 'change' end;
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
    values (v_r.id, v_m.id, v_ticket, case when not v_new then v_e.place_id end, p_place);
  end if;
  if v_e.id is null then
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, sits_out_next)
    values (v_r.id, v_m.id, p_place, btrim(p_note), v_r.status = 'running')
    returning * into v_e;
  else
    update public.rotation_entries
       set place_id = p_place, note = btrim(p_note), updated_at = now(), state = 'pot',
           submitted_at = case when v_new then now() else submitted_at end,
           sits_out_next = case when v_new then v_r.status = 'running' else sits_out_next end
     where id = v_e.id;
  end if;
  return v_e.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_guest_rating(p_code text, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_link private.guest_links;
  v_place uuid;
  v_state text;
begin
  select * into v_link from private.guest_links where code = private.clean_code(p_code);
  if v_link.id is null then
    return 'unknown';
  end if;
  v_place := (private.lock_meal(v_link.meal_id)).place_id;
  v_state := private.guest_state(v_link);
  if v_state = 'ok' then
    insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
    values (v_link.meal_id, v_link.guest_member_id, v_place, p_food, p_service, p_ambience, p_value, btrim(p_comment));
    perform private.complete_meal_if_all_rated(v_link.meal_id);
  elsif v_state = 'used' and exists (  -- dasselbe nochmal: Die Antwort kam nicht an
    select 1 from public.ratings where meal_id = v_link.meal_id and member_id = v_link.guest_member_id
       and (food, service, ambience, value, comment) = (p_food, p_service, p_ambience, p_value, btrim(p_comment))) then
    v_state := 'ok';
  end if;
  return v_state;
end;
$function$;

CREATE OR REPLACE FUNCTION public.trash_done(p_ids bigint[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from private.file_trash where id = any (p_ids) $function$;

CREATE OR REPLACE FUNCTION public.unregister_push_device(p_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.push_devices where expo_token = p_token and user_id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.unshare_rating(p_rating uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rating public.ratings := private.lock_my_rating(p_rating);
begin
  -- Ein Sonderfestmahl bleibt im eigenen Feed stehen, mit Schloss
  if v_rating.meal_id is null then
    update public.posts set only_me = true where rating_id = p_rating;
  else
    delete from public.posts where rating_id = p_rating;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_invite(p_invite uuid, p_valid_days integer, p_max_uses integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_inv public.group_invites;
begin
  select * into v_inv from public.group_invites where id = p_invite for update;
  if v_inv.id is null or not private.is_admin(v_inv.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if (p_valid_days between 1 and 90) is not true then
    perform private.fail('invite_days_invalid', 'Eine Einladung gilt 1 bis 90 Tage.');
  end if;
  if not private.invite_open(v_inv) then
    perform private.fail('invite_over', 'Diese Einladung gilt nicht mehr. Erstell einfach eine neue.');
  end if;
  update public.group_invites
     set expires_at = now() + make_interval(days => p_valid_days), max_uses = case when claims_member_id is null then p_max_uses else 1 end
   where id = p_invite;
end;
$function$;

CREATE OR REPLACE FUNCTION public.vote_report(p_report uuid, p_approve boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports := private.lock_report(p_report);
  v_m public.group_members := private.my_active_member(private.entry_group(v_rep.entry_id));
begin
  if v_m.role = 'guest' then
    perform private.fail('guests_cannot', 'Gäste können das nicht.');
  end if;
  if v_rep.status <> 'open' or v_rep.created_at <= now() - interval '24 hours' then
    perform private.fail('vote_over', 'Diese Abstimmung ist schon vorbei.');
  end if;
  insert into public.entry_report_votes (report_id, member_id, approve)
  values (p_report, v_m.id, coalesce(p_approve, false))
  on conflict (report_id, member_id) do update set approve = excluded.approve, voted_at = now();
  perform private.resolve_report(p_report);
  return (select status from public.entry_reports where id = p_report);
end;
$function$;

CREATE OR REPLACE FUNCTION public.withdraw_report(p_report uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_rep public.entry_reports := private.lock_report(p_report);
  v_m public.group_members := private.my_active_member(private.entry_group(v_rep.entry_id));
begin
  if v_rep.reported_by is distinct from v_m.id then
    perform private.fail('not_your_report', 'Zurückziehen kann nur, wer gemeldet hat.');
  end if;
  if v_rep.status <> 'open' then
    perform private.fail('vote_over', 'Diese Abstimmung ist schon vorbei.');
  end if;
  update public.entry_reports set status = 'rejected', resolved_at = now() where id = p_report;
end;
$function$;
