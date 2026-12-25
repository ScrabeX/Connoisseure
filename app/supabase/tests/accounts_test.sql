-- Schritt 27: Profil anlegen, Konto löschen, Dateien aufräumen. Basis: stub_supabase.sql + alle Migrationen.
\ir round_helpers.sql
create function pg_temp.new_user(i int, meta jsonb) returns text language sql as $$
  insert into auth.users (id, email, raw_user_meta_data) values (pg_temp.u(i), 'neu' || i || '@test', meta);
  select p.display_name || '|' || x.locale || '|' || (x.setup_done_at is not null) from public.profiles p join public.profile_private x on x.user_id = p.id where p.id = pg_temp.u(i) $$;

-- name_from_google, name_from_apple: Wie die Anmeldung den Namen mitgibt. Apple schickt oft gar keinen, dann fragt die App.
do $$ begin
  perform pg_temp.equal(pg_temp.new_user(7, '{"full_name": "Mara Beispiel", "name": "Mara Beispiel", "avatar_url": "https://x"}'), 'Mara Beispiel|de|false', 'Google');
  perform pg_temp.equal(pg_temp.new_user(8, '{"name": "  Ein sehr langer Name mit mehr als dreißig Zeichen  ", "locale": "en-GB"}'), 'Ein sehr langer Name mit mehr|en|false', 'zu lang, Englisch');
  perform pg_temp.equal(pg_temp.new_user(9, '{"display_name": " ", "locale": "fr"}'), 'Neu|de|false', 'kein Name, Sprache unbekannt');
end $$;

-- cannot_join_before_consent: Vor der Zustimmung geht nichts, was andere sehen
select pg_temp.as_user(1);
insert into t values ('g', pg_temp.act(1, $$create_group('Zustimmung')$$)); insert into t values ('inv', pg_temp.act(1, $$create_invite(pg_temp.v('g'))$$));
select pg_temp.refused(7, $$create_group('X')$$, 'setup_missing');
select pg_temp.refused(7, $$join_group(pg_temp.s('inv'))$$, 'setup_missing');
select pg_temp.refused(7, $$save_solo_rating(pg_temp.v('p1'), 5, 5, 5, 5, 'x')$$, 'setup_missing');
select pg_temp.refused(7, $$add_friend_by_code('AAAAAAAA')$$, 'setup_missing');
-- Wer den Code weitergegeben hat, kann schon eine Anfrage haben. Annehmen geht erst danach, ablehnen immer.
select pg_temp.act(i, format('add_friend_by_code(%L)', (select friend_code from public.profile_private where user_id = pg_temp.u(7)))) from generate_series(1, 2) i;
select pg_temp.refused(7, $$answer_friend(pg_temp.u(1), true)$$, 'setup_missing');
select pg_temp.act(7, $$answer_friend(pg_temp.u(2), false)$$);
do $$ begin assert (pg_temp.act(7, $c$preview_invite(pg_temp.s('inv'))$c$)::jsonb) ->> 'state' = 'ok', 'die Einladung ansehen geht'; end $$;
select pg_temp.refused(7, $$finish_setup('Mara', null)$$, 'terms_missing');
select pg_temp.refused(0, $$finish_setup('Mara', '2027-01')$$, 'profile_not_found');
select pg_temp.refused(7, $$finish_setup('Mara', ' ')$$, 'terms_missing');
select pg_temp.refused(7, $$finish_setup('   ', '2027-01')$$, 'profiles_display_name_check');
-- An der Zustimmung vorbei geht es auch von Hand nicht
select pg_temp.as_user(7); set role authenticated;
select pg_temp.expect_error($$update public.profile_private set setup_done_at = now()$$, 'permission denied');
select pg_temp.expect_error($$update public.profile_private set terms_version = 'x'$$, 'permission denied');
reset role;
select pg_temp.act(7, $$finish_setup(' Mara ', '2027-01')$$);
do $$ begin
  perform pg_temp.equal((select p.display_name || '|' || x.terms_version || '|' || (x.terms_accepted_at = x.setup_done_at) from public.profiles p join public.profile_private x on x.user_id = p.id where p.id = pg_temp.u(7)), 'Mara|2027-01|true', 'Zustimmung mit Zeitpunkt');
