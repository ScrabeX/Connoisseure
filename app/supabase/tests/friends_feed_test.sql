-- Schritt 23: Freunde sehen im Feed genau das, was jemand geteilt hat, und sonst nichts
\ir round_helpers.sql

create function pg_temp.uuid(i int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000' || lpad(i::text, 2, '0'))::uuid $$;
create function pg_temp.sees(i int, query text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated; execute query into v; reset role; return v;
end $$;
-- Der Feed von U<i>, ein Beitrag je Zeile: wer, Stadt, Anlass, Leute, Restaurant, Karte, Note, Einzelnoten, Text, Schloss
create function pg_temp.feed(i int, args text default '') returns text language sql as $$
  select pg_temp.sees(i, format($q$select string_agg(concat_ws('|', author_name, author_city, occasion, people, place_name, content, look, score,
    array_to_string(scores, ' '), text, case when is_private then 'nur ich' end), E'\n' order by n) from public.feed(%s) with ordinality f
    (post_id, shared_at, author_id, author_name, author_avatar, author_city, occasion, people, day, place_id, place_name, place_city, content, look, score,
     scores, text, photo_path, photo_thumb_path, is_mine, is_private, saved, rating_id, n)$q$, args)) $$;
create function pg_temp.befriended(a int, b int) returns void language sql as $$
  insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values (pg_temp.u(least(a, b)), pg_temp.u(greatest(a, b)), pg_temp.u(a), 'accepted', now()) $$;

update public.profile_private set home_city = 'Stadt ' || right(user_id::text, 1);
-- U2 hat zwei Freunde: U4 kennt die Gruppe nicht, U1 war selbst dabei. U6 ist fremd.
select pg_temp.befriended(2, 4), pg_temp.befriended(1, 2);

-- 1. Ein Festmahl mit U1, U2, U3 und einer Oma. U2 ist ausgelost.
select pg_temp.new_round(3); select pg_temp.lots(1, 2, 3); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.as_user(2); set role authenticated;
select count(*) from public.start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3)], array['Oma']);
reset role;
insert into t values ('n2', pg_temp.act(2, $$rate_meal(pg_temp.v('m'), 5, 3, 4, 4, 'Der Fisch!')$$)), ('n1', pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'von U1')$$));
create function pg_temp.add_photo(i int, n int) returns text language sql as $$
  select pg_temp.act(i, format('add_meal_photo(%L, %L, %L)', pg_temp.v('m'), 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(n) || '.jpg',
                               'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(n) || '_t.jpg')) $$;
insert into storage.objects (bucket_id, name, owner_id)
  select 'photos', 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(n) || e, pg_temp.u(i)::text
    from (values (2, 21), (2, 22), (1, 11)) x (i, n), unnest(array['.jpg', '_t.jpg']) e;
select pg_temp.add_photo(2, 21), pg_temp.add_photo(2, 22), pg_temp.add_photo(1, 11);

-- Teilen kann man nur Eigenes, das Plädoyer nur, wenn das eigene Los dran war, und nur eigene Fotos dieses Festmahls
select pg_temp.refused(1, $$share_rating(pg_temp.v('n2'), 'rating', 'green')$$, 'not_your_rating');
select pg_temp.refused(1, $$unshare_rating(pg_temp.v('n2'))$$, 'not_your_rating');
select pg_temp.refused(1, $$share_rating(pg_temp.v('n1'), 'plea', 'green')$$, 'invalid_value', '{"field": "content"}');
select pg_temp.refused(1, $$share_rating(pg_temp.v('n1'), 'alles', 'green')$$, 'invalid_value', '{"field": "content"}');
select pg_temp.refused(1, $$share_rating(pg_temp.v('n1'), 'rating', 'lila')$$, 'invalid_value', '{"field": "look"}');
select pg_temp.refused(1, $$share_rating(pg_temp.v('n1'), 'rating', 'photo')$$, 'invalid_value', '{"field": "look"}');
select pg_temp.refused(1, $$share_rating(pg_temp.v('n1'), 'rating', 'photo', pg_temp.uuid(21))$$, 'invalid_value', '{"field": "photo"}');

-- shared_meal_hidden_until_finish: erst nach dem Abschluss, dann mit neuer Zeit und Bescheid. U1 war dabei und braucht keinen.
insert into t values ('b2', pg_temp.act(2, $$share_rating(pg_temp.v('n2'), 'detail', 'green', pg_temp.uuid(21))$$));
update public.posts set shared_at = now() - interval '1 hour';
do $$ begin
  perform pg_temp.equal(pg_temp.feed(4), null, 'läuft noch');
  perform pg_temp.equal(pg_temp.feed(2), null, 'auch im eigenen Feed erst danach');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from public.places'), '0', 'kein Restaurant');
  perform pg_temp.equal(pg_temp.sent('friend_post'), null, 'kein Bescheid');
end $$;
insert into public.push_devices (expo_token, user_id, platform) values ('ExponentPushToken[u4]', pg_temp.u(4), 'ios');
select pg_temp.act(1, $$finish_meal(pg_temp.v('m'))$$);
do $$ begin
  perform pg_temp.equal(pg_temp.feed(4), 'U2|Stadt 2|meal|3|Ort 2|detail|green|4.33|5.0 3.0 4.0 4.0', 'friend_sees_only_shared: Details ohne Kommentar');
  perform pg_temp.near((select shared_at from public.posts), now(), 'zählt ab dem Abschluss');
  perform pg_temp.near((select q.due_at from private.push_queue q join public.notifications n on n.id = q.notification_id and n.event = 'friend_post'),
                       now() + interval '1 minute', 'der Push wartet eine Minute, solange kann man zurücknehmen');
  perform pg_temp.equal((select data - 'post_id' from public.notifications where event = 'friend_post'), '{"event": "friend_post", "target": "feed"}', 'ohne Gruppe');
  perform pg_temp.equal(pg_temp.sent('friend_post'), '4: U2 hat eine Bewertung geteilt / Ort 2: 4,3 von 5', 'nur wer nicht dabei war');
end $$;

-- stranger_sees_nothing, und Freunde lesen die Bewertung selbst nicht, nur die Karte
do $$ begin
  perform pg_temp.equal(pg_temp.feed(6), null, 'fremd');
  perform pg_temp.equal(pg_temp.feed(3), null, 'nur Mitglied');
  perform pg_temp.equal(pg_temp.feed(6, 'p_author => pg_temp.u(2)'), null, 'auch nicht gezielt');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from public.ratings'), '0', 'keine Bewertung');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from public.posts'), '0', 'kein Beitrag direkt');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from public.photos'), '0', 'kein Eintrag der Fotos');
