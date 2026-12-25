-- Schritt 24: Orte von der Karte schreibt nur der Server, Orte von Hand gehören einer Person, und die Seite eines Restaurants zeigt
-- nur, was in dieser Gruppe war. Die Suche selbst prüft functions/places/places_test.ts.
\ir round_helpers.sql

create function pg_temp.sees(i int, query text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated; execute query into v; reset role; return v;
end $$;

-- client_cannot_write_osm_place: Früher konnte jeder ein Karten-Restaurant mit falscher Nummer anlegen, das dann alle sahen
select pg_temp.as_user(1); set role authenticated;
select pg_temp.expect_error($$select public.save_map_place('node/99', '{"name": "Falsch"}')$$, 'permission denied');
reset role;
do $$ begin assert not exists (select 1 from pg_proc where proname in ('upsert_place', 'set_place_contact')), 'die alten Wege sind weg'; end $$;

-- Der Server legt an und frischt auf. Was nicht passt, fällt weg, was er nicht mehr kennt, bleibt.
grant all on t to service_role; set role service_role;
insert into t values ('jante', public.save_map_place('node/77', '{"name": " Jante ", "address": "Marienstraße 116", "district": "Südstadt", "city": "Hannover", "country": "DE",
  "lat": 52.37, "lng": 9.75, "phone": "0511 123", "website": "javascript:alert(1)", "opening_hours": "We-Sa 18:30+"}'));
do $$ begin
  assert public.save_map_place('node/77', '{"name": "Jante", "phone": "0511 456", "website": "https://jante.de"}') = pg_temp.v('jante'), 'derselbe Ort';
end $$;
select pg_temp.expect_error(format('select public.save_map_place(%L, %L)', r, '{"name": "x"}'), 'invalid_value', '{"field": "ref"}') from unnest(array[null, '', '77', 'node/', 'manual/1']) r;
reset role;
do $$ begin
  perform pg_temp.equal((select concat_ws('|', name, address, district, city, country, phone, website, opening_hours, provider) from private.places where id = pg_temp.v('jante')),
    'Jante|Marienstraße 116|Südstadt|Hannover|DE|0511 456|https://jante.de|We-Sa 18:30+|osm', 'aufgefrischt');
  -- existing_place_looks_like_new: Erst wer es merkt, vorschlägt oder bewertet, sieht es in „places“
  perform pg_temp.equal(pg_temp.sees(1, 'select count(*) from public.places where name = ''Jante'''), '0', 'pick macht nichts sichtbar');
end $$;

-- manual_place_has_owner
insert into t values ('hof', pg_temp.act(1, $$create_place(' Hinterhof ', 'Hof 3', 'Hannover', '0511 9', 'https://hof.de', 52.3, 9.7, 'List')$$));
do $$ begin
  perform pg_temp.equal(pg_temp.sees(1, 'select concat_ws(''|'', name, address, district, city, phone, website, lat, provider) from public.places where name = ''Hinterhof'''),
    'Hinterhof|Hof 3|List|Hannover|0511 9|https://hof.de|52.3|manual', 'für U1 sofort da');
  perform pg_temp.equal(pg_temp.sees(2, 'select count(*) from public.places where name = ''Hinterhof'''), '0', 'für U2 nicht');
  perform pg_temp.equal(pg_temp.act(1, $c$create_place('Hinterhof', 'Hof 3', 'Hannover')$c$), pg_temp.s('hof'), 'nochmal gesendet ist derselbe Ort');
  assert pg_temp.act(2, $c$create_place('Hinterhof', 'Hof 3', 'Hannover')$c$) <> pg_temp.s('hof'), 'U2 bekommt einen eigenen';
  assert pg_temp.act(1, $c$create_place('Hinterhof', 'Hof 4', 'Hannover')$c$) <> pg_temp.s('hof'), 'andere Adresse, anderer Ort';
end $$;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.expect_error($$select public.create_place('Ohne Konto')$$, 'not_signed_in');
select pg_temp.expect_error($$select public.place_request('search', 'abc')$$, 'not_signed_in');

-- place_request: own_manual_place_is_found, foreign_manual_place_is_not. Dazu der Punkt der Heimatstadt zum Sortieren.
do $$ begin
  perform pg_temp.sees(1, 'update public.profile_private set home_city = ''Hannover'', home_lat = 52.37, home_lng = 9.73 returning 1');
  perform pg_temp.equal(pg_temp.sees(1, $c$select (r - 'places')::text || (select string_agg(concat_ws(' ', p ->> 'name', p ->> 'address', p ->> 'manual'), ', ' order by p ->> 'address')
    from jsonb_array_elements(r -> 'places') p) from public.place_request('search', 'HINTER') r$c$),
    '{"lat": 52.37, "lng": 9.73, "state": "ok"}Hinterhof Hof 3 true, Hinterhof Hof 4 true', 'nur die eigenen');
  perform pg_temp.equal(pg_temp.sees(1, 'select jsonb_array_length(public.place_request(''search'', ''%'') -> ''places'')'), '0', '% ist ein Zeichen');
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''search'', ''jante'') ->> ''places'''), '[]', 'verrät nicht, dass es Jante schon gibt');
end $$;
select pg_temp.expect_error($$update public.profile_private set home_lng = null where user_id = pg_temp.u(1)$$, 'check');

-- Bremse: 60 Anfragen in der Minute, 100 Mal am Tag auswählen
do $$ begin
  delete from private.attempts;
  insert into private.attempts (user_id, kind) select pg_temp.u(1), 'places' from generate_series(1, 59);
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''city'') ->> ''state'''), 'ok', 'die sechzigste');
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''city'')::text'), '{"state": "slow_down"}', 'die einundsechzigste');
  perform pg_temp.equal(pg_temp.sees(2, 'select public.place_request(''city'')::text'), '{"state": "ok"}', 'gilt je Person');
  delete from private.attempts;
  insert into private.attempts (user_id, kind, tried_at) select pg_temp.u(1), 'place_pick', now() - interval '23 hours' from generate_series(1, 99);
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''pick'') ->> ''state'''), 'ok', 'das hundertste');
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''pick'') ->> ''state'''), 'slow_down', 'das hundertunderste');
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_request(''search'', ''abc'') ->> ''state'''), 'ok', 'suchen geht weiter');
end $$;
select pg_temp.refused(1, $$place_request('kaufen')$$, 'invalid_value', '{"field": "action"}');

-- 2. Die Seite eines Restaurants: zwei Besuche dieser Gruppe, einer mit Oma, dazu ein laufender und einer in einer anderen Gruppe
create function pg_temp.visit(p_host int, p_place text, p_day timestamptz, p_done boolean default true) returns void language plpgsql as $$
declare
  v_entry uuid;
begin
  insert into public.rotation_entries (rotation_id, member_id, place_id, note, state) values (pg_temp.v('r'), pg_temp.mem(p_host), pg_temp.v(p_place), 'Los', 'done')
    on conflict (rotation_id, member_id) do update set place_id = excluded.place_id returning id into v_entry;
  delete from t where k = 'm';
  with m as (insert into public.meals (group_id, rotation_id, number, place_id, entry_id, host_member_id, status, started_at, completed_at, weights)
    values (pg_temp.v('g'), pg_temp.v('r'), coalesce((select max(number) from public.meals where rotation_id = pg_temp.v('r')), 0) + 1, pg_temp.v(p_place), v_entry, pg_temp.mem(p_host),
            case when p_done then 'completed' else 'running' end, p_day, case when p_done then p_day + interval '3 hours' end, case when p_done then '{3,1,1,1}'::smallint[] end) returning id)
  insert into t select 'm', id from m;
end $$;
create function pg_temp.rated(i int, f numeric, s numeric, a numeric, v numeric, c text) returns void language sql as $$
  insert into public.meal_participants (meal_id, member_id) values (pg_temp.v('m'), pg_temp.mem(i));
  insert into public.ratings (meal_id, member_id, user_id, place_id, food, service, ambience, value, comment)
  select pg_temp.v('m'), pg_temp.mem(i), pg_temp.u(i), place_id, f, s, a, v, c from public.meals where id = pg_temp.v('m') $$;
select pg_temp.new_round(3);
set session_replication_role = replica;
select pg_temp.visit(1, 'jante', '2026-10-02 18:00+00'); select pg_temp.rated(1, 4, 4, 4, 4, 'solide'), pg_temp.rated(2, 5, 5, 5, 5, 'Weltklasse');
insert into public.photos (id, meal_id, member_id, user_id, path, thumb_path, created_at)
  select gen_random_uuid(), pg_temp.v('m'), pg_temp.mem(1), pg_temp.u(1), 'b' || i, 'v' || i, now() + make_interval(mins => i) from generate_series(1, 4) i;
select pg_temp.visit(2, 'jante', '2026-11-07 23:30+00'); select pg_temp.rated(1, 3, 2, 1, 2, 'müde');
select pg_temp.visit(3, 'jante', '2026-12-20 18:00+00', false); select pg_temp.rated(3, 1, 1, 1, 1, 'läuft noch');
insert into t values ('g1', pg_temp.s('g'));
select pg_temp.new_round(1); select pg_temp.visit(1, 'jante', '2026-12-01 18:00+00'); select pg_temp.rated(1, 1, 1, 1, 1, 'andere Gruppe');
set session_replication_role = origin;
select pg_temp.sees(2, $$insert into public.saved_places (place_id, note) values (pg_temp.v('jante'), 'Hirsch!') returning 1$$);
do $$
declare
  v jsonb := pg_temp.sees(2, 'select public.place_page(pg_temp.v(''g1''), pg_temp.v(''jante''))');
begin
  perform pg_temp.equal(v - 'visits' - 'id', '{"name": "Jante", "address": "Marienstraße 116", "district": "Südstadt", "city": "Hannover", "country": "DE", "lat": 52.37, "lng": 9.75, "manual": false,
    "phone": "0511 456", "website": "https://jante.de", "opening_hours": "We-Sa 18:30+", "saved": true, "note": "Hirsch!", "score": 3.78, "scores": [4.00, 3.67, 3.33, 3.67], "ratings": 3}'::jsonb, 'Kopf');
  perform pg_temp.equal((v -> 'visits' -> 0) - 'meal_id', '{"number": 2, "round": 1, "day": "2026-11-08", "host": "U2", "score": 2.33, "quote": {"by": "U1", "text": "müde"}, "photos": []}'::jsonb,
    'neuester zuerst, Tag in der Zeit der Gruppe');
  perform pg_temp.equal((v -> 'visits' -> 1) - 'meal_id', '{"number": 1, "round": 1, "day": "2026-10-02", "host": "U1", "score": 4.50, "quote": {"by": "U2", "text": "Weltklasse"},
    "photos": [{"path": "b1", "thumb_path": "v1"}, {"path": "b2", "thumb_path": "v2"}, {"path": "b3", "thumb_path": "v3"}]}'::jsonb, 'das beste Wort und drei Fotos');
  perform pg_temp.equal(jsonb_array_length(v -> 'visits'), 2, 'ohne den laufenden');
  -- place_page_only_current_group: In der anderen Gruppe gibt es nur deren Besuch, ohne Gruppe oder in einer fremden keinen
  perform pg_temp.equal(pg_temp.sees(1, 'select public.place_page(pg_temp.v(''g''), pg_temp.v(''jante'')) #>> ''{visits,0,quote,text}'''), 'andere Gruppe', 'nur die eigene');
  perform pg_temp.equal(pg_temp.sees(2, 'select concat_ws('' '', p ->> ''name'', p ->> ''score'', p ->> ''visits'') from public.place_page(pg_temp.v(''g''), pg_temp.v(''jante'')) p'), 'Jante []', 'fremde Gruppe');
  perform pg_temp.equal(pg_temp.sees(6, 'select concat_ws('' '', p ->> ''name'', p ->> ''saved'', p ->> ''visits'') from public.place_page(null, pg_temp.v(''jante'')) p'), 'Jante false []', 'ohne Gruppe');
  perform pg_temp.equal(pg_temp.sees(6, 'select public.place_page(null, pg_temp.v(''hof''))::text'), null, 'fremder Ort von Hand');
  -- Liste und Karte der Gruppe kommen aus einer Abfrage
  perform pg_temp.equal(pg_temp.sees(1, 'select concat_ws(''|'', name, district, city, lat, lng, visits, score) from public.group_place_scores(pg_temp.v(''g1''))'), 'Jante|Südstadt|Hannover|52.37|9.75|2|3.78', 'Karte');
end $$;

-- Im Feed steht der Stadtteil auf der Karte
select pg_temp.act(1, $$save_solo_rating(pg_temp.v('jante'), 5, 5, 5, 5, 'allein', p_visited_on => '2026-12-20')$$);
do $$ begin perform pg_temp.equal(pg_temp.sees(1, 'select concat_ws(''|'', place_city, place_district, text) from public.feed()'), 'Hannover|Südstadt|allein', 'Feed'); end $$;

select 'ALLE TESTS OK';
