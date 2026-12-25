-- Schritt 19: Ein Abend mit sieben Leuten, einem Gast und einer fehlenden Bewertung liefert dieselben Noten wie die Rechnung von
-- Hand. Dazu Fotos, Grenzwerte und wer wann was sieht.
insert into auth.users (id, raw_user_meta_data) values ('00000000-0000-0000-0000-000000000007', '{"display_name": "U7"}');
\ir round_helpers.sql

create function pg_temp.uuid(i int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
-- photo(1, 5): U1 trägt Foto 5 zum Festmahl v('m') ein, die Nummer steckt im Dateinamen
create function pg_temp.photo_call(i int, n int) returns text language sql as $$
  select format('add_meal_photo(%L, %L, %L, ''main'')', pg_temp.v('m'), 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(n) || '.jpg',
                'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(n) || '_t.jpg') $$;
create function pg_temp.photo(i int, n int) returns text language sql as $$ select pg_temp.with_files(i, pg_temp.photo_call(i, n)) $$;
-- Was U<i> auf eine Abfrage mit einem Wert bekommt
create function pg_temp.sees(i int, query text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated; execute query into v; reset role; return v;
end $$;
create function pg_temp.upload(i int, p_name text) returns text language plpgsql as $$
begin
  perform pg_temp.as_user(i); set local role authenticated;
  insert into storage.objects (bucket_id, name, owner_id) values ('photos', p_name, pg_temp.u(i)::text);
  reset role; return 'ok';
exception when insufficient_privilege then return 'nein';
end $$;

-- score_by_hand
do $$ begin
  perform pg_temp.equal(round(private.score(5, 3, 4, 4, '{3,1,1,1}'), 2), 4.33, '5/3/4/4 bei 3/1/1/1');
  perform pg_temp.equal(private.score(5, 3, 4, 4, '{0,1,0,0}'), 3::numeric, 'nur der Service zählt');
end $$;

-- 1. Der Abend: U2 ist ausgelost, alle sieben sind da, die Oma kommt mit
select pg_temp.new_round(7); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
create function pg_temp.everyone(variadic who int[]) returns text language sql as $$ select format('array[%s]::uuid[]', string_agg(quote_literal(pg_temp.mem(i)), ',')) from unnest(who) i $$;
select pg_temp.refused(2, format('start_meal(pg_temp.v(''m''), %s, array[''Oma'', '' ''])', pg_temp.everyone(1, 3)), 'guest_name_invalid', '{"max": 20}');
select pg_temp.refused(2, format('start_meal(pg_temp.v(''m''), %s, array[''Oma'', ''oma ''])', pg_temp.everyone(1, 3)), 'guest_name_taken', '{"name": "oma"}');
select pg_temp.refused(3, pg_temp.photo_call(3, 1), 'feast_not_started');
select pg_temp.as_user(2); set role authenticated;
insert into t select unnest(array['oma', 'code']), unnest(array[guest_member_id::text, code])
  from public.start_meal(pg_temp.v('m'), (select array_agg(pg_temp.mem(i)) from generate_series(1, 7) i), array['Oma']);
reset role;
select pg_temp.refused(2, $$add_meal_guest(pg_temp.v('m'), 'OMA')$$, 'guest_name_taken');
select pg_temp.refused(2, $$add_meal_guest(pg_temp.v('m'), 'Ein ziemlich langer Name')$$, 'guest_name_invalid', '{"max": 20}');

-- photo_before_rating_is_visible_to_group
do $$ begin
  perform pg_temp.equal(pg_temp.upload(7, 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(1) || '.jpg'), 'ok', 'U7 lädt hoch');
  perform pg_temp.equal(pg_temp.photo(7, 1), pg_temp.uuid(1)::text, 'Foto vor der Bewertung');
  perform pg_temp.equal(pg_temp.photo(7, 1), pg_temp.uuid(1)::text, 'nochmal senden ist dasselbe Foto');
  perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from public.photos'), '1', 'die Gruppe sieht es sofort');
  perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from storage.objects'), '1', 'und die Datei');
end $$;

-- Wie von Hand: U1 4,3333 · U2 4 · U3 3,3333 · U4 4,0833 · U5 2 · U6 5 · Oma 3,8333, U7 fehlt
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 5, 3, 4, 4, ' von U1 ')$$);
do $$ begin  -- raters_visible_without_scores
  perform pg_temp.equal(pg_temp.sees(7, 'select concat_ws('' '', count(*), string_agg(member_id::text, '' '') filter (where rated_at is not null)) from public.meal_raters(pg_temp.v(''m''))'), '8 ' || pg_temp.mem(1), 'U7 sieht, wer schon hat');
  perform pg_temp.equal(pg_temp.sees(7, 'select count(*) from public.ratings'), '0', 'aber keine Note');
  perform pg_temp.equal(pg_temp.sees(7, 'select count(*) from public.meal_scores'), '0', 'und keine Gruppennote');
  perform pg_temp.equal(pg_temp.sees(1, 'select score from public.meal_scores'), '4.33', 'U1 sieht den Zwischenstand');
end $$;
select pg_temp.act(2, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'von U2')$$), pg_temp.act(3, $$rate_meal(pg_temp.v('m'), 3.5, 3, 2.5, 4, 'von U3')$$),
       pg_temp.act(4, $$rate_meal(pg_temp.v('m'), 4.5, 4, 4, 3, 'von U4')$$), pg_temp.act(5, $$rate_meal(pg_temp.v('m'), 2, 2, 3, 1, 'von U5')$$),
       pg_temp.act(6, $$rate_meal(pg_temp.v('m'), 5, 5, 5, 5, 'von U6')$$);