end $$;

-- friend_reads_only_the_shared_photo: Vorschau und Bild, aber weder das andere eigene noch das von U1
do $$
declare v_files text := 'select string_agg(right(name, 8), '' '' order by name) from storage.objects';
begin
  perform pg_temp.equal(pg_temp.sees(4, v_files), '0021.jpg 21_t.jpg', 'Freund');
  perform pg_temp.equal(pg_temp.sees(6, v_files), null, 'fremd');
  perform pg_temp.equal(pg_temp.sees(3, 'select count(*) from storage.objects'), '6', 'die Gruppe sieht weiter alle');
end $$;

-- rating: Note und Kommentar. plea: nur das Plädoyer. no_other_names_in_post: keine Gruppe, keine Mitesser, keine Nummer dahinter.
-- edit_keeps_position: Ändern lässt den Beitrag an seiner Stelle, und keiner bekommt nochmal Bescheid.
update public.posts set shared_at = now() - interval '2 days';
do $$ begin
  perform pg_temp.equal(pg_temp.act(2, $c$share_rating(pg_temp.v('n2'), 'rating', 'dark')$c$), pg_temp.s('b2'), 'derselbe Beitrag');
  perform pg_temp.equal(pg_temp.feed(4), 'U2|Stadt 2|meal|3|Ort 2|rating|dark|4.33|Der Fisch!', 'rating');
  perform pg_temp.act(2, $c$share_rating(pg_temp.v('n2'), 'plea', 'copper')$c$);
  perform pg_temp.equal(pg_temp.feed(4), 'U2|Stadt 2|meal|3|Ort 2|plea|copper|Los', 'plea');
  perform pg_temp.near((select shared_at from public.posts), now() - interval '2 days', 'an seiner Stelle');
  perform pg_temp.equal(pg_temp.sent('friend_post'), null, 'kein zweiter Bescheid');