end $$;
select pg_temp.act(7, $$join_group(pg_temp.s('inv'))$$);
-- Neue Bedingungen: noch mal zustimmen, der Anfang bleibt
update public.profile_private set setup_done_at = now() - interval '1 year', terms_accepted_at = now() - interval '1 year' where user_id = pg_temp.u(7);
select pg_temp.act(7, $$finish_setup('Mara', '2028-01')$$);
do $$ begin
  assert (select terms_version = '2028-01' and terms_accepted_at > now() - interval '1 minute' and setup_done_at < now() - interval '300 days' from public.profile_private where user_id = pg_temp.u(7)), 'neue Bedingungen';
end $$;

-- Dateien: Was aus der Datenbank verschwindet, kommt in den Papierkorb (deleted_files_are_queued)
create function pg_temp.trash() returns text language sql as $$
  with x as (delete from private.file_trash returning *) select coalesce(string_agg(bucket || ':' || replace(replace(replace(path, pg_temp.s('g'), 'G'), pg_temp.u(2)::text, 'U2'), pg_temp.u(7)::text, 'U7'), ', ' order by bucket, path), '') from x $$;
create function pg_temp.file(p_bucket text, p_name text, p_owner int, p_age interval default '2 days') returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner, owner_id, created_at) values (p_bucket, p_name, pg_temp.u(p_owner), pg_temp.u(p_owner)::text, now() - p_age) $$;
select pg_temp.new_round(4);
update public.profiles set avatar_path = pg_temp.u(2) || '/eins.jpg' where id = pg_temp.u(2);
update public.groups set avatar_path = 'groups/' || pg_temp.s('g') || '/a.jpg' where id = pg_temp.v('g');
do $$ begin perform pg_temp.equal(pg_temp.trash(), '', 'das erste Bild'); end $$;
update public.profiles set avatar_path = pg_temp.u(2) || '/zwei.jpg' where id = pg_temp.u(2);
update public.profiles set display_name = 'U2' where id = pg_temp.u(2);
update public.groups set avatar_path = null where id = pg_temp.v('g');
do $$ begin perform pg_temp.equal(pg_temp.trash(), 'avatars:U2/eins.jpg, avatars:groups/G/a.jpg', 'ausgetauscht'); end $$;
-- Den Pfad schreibt die App selbst. Wer dort das Bild von jemand anderem einträgt und wieder austauscht, löscht es damit nicht.
update public.profiles set avatar_path = pg_temp.u(2) || '/zwei.jpg' where id = pg_temp.u(3);
update public.profiles set avatar_path = null where id = pg_temp.u(3);
do $$ begin perform pg_temp.equal(pg_temp.trash(), '', 'fremdes Bild'); end $$;
-- Umgekehrt bleibt ein gelöschtes Bild auch dann nicht liegen, wenn jemand anderes oder eine Gruppe es eingetragen hat (unten)
update public.profiles set avatar_path = pg_temp.u(2) || '/zwei.jpg' where id = pg_temp.u(3);
update public.groups set avatar_path = pg_temp.u(2) || '/zwei.jpg' where id = pg_temp.v('g');

-- Ein Abend mit Fotos, dazu ein eigenes Sonderfestmahl
select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2)])$$);
create function pg_temp.add(i int, p_folder text, p_call text) returns uuid language plpgsql as $$
declare v_file text := p_folder || '/' || gen_random_uuid();
begin
  perform pg_temp.file('photos', v_file || '.jpg', i), pg_temp.file('photos', v_file || '_t.jpg', i);
  return pg_temp.act(i, format(p_call, v_file || '.jpg', v_file || '_t.jpg'))::uuid;
end $$;
insert into t values ('f1', pg_temp.add(1, 'meals/' || pg_temp.s('m'), 'add_meal_photo(pg_temp.v(''m''), %L, %L)')), ('f2', pg_temp.add(2, 'meals/' || pg_temp.s('m'), 'add_meal_photo(pg_temp.v(''m''), %L, %L)'));
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'von U1')$$), pg_temp.act(2, $$rate_meal(pg_temp.v('m'), 5, 5, 5, 5, 'von U2')$$);
insert into t values ('solo', pg_temp.act(2, $$save_solo_rating(pg_temp.v('p2'), 5, 5, 5, 5, 'allein', p_visited_on => '2026-12-20')$$));
insert into t values ('f3', pg_temp.add(2, 'solo/' || pg_temp.s('solo'), 'add_solo_photo(pg_temp.v(''solo''), %L, %L)'));
select pg_temp.act(1, $$delete_photo(pg_temp.v('f1'))$$);
do $$ begin assert pg_temp.trash() ~ '^photos:meals/.*\.jpg, photos:meals/.*_t\.jpg$', 'Foto gelöscht: Bild und Vorschau'; end $$;

