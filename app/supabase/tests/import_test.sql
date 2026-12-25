-- Schritt 30: Die alte Historie zieht um. Erfundene Daten in der Form, wie import/export.sql sie aus der alten Datenbank holt.
\ir round_helpers.sql
\ir ../import/import.sql
update public.profile_private set setup_done_at = now();
create function pg_temp.old(i int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000001' || lpad(i::text, 2, '0'))::uuid $$;
-- Fünf Personen (Dora ist gegangen, ihr Los blieb im Topf liegen), zwei Festmahle, eine laufende Runde mit zwei gleichen Vorschlägen im Topf, Merklisten, Fotos
create temp table old_data as select jsonb_build_object(
  'members', jsonb_build_array(
    jsonb_build_object('id', pg_temp.old(1), 'display_name', 'Anna', 'is_active', true, 'can_draw', true, 'created_at', '2026-10-01T10:00:00Z'),
    jsonb_build_object('id', pg_temp.old(2), 'display_name', 'Ben', 'is_active', true, 'can_draw', false, 'created_at', '2026-10-02T10:00:00Z'),
    jsonb_build_object('id', pg_temp.old(3), 'display_name', 'Carl', 'is_active', true, 'can_draw', false, 'created_at', '2026-10-03T10:00:00Z'),
    jsonb_build_object('id', pg_temp.old(4), 'display_name', 'Dora', 'is_active', false, 'can_draw', false, 'created_at', '2026-10-04T10:00:00Z'),
    jsonb_build_object('id', pg_temp.old(5), 'display_name', 'Ben', 'is_active', true, 'can_draw', false, 'created_at', '2026-10-05T10:00:00Z')),
  'rotations', jsonb_build_array(jsonb_build_object('id', pg_temp.old(10), 'number', 1, 'status', 'running', 'paused', false, 'submit_until', '2026-10-05T10:00:00Z',
    'created_at', '2026-10-01T12:00:00Z', 'started_at', '2026-10-05T10:01:00Z', 'finished_at', null)),
  'rotation_entries', (select jsonb_agg(jsonb_build_object('id', pg_temp.old(20 + i), 'rotation_id', pg_temp.old(10), 'member_id', pg_temp.old(i), 'restaurant_name', name, 'place', place,
      'maps_url', 'https://www.openstreetmap.org/?mlat=52.' || i || '&mlon=9.7', 'note', note, 'state', state, 'meal_id', meal, 'submitted_at', '2026-10-0' || i || 'T12:00:00Z', 'away', false, 'late', i = 3, 'ticket_used_at', case when i = 3 then '2026-10-06T10:00:00Z' end))
    from (values (1, 'Alte Post', 'Lange Straße 1, 30167 Hannover, Niedersachsen, Deutschland', 'done', pg_temp.old(30), 'beste Haxe'),
                 (2, 'Curry Haus', 'Curry Haus, Kurze Straße, Nordstadt, Nord, Hannover, Region Hannover, Niedersachsen, 30167, Deutschland', 'done', pg_temp.old(31), ''),
                 (3, 'Dorfkrug', 'Am Markt 4, 31061 Alfeld (Leine), Niedersachsen, Deutschland', 'pot', null, 'Schnitzel'),
                 (4, 'Doras Diner', 'Doras Diner, 101, Marienstraße, Südstadt, Mitte, Hannover, Region Hannover, Niedersachsen, 30171, Deutschland', 'pot', null, 'Burger'),
                 (5, 'dorfkrug ', 'Am Markt 4, 31061 Alfeld (Leine), Niedersachsen, Deutschland', 'pot', null, 'auch Schnitzel')) x (i, name, place, state, meal, note)),
  'meals', jsonb_build_array(
    jsonb_build_object('id', pg_temp.old(30), 'restaurant_name', 'Alte Post', 'place', 'Lange Straße 1, 30167 Hannover, Niedersachsen, Deutschland', 'maps_url', null, 'latitude', 52.39, 'longitude', 9.72,
      'creator_member_id', pg_temp.old(1), 'is_neutral', false, 'status', 'completed', 'created_at', '2026-10-06T18:00:00Z', 'started_at', '2026-10-06T19:00:00Z', 'completed_at', '2026-10-06T21:00:00Z', 'confirmed_at', null),
    jsonb_build_object('id', pg_temp.old(31), 'restaurant_name', 'Curry Haus', 'place', 'Curry Haus, Kurze Straße, Nordstadt, Nord, Hannover, Region Hannover, Niedersachsen, 30167, Deutschland',
      'maps_url', 'https://www.openstreetmap.org/?mlat=52.4&mlon=9.7', 'latitude', null, 'longitude', null,
      'creator_member_id', pg_temp.old(2), 'is_neutral', false, 'status', 'completed', 'created_at', '2026-11-06T18:00:00Z', 'started_at', '2026-11-06T19:00:00Z', 'completed_at', '2026-11-06T21:00:00Z', 'confirmed_at', '2026-11-05T19:00:00Z')),
  'meal_participants', (select jsonb_agg(jsonb_build_object('meal_id', pg_temp.old(m), 'member_id', pg_temp.old(p))) from (values (30, 1), (30, 2), (30, 4), (31, 2), (31, 1)) x (m, p)),
  'ratings', jsonb_build_array(
    jsonb_build_object('meal_id', pg_temp.old(30), 'member_id', pg_temp.old(1), 'food', 5, 'service', 5, 'ambience', 5, 'value_for_money', 5, 'comment', null, 'rated_at', '2026-10-06T20:00:00Z', 'photo_path', null),
    jsonb_build_object('meal_id', pg_temp.old(30), 'member_id', pg_temp.old(2), 'food', 4, 'service', 3, 'ambience', 3, 'value_for_money', 3, 'comment', repeat('lang ', 150), 'rated_at', '2026-10-06T20:10:00Z', 'photo_path', 'm30/p2-1.jpg'),
    jsonb_build_object('meal_id', pg_temp.old(30), 'member_id', pg_temp.old(4), 'food', 3, 'service', 3, 'ambience', 3, 'value_for_money', 3, 'comment', 'von Dora', 'rated_at', '2026-10-06T21:00:00Z', 'photo_path', null),
    jsonb_build_object('meal_id', pg_temp.old(31), 'member_id', pg_temp.old(2), 'food', 2, 'service', 2, 'ambience', 2, 'value_for_money', 2, 'comment', 'naja', 'rated_at', '2026-11-06T20:00:00Z', 'photo_path', null),
    jsonb_build_object('meal_id', pg_temp.old(31), 'member_id', pg_temp.old(1), 'food', 4, 'service', 4, 'ambience', 4, 'value_for_money', 4, 'comment', 'gut', 'rated_at', '2026-11-06T21:00:00Z', 'photo_path', null)),
  'saved_restaurants', jsonb_build_array(
    jsonb_build_object('member_id', pg_temp.old(2), 'restaurant_name', 'Alte Post', 'place', 'Lange Straße 1, 30167 Hannover, Niedersachsen, Deutschland', 'maps_url', null, 'note', repeat('n', 170), 'created_at', '2026-10-07T10:00:00Z'),
    jsonb_build_object('member_id', pg_temp.old(2), 'restaurant_name', 'alte post', 'place', 'Lange Straße 1, 30167 Hannover, Niedersachsen, Deutschland', 'maps_url', null, 'note', null, 'created_at', '2026-10-08T10:00:00Z'),
    jsonb_build_object('member_id', pg_temp.old(3), 'restaurant_name', 'Neuer Hof', 'place', 'irgendwo', 'maps_url', null, 'note', '', 'created_at', '2026-10-09T10:00:00Z')),
  'restaurant_contacts', jsonb_build_array(jsonb_build_object('place_key', 'alte post|lange straße 1, 30167 hannover, niedersachsen, deutschland', 'phone', '+49 511 1', 'website', 'https://post.test',
    'opening_hours', 'Mo-Fr 17:00-22:00', 'osm_ref', 'node/77')),
  'photos', jsonb_build_array(jsonb_build_object('path', 'm30/p2-1.jpg', 'thumb', false))) as d;
-- Das Restaurant steht schon da, weil es jemand auf der Karte gesucht hat
insert into private.places (name, provider, provider_ref, city) values ('Alte Post', 'osm', 'node/77', 'Hannover');

-- Mitten im Festmahl zieht niemand um
select pg_temp.expect_error($$select pg_temp.import_legacy((select jsonb_set(d, '{meals,1,status}', '"running"') from old_data), 'X')$$, 'Festmahl ist noch offen');
do $$ begin assert not exists (select 1 from public.group_members where legacy_member_id is not null), 'nichts halb umgezogen'; end $$;

create temp table result as select pg_temp.import_legacy((select d from old_data), 'Alte Runde') as r;
insert into t select 'g', r ->> 'group_id' from result;
do $$
declare v jsonb := (select r from result);
begin
  -- Alle da, Dora als gegangen, nichts davon löst eine Mitteilung aus
  perform pg_temp.equal((select string_agg(display_name || ' ' || role || ' ' || status, ', ' order by joined_at) from public.group_members where group_id = pg_temp.v('g')),
    'Anna admin active, Ben member active, Carl member active, Gelöschter User member left, Ben member active', 'Mitglieder');
  assert not exists (select 1 from public.notifications) and not exists (select 1 from private.push_queue), 'keine Mitteilungen';
  -- Alle Noten zählen, auch die der ausgelosten Person. Die alte Note (ohne sie) steht zum Vergleich daneben.
  perform pg_temp.equal((select string_agg(format('%s %s %s', m.number, p.name, round(s.score, 2)), ', ' order by m.number) from public.meals m join private.places p on p.id = m.place_id join public.meal_scores s on s.meal_id = m.id),
    '1 Alte Post 3.83, 2 Curry Haus 3.00', 'Noten');
  perform pg_temp.equal(v -> 'scores', '[{"place": "Alte Post", "old": 3.25, "new": 3.83}, {"place": "Curry Haus", "old": 4.00, "new": 3.00}]', 'alt und neu');
  perform pg_temp.equal((select string_agg(left(comment, 9) || ' ' || char_length(comment), ', ' order by rated_at) from public.ratings where meal_id = pg_temp.old(30)), '– 1, lang lang 749, von Dora 8', 'Kommentare ungekürzt');
  -- Orte zusammengelegt und zerlegt
  perform pg_temp.equal((select string_agg(concat_ws('|', name, address, district, city, country, provider_ref, round(lat::numeric, 2)), E'\n' order by name) from private.places where id in (select place_id from public.rotation_entries union select place_id from private.legacy_saved)),
    E'Alte Post|Lange Straße 1|Hannover|DE|node/77|52.39\nCurry Haus|Kurze Straße|Nordstadt|Hannover|DE|52.40\nDoras Diner|Marienstraße 101|Südstadt|Hannover|DE|52.40\nDorfkrug|Am Markt 4|Alfeld (Leine)|DE|52.30\nNeuer Hof|irgendwo', 'Orte');
  assert (select phone = '+49 511 1' and opening_hours like 'Mo-Fr%' from private.places where provider_ref = 'node/77'), 'Kontakt';
  -- Zwei gleiche Vorschläge: der jüngere fällt heraus, das von Dora auch, sonst könnte die Runde nie enden. Wer zu spät war, setzt einmal aus.
  perform pg_temp.equal((select string_agg(state || ' ' || note || case when sits_out_next then ' setzt aus' else '' end, ', ' order by submitted_at) from public.rotation_entries where rotation_id = pg_temp.old(10)), 'done beste Haxe, done –, pot Schnitzel setzt aus, dropped Burger, dropped auch Schnitzel', 'Lose');
  assert (select status = 'running' and submit_until = '2026-10-05T10:00:00Z' and paused_at is null from public.rotations where id = pg_temp.old(10)), 'Runde';
  perform pg_temp.equal((select string_agg(private.member_name(member_id) || ' ' || reason, ', ') from public.ticket_uses), 'Carl late', 'das Goldene Ticket ist weg');
  -- Das Foto liegt gleich da, wo es hingehört, die Liste sagt der Function, was sie kopieren soll
  perform pg_temp.equal((select jsonb_agg(jsonb_build_array(f.x ->> 'from', f.x ->> 'to' in (p.path, p.thumb_path)) order by f.x ->> 'to' = p.thumb_path) from jsonb_array_elements(v -> 'photos') f (x), public.photos p),
    '[["m30/p2-1.jpg", true], ["m30/p2-1.jpg", true]]', 'ohne Vorschau kommt das Bild zweimal');
  perform pg_temp.equal((select string_agg(x ->> 'name', ',') from jsonb_array_elements(v -> 'codes') x), 'Anna,Ben,Carl,Ben', 'Codes nur für die, die noch dabei sind');
end $$;
select pg_temp.expect_error($$select pg_temp.import_legacy((select d from old_data), 'Nochmal')$$, 'schon umgezogen');
-- Die nächtliche Reinigung lässt liegen, was noch auf seine Person wartet
select private.daily_cleanup();
do $$ begin assert exists (select 1 from private.places where name = 'Neuer Hof'), 'wartet auf Carl'; end $$;

-- Einlösen: Der Platz mit allem, was dazugehört, ist meiner
select pg_temp.act(5, format('join_group(%L)', (select r #>> '{codes,1,code}' from result)));
select pg_temp.as_user(5);
do $$ begin
  perform pg_temp.equal((select (visits, avg_given) from public.my_stats()), (select (2::integer, 2.75::numeric)), 'meine Noten zählen mit');
  perform pg_temp.equal((select string_agg(p.name || ' ' || char_length(s.note), ', ') from public.saved_places s join private.places p on p.id = s.place_id where s.user_id = pg_temp.u(5)), 'Alte Post 170', 'Merkliste');
  assert not exists (select 1 from private.legacy_saved where member_id = pg_temp.old(2)), 'nur einmal';
  assert (select user_id = pg_temp.u(5) from public.photos), 'mein Foto';
end $$;
select pg_temp.act(5, format('share_rating(%L, ''rating'', ''green'')', (select id from public.ratings where user_id = pg_temp.u(5) and meal_id = pg_temp.old(30))));
-- Anna ist Admin, und die Runde geht da weiter, wo sie war
select pg_temp.act(6, format('join_group(%L)', (select r #>> '{codes,0,code}' from result)));
do $$ begin assert (pg_temp.act(6, 'group_home(pg_temp.v(''g''))')::jsonb ->> 'phase') is not null and private.is_admin(pg_temp.v('g')), 'Anna'; end $$;

-- Eine Runde, deren Lose alle dran waren, ist vorbei. Eine Notiz, die beim Einlösen nicht passen würde, fällt schon beim Umzug auf.
begin;
delete from public.groups where id = pg_temp.v('g');
select pg_temp.expect_error($$select pg_temp.import_legacy((select jsonb_set(d, '{saved_restaurants,0,note}', to_jsonb(repeat('n', 281))) from old_data), 'X')$$, 'legacy_saved_note_check');
select pg_temp.import_legacy((select jsonb_set(d, '{rotation_entries}', jsonb_path_query_array(d, '$.rotation_entries[*] ? (@.state == "done")')) from old_data), 'Fertig');
do $$ begin assert (select status = 'finished' and finished_at is not null from public.rotations where id = pg_temp.old(10)), 'Runde vorbei'; end $$;
rollback;

select 'ALLE TESTS OK';