end $$;
do $$
declare
  v_row text := pg_temp.sees(4, 'select f::text from public.feed() f');
  v_found text;
begin
  select string_agg(x, ', ') into v_found from (select unnest(array[id::text, name]) from public.groups union select id::text from public.meals
    union select id::text from public.group_members union select id::text from public.rotations union select id::text from public.rotation_entries
    union select id::text from public.ratings union select unnest(array['U1', 'U3', 'Oma'])) n (x) where position(x in v_row) > 0;
  perform pg_temp.equal(v_found, null, 'verrät zu viel');
  perform pg_temp.equal(pg_temp.sees(2, 'select rating_id from public.feed()'), pg_temp.s('n2'), 'die eigene öffnet die App');
  perform pg_temp.equal(pg_temp.sees(4, 'select day::text from public.feed()'), (now() at time zone 'Europe/Berlin')::date::text, 'Tag des Essens');
end $$;

-- Ist das Foto weg, wird aus „Nur Foto“ wieder Grün
select pg_temp.act(2, $$share_rating(pg_temp.v('n2'), 'rating', 'photo', pg_temp.uuid(22))$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sees(4, 'select look || right(photo_path, 6) || right(photo_thumb_path, 8) from public.feed()'), 'photo22.jpg22_t.jpg'::text, 'mit Foto');
  perform pg_temp.act(2, 'delete_photo(pg_temp.uuid(22))');
  perform pg_temp.equal(pg_temp.sees(4, 'select concat(look, photo_path) from public.feed()'), 'green', 'ohne Foto');
end $$;

-- 2. Zurücknehmen: Der Beitrag ist weg, der Bescheid auch. Wieder teilen zählt als neu.
select pg_temp.act(2, $$unshare_rating(pg_temp.v('n2'))$$); select pg_temp.act(2, $$share_rating(pg_temp.v('n2'), null, null)$$);
do $$ begin
  perform pg_temp.equal(pg_temp.feed(4), 'U2|Stadt 2|meal|3|Ort 2|rating|green|4.33|Der Fisch!', 'ohne Angaben: Bewertung in Grün');
  perform pg_temp.equal((select count(*)::int from public.notifications where event = 'friend_post'), 1, 'ein neuer Bescheid');
  perform pg_temp.act(2, $c$unshare_rating(pg_temp.v('n2'))$c$);
  perform pg_temp.act(2, $c$unshare_rating(pg_temp.v('n2'))$c$);  -- zweimal ist kein Fehler
  perform pg_temp.equal(pg_temp.feed(4), null, 'weg');
  perform pg_temp.equal((select count(*)::int from public.notifications where event = 'friend_post'), 0, 'der Bescheid auch');
end $$;
select pg_temp.act(2, $$share_rating(pg_temp.v('n2'), 'plea', 'green')$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('friend_post'), '4: U2 hat ein Plädoyer geteilt / Ort 2', 'ohne Note'); end $$;
update public.posts set shared_at = now() - interval '1 day';

-- notice_follows_card: Ändert sich die Karte, ändert sich auch, was schon im Postfach steht. Neu ungelesen wird es dadurch nicht.
do $$ begin
  perform pg_temp.act(2, $c$unshare_rating(pg_temp.v('n2'))$c$); perform pg_temp.act(2, $c$share_rating(pg_temp.v('n2'), 'detail', 'green')$c$);
  update public.notifications set read_at = now();
  perform pg_temp.act(2, $c$share_rating(pg_temp.v('n2'), 'plea', 'green')$c$);
  perform pg_temp.equal((select count(*)::int from public.notifications where event = 'friend_post' and read_at is not null), 1, 'noch gelesen');
  perform pg_temp.equal(pg_temp.sent('friend_post'), '4: U2 hat ein Plädoyer geteilt / Ort 2', 'die Note ist weg');