set role anon; select public.submit_guest_rating(pg_temp.s('code'), 4, 3.5, 4.5, 3, 'von Oma'); reset role;

-- rating_twice_same_is_fine, rating_twice_different_is_refused
insert into t values ('note1', pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 5, 3, 4, 4, 'von U1')$$));
select pg_temp.refused(1, $$rate_meal(pg_temp.v('m'), 5, 3, 4, 4.5, 'von U1')$$, 'already_rated');
select pg_temp.refused(1, $$rate_meal(pg_temp.v('m'), 5, 3, 4, 4, 'doch anders')$$, 'already_rated');

-- Ein Admin schließt ab: Alle bekommen die Gruppennote, und sie stimmt überall
delete from public.notifications; select pg_temp.act(1, $$finish_meal(pg_temp.v('m'))$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('feast_closed'), '1234567: Festmahl abgeschlossen / Ort 2: Gruppennote 3,8. Die Noten sind aufgedeckt.', 'feast_closed');
  perform pg_temp.equal(pg_temp.sees(7, 'select concat_ws('' '', score, member_score, ratings, guests) from public.meal_scores'), '3.80 3.79 7 1', 'Note mit und ohne Gast');
  perform pg_temp.equal(pg_temp.sees(7, 'select concat_ws('' '', score, ranking_score, ratings) from public.group_place_scores(pg_temp.v(''g''))'), '3.80 3.79 7', 'Rangliste');
  perform pg_temp.equal(pg_temp.sees(7, 'select concat_ws('' '', avg_given, strictness) from public.group_member_stats(pg_temp.v(''g'')) where name = ''U1'''), '4.33 0.65', 'U1 gibt mehr als die anderen');
  perform pg_temp.equal(pg_temp.sees(7, 'select pick_score from public.group_member_stats(pg_temp.v(''g'')) where name = ''U2'''), '3.79', 'der Vorschlag von U2');
  perform pg_temp.equal(pg_temp.sees(1, 'select avg_given from public.my_stats()'), '4.33', 'mein Schnitt');