-- deleted_account_leaves_no_personal_row, ratings_stay_without_name. U2 hat von allem etwas: Freunde, Gerät, Merkliste, Schalter, Post.
select pg_temp.as_user(1); insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values (pg_temp.u(1), pg_temp.u(2), pg_temp.u(2), 'accepted', now());
-- Was Supabase Auth mitschreibt, enthält die Mail-Adresse
insert into auth.audit_log_entries (id, payload, created_at) values (gen_random_uuid(), json_build_object('actor_id', pg_temp.u(2), 'actor_username', 'u2@test'), now()),
  (gen_random_uuid(), json_build_object('actor_id', pg_temp.u(1), 'actor_username', 'u1@test'), now()), (gen_random_uuid(), json_build_object('actor_id', pg_temp.u(1), 'actor_username', 'u1@test'), now() - interval '31 days');
select pg_temp.act(2, $$register_push_device('ExponentPushToken[u2]', 'ios')$$), pg_temp.act(2, $$set_notification_pref('nudged', false)$$), pg_temp.act(2, $$create_place('Geheimer Hof')$$);
select pg_temp.act(2, $$share_rating((select id from public.ratings where user_id = auth.uid() and meal_id is not null), 'rating', 'green')$$);
insert into public.saved_places (user_id, place_id) values (pg_temp.u(2), pg_temp.v('p3'));
select pg_temp.file('avatars', pg_temp.u(2) || '/zwei.jpg', 2), pg_temp.file('avatars', pg_temp.u(2) || '/nie benutzt.jpg', 2), pg_temp.file('avatars', 'groups/' || pg_temp.s('g') || '/a.jpg', 2);
create function pg_temp.rows_about(p_user text) returns text language plpgsql as $$
declare v_table regclass; v_n int; v text := '';
begin
  for v_table in select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and n.nspname in ('public', 'private', 'auth', 'storage') order by n.nspname, c.relname loop
    execute format('select count(*) from %s x where to_jsonb(x)::text ilike $1', v_table) into v_n using '%' || p_user || '%';
    if v_n > 0 then v := v || format('%s (%s) ', v_table, v_n); end if;
  end loop;
  return v;
end $$;
delete from private.file_trash;
do $$ begin assert pg_temp.rows_about(pg_temp.u(2)::text) ~ 'storage.objects .*' and pg_temp.rows_about(pg_temp.u(2)::text) ~ 'push_devices', 'der Test sucht richtig'; end $$;
select pg_temp.act(2, 'delete_my_account()');
do $$
declare v text;
begin
  -- Nur der Papierkorb kennt noch den Ordner der Person, bis die Bilder wirklich weg sind (und U3 und die Gruppe, siehe oben)
  perform pg_temp.equal(pg_temp.rows_about(pg_temp.u(2)::text), 'private.file_trash (2) groups (1) profiles (1) storage.objects (2) ', 'Spuren des Kontos');
  assert (select bool_and(bucket_id = 'avatars' and owner is null and owner_id is null) from storage.objects where name like pg_temp.u(2) || '%'), 'nur die Bilder im eigenen Ordner';
  assert (select count(*) from storage.objects where bucket_id = 'photos' and owner_id is not null and name like 'meals/%') = 2, 'fremde Fotos gehören weiter den anderen';
  assert (select count(*) from public.claim_trash()) = 4, 'auch das Bild, das U3 und die Gruppe noch eingetragen haben';
  v := pg_temp.trash();
  assert v ~ '^avatars:U2/nie benutzt.jpg, avatars:U2/zwei.jpg, photos:solo/.*\.jpg, photos:solo/.*_t\.jpg$', 'im Papierkorb: ' || v;
  assert (select count(*) from public.photos where meal_id = pg_temp.v('m')) = 1, 'Foto vom gemeinsamen Festmahl bleibt';
  perform pg_temp.equal((select string_agg(private.member_name(member_id) || ' ' || comment, ', ' order by comment) from public.ratings where meal_id = pg_temp.v('m')), 'U1 von U1, Gelöschter User von U2', 'Bewertung ohne Namen');