end $$;
update public.posts set shared_at = now() - interval '1 day';

-- 3. Sonderfestmahl: steht sofort im Feed, „Nur ich“ sieht nur U2 selbst, mit Schloss
insert into t values ('solo', pg_temp.act(2, $$save_solo_rating(pg_temp.v('p5'), 5, 5, 5, 5, 'mit Mama', p_visited_on => '2026-12-20', p_look => 'gingham')$$));
insert into t values ('geheim', pg_temp.act(2, $$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'nie wieder', 'private', p_visited_on => '2026-12-21')$$));
do $$ begin
  perform pg_temp.equal(pg_temp.feed(4), E'U2|Stadt 2|solo|Ort 5|rating|gingham|5.00|mit Mama\nU2|Stadt 2|meal|3|Ort 2|plea|green|Los', 'neueste zuerst');
  perform pg_temp.equal(split_part(pg_temp.feed(2), E'\n', 1) || split_part(pg_temp.feed(2), E'\n', 2),
                        'U2|Stadt 2|solo|Ort 6|rating|green|1.00|nie wieder|nur ichU2|Stadt 2|solo|Ort 5|rating|gingham|5.00|mit Mama', 'mit Schloss');
  perform pg_temp.equal(pg_temp.sent('friend_post'), '14: U2 hat eine Bewertung geteilt / Ort 5: 5,0 von 5', 'nur das geteilte');
  perform pg_temp.equal(pg_temp.sees(4, 'select string_agg(name, '' '' order by name) from public.places'), 'Ort 2 Ort 5', 'nur geteilte Restaurants');
end $$;
-- Bearbeiten behält die Karte. Aus „Nur ich“ wird „Für Freunde“ und umgekehrt.
select pg_temp.act(2, $$save_solo_rating(pg_temp.v('p5'), 4, 4, 4, 4, 'mit Papa', p_rating => pg_temp.v('solo'))$$);
select pg_temp.act(2, $$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'nie wieder', p_rating => pg_temp.v('geheim'), p_content => 'detail')$$);
do $$ begin perform pg_temp.equal((select only_me from public.posts where rating_id = pg_temp.v('geheim')), true, 'ohne Angabe bleibt es bei „Nur ich“'); end $$;
select pg_temp.act(2, $$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'nie wieder', 'friends', p_rating => pg_temp.v('geheim'))$$);
select pg_temp.refused(2, $$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'x', p_rating => pg_temp.v('geheim'), p_look => 'photo')$$, 'invalid_value', '{"field": "look"}');
select pg_temp.refused(2, $$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'x', p_rating => pg_temp.v('geheim'), p_content => 'plea')$$, 'invalid_value', '{"field": "content"}');
do $$ begin
  perform pg_temp.equal(pg_temp.feed(4, 'p_limit => 2'), E'U2|Stadt 2|solo|Ort 6|detail|green|1.00|1.0 1.0 1.0 1.0\nU2|Stadt 2|solo|Ort 5|rating|gingham|4.00|mit Papa', 'geändert');
  perform pg_temp.equal(pg_temp.sent('friend_post'), '14: U2 hat eine Bewertung geteilt / Ort 6: 1,0 von 5', 'jetzt erst für Freunde');
  perform pg_temp.act(2, $c$unshare_rating(pg_temp.v('geheim'))$c$);
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.feed() where is_private and is_mine'), '1', 'wieder nur ich, der eigene Beitrag bleibt');
  perform pg_temp.act(2, $c$delete_solo_rating(pg_temp.v('geheim'))$c$);
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.feed()'), '2', 'gelöscht');
end $$;