end $$;
-- rating_after_finish_is_refused. Wer dasselbe nochmal schickt, weil die Antwort nicht ankam, bekommt sie jetzt.
select pg_temp.refused(7, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'zu spät')$$, 'feast_not_running');
do $$ begin perform pg_temp.equal(pg_temp.act(1, $c$rate_meal(pg_temp.v('m'), 5, 3, 4, 4, 'von U1')$c$), pg_temp.s('note1'), 'dieselbe Bewertung'); end $$;

-- finished_score_survives_new_weights: Fertige Noten bleiben, auch in jeder Statistik
select pg_temp.as_user(1); set role authenticated;
update public.groups set weight_food = 0, weight_service = 5, weight_ambience = 0, weight_value = 0 where id = pg_temp.v('g');
reset role;
do $$ begin
  perform pg_temp.equal(pg_temp.sees(1, 'select score from public.meal_scores'), '3.80', 'die Note bleibt');
  perform pg_temp.equal(pg_temp.sees(1, 'select ranking_score from public.group_place_scores(pg_temp.v(''g''))'), '3.79', 'die Rangliste bleibt');
  perform pg_temp.equal(pg_temp.sees(1, 'select avg_given from public.group_member_stats(pg_temp.v(''g'')) where name = ''U1'''), '4.33', 'die Statistik bleibt');
  perform pg_temp.equal(pg_temp.sees(1, 'select avg_given from public.my_stats()'), '4.33', 'mein Schnitt bleibt');
end $$;
-- weights_all_zero_refused und die anderen Regeln
set role authenticated;
select pg_temp.expect_error(format('update public.groups set %s', x), 'check') from unnest(array['weight_service = 0', 'weight_food = 6',
  'default_deadline_days = 31', 'reminder_offsets = array[interval ''5 hours'']']) x;
update public.groups set reminder_offsets = array['3 days', '6 hours']::interval[], default_deadline_days = 30;
reset role;

-- photo_after_finish_is_allowed, seventh_photo_is_refused
select pg_temp.photo(7, n) from generate_series(2, 6) n;
select pg_temp.refused(7, pg_temp.photo_call(7, 7), 'too_many_photos', '{"max": 6}');
update public.groups set premium_until = now() + interval '1 day'; select pg_temp.photo(7, 7);
-- Löschen darf nur, wer es hochgeladen hat, auch kein Admin. Fremde Fotos gehören niemand anderem.
select pg_temp.refused(1, format('delete_photo(%L)', pg_temp.uuid(7)), 'not_your_photo');
select pg_temp.refused(1, pg_temp.photo_call(1, 1), 'photo_path_invalid');
select pg_temp.act(7, format('delete_photo(%L)', pg_temp.uuid(7)));
do $$ begin perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from public.photos'), '6', 'Foto 7 ist weg'); end $$;
-- Name und Ordner müssen zusammenpassen
select pg_temp.refused(7, format('add_meal_photo(pg_temp.v(''m''), %L, %L)', a, b), 'photo_path_invalid')
  from (values ('fremd/x.jpg', 'fremd/x_t.jpg'), (null, null),
               ('meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(9) || '.png', 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(9) || '_t.jpg'),
               ('meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(9) || '.jpg', 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(8) || '_t.jpg'),
               ('meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(9) || '.jpg', null),
               ('meals/' || pg_temp.v('r') || '/' || pg_temp.uuid(9) || '.jpg', 'meals/' || pg_temp.v('r') || '/' || pg_temp.uuid(9) || '_t.jpg')) x (a, b);

-- 2. Zweite Runde ohne U3 und U4: Wer nicht dabei war, sieht die Noten erst am Ende und kann keine Fotos hochladen
insert into t values ('erstes', pg_temp.v('m'));
delete from t where k = 'r'; insert into t values ('r', pg_temp.act(1, $$start_rotation(pg_temp.v('g'))$$));
select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, format('start_meal(pg_temp.v(''m''), %s)', pg_temp.everyone(1)));
select pg_temp.act(2, $$rate_meal(pg_temp.v('m'), 5, 2, 5, 5, 'von U2')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sees(3, 'select count(*) from public.ratings where meal_id = pg_temp.v(''m'')'), '0', 'U3 war nicht da');
  perform pg_temp.equal(pg_temp.sees(2, 'select score from public.meal_scores where meal_id = pg_temp.v(''m'')'), '2.00', 'gleich mit den neuen Gewichten');
end $$;
select pg_temp.refused(3, pg_temp.photo_call(3, 11), 'photo_not_at_feast');    -- photo_by_absent_member_is_refused
select pg_temp.refused(3, $$rate_meal(pg_temp.v('m'), 5, 2, 5, 5, 'x')$$, 'not_at_feast');
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 5, 4, 5, 5, 'von U1')$$);
do $$ begin  -- absent_member_sees_scores_after_finish: Alle haben bewertet, also ist Schluss
  perform pg_temp.equal(pg_temp.sees(3, 'select score from public.meal_scores where meal_id = pg_temp.v(''m'')'), '3.00', 'U3 sieht die Note am Ende');
  perform pg_temp.equal(pg_temp.sees(3, 'select score from public.meal_scores where meal_id = pg_temp.v(''erstes'')'), '3.80', 'jedes mit seinen Gewichten');
  perform pg_temp.equal((select pick_score from public.group_member_stats(pg_temp.v('g')) where name = 'U2'), 3.40, 'Mittel aus 3,79 und 3,00');