end $$;
update public.groups set avatar_path = 'groups/' || id || '/a.jpg' where id = pg_temp.v('g'); delete from private.file_trash;
-- Letzte Person weg: Das Bild der Gruppe geht mit, auch die Fotos ihrer Festmahle
select pg_temp.act(i, 'leave_group(pg_temp.v(''g''))') from generate_series(3, 4) i;
select pg_temp.act(1, 'leave_group(pg_temp.v(''g''))');
do $$ declare v text := pg_temp.trash(); begin
  assert v ~ '^avatars:groups/G/a.jpg, photos:meals/.*\.jpg, photos:meals/.*_t\.jpg$', 'Gruppe weg: ' || v;
end $$;

-- Der Papierkorb: abholen, bestätigen, bei Fehlern später noch mal
delete from storage.objects;
insert into private.file_trash (bucket, path) values ('photos', 'meals/x/1.jpg'), ('avatars', pg_temp.u(3) || '/neu.jpg');
update public.profiles set avatar_path = pg_temp.u(3) || '/neu.jpg' where id = pg_temp.u(3);  -- wieder in Gebrauch
do $$
declare v record;
begin
  select * into v from public.claim_trash();
  perform pg_temp.equal(v.bucket || '|' || v.path, 'photos|meals/x/1.jpg', 'nur was niemand benutzt');
  assert (select count(*) from public.claim_trash()) = 0, 'erst später wieder';
  assert (select count(*) from private.file_trash) = 1, 'bis zur Bestätigung bleibt es liegen';
  update private.file_trash set due_at = now();
  assert (select count(*) from public.claim_trash()) = 1, 'zweiter Versuch';
  assert (select tries from private.file_trash) = 2 and (select due_at from private.file_trash) > now() + interval '1 hour', 'danach länger warten';
  perform public.trash_done(array[v.id]);
  assert not exists (select 1 from private.file_trash), 'erledigt';
end $$;
-- Einmal am Tag: Dateien ohne Eintrag (hochgeladen, nie benutzt) nach 24 Stunden, und Orte von Hand, die niemand mehr hat
select pg_temp.file('photos', 'meals/y/verwaist.jpg', 1, '25 hours'), pg_temp.file('photos', 'meals/y/frisch.jpg', 1, '23 hours'), pg_temp.file('avatars', pg_temp.u(3) || '/neu.jpg', 3), pg_temp.file('avatars', pg_temp.u(3) || '/alt.jpg', 3);
insert into t values ('Hof', (select id::text from private.places where name = 'Geheimer Hof'));
select pg_temp.as_user(3); insert into t values ('Meins', pg_temp.place('Mein Hof'));
select private.daily_cleanup();
do $$ begin
  assert (select count(*) from auth.audit_log_entries) = 1, 'Protokoll der Anmeldungen: 30 Tage';
  perform pg_temp.equal(replace(pg_temp.trash(), pg_temp.u(3)::text, 'U3'), 'avatars:U3/alt.jpg, photos:meals/y/verwaist.jpg', 'verwaiste Dateien');
  assert not exists (select 1 from private.places where id = pg_temp.v('Hof')) and exists (select 1 from private.places where id = pg_temp.v('Meins')) and exists (select 1 from private.places where id = pg_temp.v('p6')), 'Orte ohne Besitz';
end $$;

-- Die Uhr weckt die Function nur, wenn etwas zu löschen ist
insert into vault.secrets (name, secret) values ('project_url', 'https://test'), ('push_cron_secret', 'geheim') on conflict (name) do nothing;
delete from net.calls;
do $$
declare v_job text := (select command from cron.job where jobname = 'file-cleanup');
begin
  execute v_job;
  assert not exists (select 1 from net.calls), 'nichts zu tun';
  insert into private.file_trash (bucket, path) values ('photos', 'x');
  execute v_job;
  assert (select url || (headers ->> 'x-push-secret') from net.calls) = private.function_url('cleanup') || private.push_secret(), 'geweckt';
end $$;
-- Nur der Server räumt auf
select pg_temp.as_user(1); set role authenticated;
select pg_temp.expect_error('select * from public.claim_trash()', 'permission denied');
select pg_temp.expect_error('select public.trash_done(array[1]::bigint[])', 'permission denied');
reset role;

select 'ALLE TESTS OK';