-- Dasselbe nochmal gesendet, weil die Antwort nicht ankam: ein Beitrag, ein Bescheid. Die Nummer denkt sich die App aus.
do $$ begin
  for i in 1..2 loop
    perform pg_temp.equal(pg_temp.act(4, $c$save_solo_rating(pg_temp.v('p4'), 3, 3, 3, 3, 'doppelt', p_rating => pg_temp.uuid(41), p_visited_on => '2026-12-20')$c$), pg_temp.uuid(41)::text, 'Nummer');
  end loop;
  perform pg_temp.equal(pg_temp.sent('friend_post'), '2: U4 hat eine Bewertung geteilt / Ort 4: 3,0 von 5', 'ein Bescheid');
end $$;
select pg_temp.refused(2, $$save_solo_rating(pg_temp.v('p4'), 3, 3, 3, 3, 'fremd', p_rating => pg_temp.uuid(41), p_visited_on => '2026-12-20')$$, 'not_your_solo_rating');

-- Look „photo“ und das Foto ist weg: Das Sonderfestmahl lässt sich trotzdem noch ändern
do $$
declare v_path text := 'solo/' || pg_temp.uuid(41) || '/' || pg_temp.uuid(42);
begin
  perform pg_temp.act(4, format('add_solo_photo(pg_temp.uuid(41), %L, %L)', v_path || '.webp', v_path || '_t.webp'));
  perform pg_temp.act(4, 'share_rating(pg_temp.uuid(41), null, ''photo'', pg_temp.uuid(42))');
  perform pg_temp.act(4, 'delete_photo(pg_temp.uuid(42))');
  perform pg_temp.act(4, $c$save_solo_rating(pg_temp.v('p4'), 2, 2, 2, 2, 'ohne Bild', p_rating => pg_temp.uuid(41))$c$);
  perform pg_temp.equal(pg_temp.feed(2, 'p_author => pg_temp.u(4)'), 'U4|Stadt 4|solo|Ort 4|rating|green|2.00|ohne Bild', 'wieder Grün');
  perform pg_temp.act(4, 'delete_solo_rating(pg_temp.uuid(41))');
end $$;

-- Eine Datei, die jemand anderem gehört, wird nicht zum eigenen Foto, auch wenn der Eintrag dazu gelöscht ist
select pg_temp.refused(1, format('add_meal_photo(%L, %L, %L)', pg_temp.v('m'), 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(22) || '.jpg',
                                 'meals/' || pg_temp.v('m') || '/' || pg_temp.uuid(22) || '_t.jpg'), 'photo_path_invalid');

-- Aus dem Feed merken
do $$ begin
  perform pg_temp.equal(pg_temp.sees(4, 'select saved from public.feed(p_limit => 1)'), 'false', 'noch nicht gemerkt');
  perform pg_temp.sees(4, 'insert into public.saved_places (place_id) select place_id from public.feed(p_limit => 1) returning id');
  perform pg_temp.equal(pg_temp.sees(4, 'select string_agg(saved::text, '' '') from public.feed()'), 'true false', 'gemerkt');
end $$;