end $$;
select pg_temp.refused(3, pg_temp.photo_call(3, 11), 'photo_not_at_feast');
-- Wer geht, lässt die Fotos da, kann aber keine neuen mehr hochladen
update t set v = pg_temp.s('erstes') where k = 'm'; select pg_temp.act(7, $$leave_group(pg_temp.v('g'))$$);
select pg_temp.refused(7, pg_temp.photo_call(7, 12), 'photo_not_at_feast');
do $$ begin perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from public.photos'), '6', 'die Fotos bleiben'); end $$;

-- 3. outsider_cannot_upload_or_read_file
do $$
declare
  v_folder text := 'meals/' || pg_temp.v('m') || '/';
begin
  update public.group_members set status = 'left', left_at = now(), user_id = null, display_name = 'Weg' where id = pg_temp.mem(6);
  perform pg_temp.equal(pg_temp.sees(6, 'select count(*) from storage.objects'), '0', 'U6 sieht keine Datei');
  perform pg_temp.equal(pg_temp.sees(6, 'select count(*) from public.photos'), '0', 'und kein Foto');
  perform pg_temp.equal(pg_temp.upload(6, v_folder || pg_temp.uuid(20) || '.jpg'), 'nein', 'und lädt nichts hoch');
  perform pg_temp.equal(pg_temp.upload(1, 'meals/' || pg_temp.uuid(1) || '/' || pg_temp.uuid(20) || '.jpg'), 'nein', 'kein Festmahl');
  perform pg_temp.equal(pg_temp.upload(1, v_folder || 'x.jpg'), 'nein', 'falscher Name');
  perform pg_temp.equal(pg_temp.upload(1, v_folder || pg_temp.uuid(20) || '_t.webp'), 'ok', 'U1 war dabei');
  -- Löschen: nur die eigenen Dateien
  perform pg_temp.as_user(1); set local role authenticated; delete from storage.objects; reset role;
  perform pg_temp.equal((select string_agg(right(owner_id, 1), '') from storage.objects), '7', 'nur die Datei von U1 ist weg');
  -- Niemand füllt den Speicher mit Dateien, zu denen kein Foto gehört
  insert into storage.objects (bucket_id, name, owner_id) select 'photos', v_folder || gen_random_uuid() || '.jpg', pg_temp.u(1)::text from generate_series(1, 40);
  perform pg_temp.equal(pg_temp.upload(1, v_folder || pg_temp.uuid(21) || '.jpg'), 'nein', 'genug Dateien');