-- 4. Freundesprofil und Listen. Eine Anfrage zeigt Name, Bild und gemeinsame Gruppe, aber keine Stadt (request_hides_city).
select pg_temp.act(3, 'add_friend_from_group(pg_temp.mem(2))');
insert into public.friendships (user_a, user_b, requested_by) values (pg_temp.u(2), pg_temp.u(5), pg_temp.u(5));
do $$ begin
  perform pg_temp.equal(pg_temp.sees(4, 'select f::text from public.friend_profile(pg_temp.u(2)) f'), format('(%s,U2,,"Stadt 2",2,4.00,0)', pg_temp.u(2)), 'Schnitt ohne das Plädoyer');
  perform pg_temp.equal(pg_temp.sees(1, 'select common_groups from public.friend_profile(pg_temp.u(2))'), '1', 'gemeinsame Gruppe');
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.friend_profile(pg_temp.u(5))'), '0', 'nur Anfrage');
  perform pg_temp.equal(pg_temp.sees(3, 'select count(*) from public.friend_profile(pg_temp.u(2))'), '0', 'nur angefragt');
  perform pg_temp.equal(pg_temp.sees(6, 'select count(*) from public.friend_profile(pg_temp.u(2))'), '0', 'fremd');
  perform pg_temp.equal(pg_temp.sees(4, 'select string_agg(concat_ws(''|'', name, home_city, shared), '' '') from public.my_friends()'), 'U2|Stadt 2|2', 'meine Freunde');
  perform pg_temp.equal(pg_temp.sees(2, 'select string_agg(concat_ws(''|'', name, home_city, shared), '' '') from public.my_friends()'), 'U1|Stadt 1|0 U4|Stadt 4|0', 'alphabetisch, ohne Anfragen');
  perform pg_temp.equal(pg_temp.sees(2, 'select string_agg(concat_ws(''|'', name, group_name), '' '' order by name) from public.friend_requests()'), 'U3|Hängt nie U5', 'Anfragen');
  perform pg_temp.equal(position('Stadt' in pg_temp.sees(2, 'select string_agg(r::text, '' '') from public.friend_requests() r')), 0, 'ohne Stadt');
  perform pg_temp.equal(pg_temp.sees(3, 'select count(*) from public.friend_requests()'), '0', 'die eigene Anfrage nicht');
end $$;

-- 5. pages_have_no_duplicates: Zu einer Zeit geteilt und trotzdem alle genau einmal
select pg_temp.act(4, format('save_solo_rating(pg_temp.v(''p1''), 3, 3, 3, 3, ''Nr %s'', p_visited_on => ''2026-12-20'')', i)) from generate_series(1, 7) i;
update public.posts set shared_at = '2026-12-24' where author_id = pg_temp.u(4);
create temp table pages (n serial, post_id uuid, shared_at timestamptz); grant all on pages, pages_n_seq to authenticated;
do $$ begin
  for i in 1..5 loop
    perform pg_temp.as_user(2); set local role authenticated;
    insert into pages (post_id, shared_at)
      select f.post_id, f.shared_at from (values (1)) x left join lateral (select p.shared_at, p.post_id from pages p order by n desc limit 1) l on true,
             lateral public.feed(l.shared_at, l.post_id, 2) f;
    reset role;
  end loop;
  perform pg_temp.equal((select concat(count(*), ' ', count(distinct post_id)) from pages), '9 9', 'alle einmal');
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.feed(p_author => pg_temp.u(4), p_limit => 1000)'), '7', 'nur von U4');
end $$;

-- unfriend_hides_feed_both_ways, auch die Fotos und Restaurants
select pg_temp.act(2, $$share_rating(pg_temp.v('n2'), 'rating', 'green', pg_temp.uuid(21))$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from storage.objects'), '2', 'vorher');
  perform pg_temp.act(2, $c$save_solo_rating(pg_temp.v('p6'), 1, 1, 1, 1, 'kurz davor', p_visited_on => '2026-12-21')$c$);
  perform pg_temp.act(4, 'answer_friend(pg_temp.u(2), false)');
  perform pg_temp.equal((select string_agg(right(user_id::text, 1) || ' von ' || right(actor_id::text, 1), ', ' order by user_id) from public.notifications
                          where event = 'friend_post' and pg_temp.u(2) in (user_id, actor_id)), '1 von 2', 'Bescheide zwischen U2 und U4 sind weg');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from public.feed() where not is_mine'), '0', 'U4 sieht U2 nicht mehr');
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.feed() where not is_mine'), '0', 'U2 sieht U4 nicht mehr');
  perform pg_temp.equal(pg_temp.sees(4, 'select count(*) from storage.objects'), '0', 'kein Foto');
  perform pg_temp.equal(pg_temp.sees(4, 'select string_agg(name, '' '' order by name) from public.places'), 'Ort 1 Ort 5', 'eigenes und gemerktes');
end $$;

select 'ALLE TESTS OK';