end $$;

-- 4. Sonderfestmahl: eigene Fotos, höchstens 6, sonst sieht sie niemand
select pg_temp.as_user(3); set role authenticated;
insert into t values ('solo', public.save_solo_rating(pg_temp.v('p3'), 4, 4, 4, 4, 'allein', p_visited_on => '2026-12-20'));
reset role;
create function pg_temp.solo_call(n int) returns text language sql as $$
  select format('add_solo_photo(%L, %L, %L)', pg_temp.v('solo'), 'solo/' || pg_temp.v('solo') || '/' || pg_temp.uuid(n) || '.webp',
                'solo/' || pg_temp.v('solo') || '/' || pg_temp.uuid(n) || '_t.webp') $$;
select pg_temp.refused(3, pg_temp.solo_call(30), 'photo_missing');  -- eingetragen wird nur, was wirklich hochgeladen ist
select pg_temp.with_files(3, pg_temp.solo_call(n)) from generate_series(30, 35) n;
select pg_temp.refused(3, pg_temp.solo_call(36), 'too_many_photos', '{"max": 6}');
select pg_temp.refused(1, pg_temp.solo_call(36), 'not_your_solo_rating');
do $$ begin
  perform pg_temp.equal(pg_temp.act(3, pg_temp.solo_call(30)), pg_temp.uuid(30)::text, 'nochmal senden geht');
  perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from public.photos where rating_id is not null'), '0', 'nur U3 sieht sie');
  perform pg_temp.equal(pg_temp.upload(3, 'solo/' || pg_temp.v('solo') || '/' || pg_temp.uuid(37) || '.webp'), 'ok', 'U3 lädt hoch');
  perform pg_temp.equal(pg_temp.upload(1, 'solo/' || pg_temp.v('solo') || '/' || pg_temp.uuid(38) || '.webp'), 'nein', 'U1 nicht');
end $$;
select pg_temp.refused(3, format('add_meal_photo(%L, ''x'', ''x'')', pg_temp.uuid(1)), 'feast_not_found');

-- 5. Grenzwerte
select pg_temp.as_user(3); set role authenticated;
select pg_temp.expect_error(format('select public.save_solo_rating(pg_temp.v(''p3''), %s, 4, 4, 4, %L, p_visited_on => ''2026-12-20'')', a, b), 'check')
  from (values ('0', 'x'), ('5.5', 'x'), ('4', repeat('x', 1001)), ('4', ' ')) x (a, b);
select public.save_solo_rating(pg_temp.v('p3'), 0.5, 5, 5, 5, repeat('x', 500), p_visited_on => '2026-12-20');
select pg_temp.expect_error($$update public.profiles set display_name = repeat('x', 31) where id = auth.uid()$$, 'check');
insert into public.saved_places (user_id, place_id, note) values (auth.uid(), pg_temp.v('p3'), repeat('x', 140));
select pg_temp.expect_error($$update public.saved_places set note = repeat('x', 281)$$, 'check');
reset role;
insert into t values ('inv', pg_temp.act(1, $$create_invite(pg_temp.v('g'))$$));
do $$ begin perform pg_temp.near((select max(expires_at) from public.group_invites), now() + interval '7 days', 'Einladung gilt 7 Tage'); end $$;
select pg_temp.as_user(1); set role authenticated; select pg_temp.expect_error($$select public.create_invite(pg_temp.v('g'), p_max_uses => 100)$$, 'check'); reset role;
insert into auth.users (id, raw_user_meta_data) values (pg_temp.u(8), jsonb_build_object('display_name', repeat('x', 29) || ' yz'));
do $$ begin perform pg_temp.equal((select display_name from public.profiles where id = pg_temp.u(8)), repeat('x', 29), 'Name von Google wird gekürzt'); end $$;

\echo 'ALLE TESTS OK'
