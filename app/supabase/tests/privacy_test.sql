-- Wer sieht was: sieben Personen, jede Tabelle, jede Lese-Funktion. Basis: stub_supabase.sql + alle Migrationen.
--   U1 Admin · U2 Mitglied · U3 ausgelost · U4 mit U3 befreundet · U5 hat U3 angefragt · U6 fremd · U7 ist gegangen
\ir helpers.sql
insert into auth.users (id, raw_user_meta_data) values (pg_temp.u(7), '{"display_name": "U7"}');
update public.profile_private set setup_done_at = now();
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at)
values (pg_temp.u(3), pg_temp.u(4), pg_temp.u(3), 'accepted', now()), (pg_temp.u(3), pg_temp.u(5), pg_temp.u(5), 'pending', null);

set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Runde Sache'));
update public.groups set min_participants = 2;
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(7); select public.join_group(pg_temp.s('inv'));

-- Runde 1: U3 ist ausgelost, alle essen in der Eckkneipe, eine Oma ist zu Gast. Danach geht U7, und das Los geht mit.
select pg_temp.as_user(1); insert into t values ('r1', public.start_rotation(pg_temp.v('g')));
select pg_temp.as_user(7); insert into t values ('Imbiss', pg_temp.place('Imbiss'));
select public.submit_entry(pg_temp.v('r1'), pg_temp.v('Imbiss'), 'scharf');
select pg_temp.as_user(3); insert into t values ('Eckkneipe', pg_temp.place('Eckkneipe', 'Nebenstraße 1'));
select public.submit_entry(pg_temp.v('r1'), pg_temp.v('Eckkneipe'), 'urig');
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r1'));
insert into t values ('d1', public.set_meal_date(pg_temp.v('r1'), '2099-12-18 18:30+00'));
select pg_temp.as_user(3); select public.answer_meal_date(pg_temp.v('d1'), true);
select pg_temp.as_user(1); insert into t values ('m1', public.draw_rotation(pg_temp.v('r1')));
select pg_temp.as_user(3); select public.start_meal(pg_temp.v('m1'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(7)]);
insert into t values ('gast', public.add_meal_guest(pg_temp.v('m1'), 'Oma'));
insert into t values ('note3', public.rate_meal(pg_temp.v('m1'), 4, 4, 4, 4, 'von U3'));
insert into storage.objects (bucket_id, name, owner_id) select 'photos', 'meals/' || pg_temp.s('m1') || '/' || pg_temp.u(3) || x, pg_temp.u(3)::text from unnest(array['.jpg', '_t.jpg']) x;
select public.add_meal_photo(pg_temp.v('m1'), 'meals/' || pg_temp.s('m1') || '/' || pg_temp.u(3) || '.jpg', 'meals/' || pg_temp.s('m1') || '/' || pg_temp.u(3) || '_t.jpg');
select public.share_rating(pg_temp.v('note3'), 'rating', 'green');
select pg_temp.as_user(1); select public.rate_meal(pg_temp.v('m1'), 4, 4, 4, 4, 'von U1');
select pg_temp.as_user(2); select public.rate_meal(pg_temp.v('m1'), 4, 4, 4, 4, 'von U2');
select pg_temp.as_user(7); select public.rate_meal(pg_temp.v('m1'), 4, 4, 4, 4, 'von U7');
select pg_temp.as_user(4);
do $$ begin assert (select count(*) from public.places) = 0, 'Freunde sehen das Restaurant erst nach dem Festmahl'; end $$;
select pg_temp.as_user(3); select public.finish_meal(pg_temp.v('m1'));
select pg_temp.as_user(7); select public.leave_group(pg_temp.v('g'));

-- Runde 2: U3 ist wieder ausgelost. Die Lose von U1 und U2 sind noch zu, U2 war zu spät und hat ein Goldenes Ticket eingesetzt.
select pg_temp.as_user(1); insert into t values ('r2', public.start_rotation(pg_temp.v('g')));
insert into t values ('Geheimtipp', pg_temp.place('Geheimtipp', p_provider => 'osm', p_provider_ref => 'node/2'));
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Geheimtipp'), 'psst');
select public.poke_missing(pg_temp.v('r2'));
select pg_temp.as_user(3); insert into t values ('Pizzeria', pg_temp.place('Pizzeria', p_provider => 'osm', p_provider_ref => 'node/1'));
insert into t values ('los3', public.submit_entry(pg_temp.v('r2'), pg_temp.v('Pizzeria'), 'Holzofen'));
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r2'));
insert into t values ('d2', public.set_meal_date(pg_temp.v('r2'), '2099-12-20 18:30+00'));
select pg_temp.as_user(3); select public.answer_meal_date(pg_temp.v('d2'), true);
select pg_temp.as_user(1); insert into t values ('m2', public.draw_rotation(pg_temp.v('r2')));
select pg_temp.as_user(2); insert into t values ('Hinterhof', pg_temp.place('Hinterhof', 'Hof 3'));
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Hinterhof'), 'leise');
insert into t values ('veto', public.report_entry(pg_temp.v('los3'), 'veto'));

-- Und was es außerhalb der Gruppe gibt
insert into t values ('Merkort', pg_temp.place('Merkort', p_provider => 'osm', p_provider_ref => 'node/4'));
insert into public.saved_places (place_id, note) values (pg_temp.v('Merkort'), 'mal hin');
select pg_temp.as_user(3); select public.set_notification_pref('nudged', false);
select public.register_push_device('ExponentPushToken[u3]', 'ios');
select pg_temp.as_user(4);
insert into t values ('Strandbar', pg_temp.place('Strandbar', p_provider => 'osm', p_provider_ref => 'node/3')), ('Stammlokal', pg_temp.place('Stammlokal'));
select public.save_solo_rating(pg_temp.v('Strandbar'), 5, 5, 5, 5, 'geteilt von U4', p_visited_on => '2026-12-20');
select public.save_solo_rating(pg_temp.v('Stammlokal'), 5, 5, 5, 5, 'privat von U4', 'private', p_visited_on => '2026-12-20');
select pg_temp.as_user(6); insert into t values ('Fremdlokal', pg_temp.place('Fremdlokal'));
reset role;

-- Was U<i> auf eine Abfrage mit einem Wert bekommt, „-“ ohne Leserecht
create function pg_temp.sees(i int, query text) returns text language plpgsql as $$
declare
  v text;
begin
  perform pg_temp.as_user(i);
  set local role authenticated;
  begin execute query into v; exception when insufficient_privilege then v := '-'; end;
  reset role;
  return coalesce(v, '');
end $$;

-- Jede Person sieht genau ihre Zeilen (everyone_sees_exactly_their_rows). Ohne eigene Abfrage steht hier die Zahl der Zeilen.
-- Jede neue Tabelle und jede neue Lese-Funktion braucht hier eine Zeile, sonst ist der Test rot.
create temp table sight (name text primary key, fremd text, angefragt text, befreundet text, gegangen text, mitglied text, ausgelost text, admin text, query text);
insert into sight values
  ('groups',             0, 0, 0, 0, 1, 1, 1),
  ('group_members',      0, 0, 0, 0, 5, 5, 5),  -- mit U7 als „Gelöschter User“ und der Oma
  ('group_invites',      0, 0, 0, 0, 0, 0, 1),
  ('rotations',          0, 0, 0, 0, 2, 2, 2),
  ('draws',              0, 0, 0, 0, 2, 2, 2),
  ('ticket_uses',        0, 0, 0, 0, 1, 0, 0),  -- nur das eigene
  ('entry_reports',      0, 0, 0, 0, 1, 1, 1),
  ('entry_report_votes', 0, 0, 0, 0, 1, 1, 1),
  ('meal_dates',         0, 0, 0, 0, 2, 2, 2),
  ('meal_date_answers',  0, 0, 0, 0, 2, 2, 2),
  ('meals',              0, 0, 0, 0, 2, 2, 2),
  ('meal_participants',  0, 0, 0, 0, 5, 5, 5),
  ('photos',             0, 0, 0, 0, 1, 1, 1),
  ('meal_scores',        0, 0, 0, 0, 1, 1, 1),
  ('friendships',        0, 1, 1, 0, 0, 2, 0),
  ('saved_places',       0, 0, 0, 0, 1, 0, 0),
  ('profile_private',    1, 1, 1, 1, 1, 1, 1),
  ('posts',              0, 0, 2, 0, 0, 1, 0),
  ('push_devices',       0, 0, 0, 0, 0, 1, 0),
  ('notification_prefs', 0, 0, 0, 0, 0, 1, 0),
  ('pokes',              '-', '-', '-', '-', '-', '-', '-');
insert into sight values
  ('notifications',    0, 0, 0, 1, 2, 2, 0, 'select count(*) from public.notifications where event = ''round_started'''),
  ('rotation_entries', '', '', '', '', 'done drawn pot', 'done drawn', 'done drawn pot',
     'select string_agg(state, '' '' order by state) from public.rotation_entries'),
  ('ratings', '', '', 'geteilt von U4, privat von U4', 'von U7', 'von U1, von U2, von U3, von U7',
     'von U1, von U2, von U3, von U7', 'von U1, von U2, von U3, von U7',
     'select string_agg(comment, '', '' order by comment) from public.ratings'),
  ('places', 'Fremdlokal', '', 'Eckkneipe, Stammlokal, Strandbar', 'Eckkneipe, Imbiss', 'Eckkneipe, Hinterhof, Merkort, Pizzeria',
     'Eckkneipe, Pizzeria, Strandbar', 'Eckkneipe, Geheimtipp, Pizzeria',
     'select string_agg(name, '', '' order by name) from public.places'),
  ('profiles', 'U6', 'U3 U5', 'U3 U4', 'U7', 'U1 U2 U3', 'U1 U2 U3 U4 U5', 'U1 U2 U3',
     'select string_agg(display_name, '' '' order by display_name) from public.profiles'),
  -- Lese-Funktionen
  ('pot_status',          0, 0, 0, 0, 3, 3, 3, 'select count(entry_id) from public.pot_status(pg_temp.v(''r2''))'),
  ('fremde Tickets',      0, 0, 0, 0, 0, 0, 0, 'select count(tickets_left) from public.pot_status(pg_temp.v(''r2'')) where member_id not in (select id from public.group_members where user_id = auth.uid())'),
  ('meal_guests',         0, 0, 0, 0, 1, 1, 1, 'select count(*) from public.meal_guests(pg_temp.v(''m1''))'),
  ('meal_raters',         0, 0, 0, 0, 5, 5, 5, 'select count(*) from public.meal_raters(pg_temp.v(''m1''))'),
  ('group_member_stats',  0, 0, 0, 0, 4, 4, 4, 'select count(*) from public.group_member_stats(pg_temp.v(''g''))'),
  ('group_place_scores',  0, 0, 0, 0, 1, 1, 1, 'select count(*) from public.group_place_scores(pg_temp.v(''g''))'),
  ('my_stats',            0, 0, 0, 1, 1, 1, 1, 'select visits from public.my_stats()'),  -- auch, wer gegangen ist (Schritt 25)
  ('feed', '', '', 'geteilt von U4, privat von U4, von U3', '', '', 'geteilt von U4, von U3', '', 'select string_agg(text, '', '' order by text) from public.feed()'),
  ('place_request', '', '', 'Eckkneipe', 'Eckkneipe', 'Eckkneipe', 'Eckkneipe', 'Eckkneipe',
     'select string_agg(p ->> ''name'', '', '') from jsonb_array_elements(public.place_request(''search'', ''kneipe'') -> ''places'') p'),
  ('place_page', '', '', '0', '0', '1', '1', '1', 'select jsonb_array_length(public.place_page(pg_temp.v(''g''), pg_temp.v(''Eckkneipe'')) -> ''visits'')'),
  ('my_groups', '', '', '', '', 'drawn', 'drawn my_turn', 'drawn', 'select string_agg(concat_ws('' '', phase, my_part), '', '') from public.my_groups()'),
  -- Jedes Restaurant, das irgendwo auf der Startseite steht: das eigene Los, das ausgeloste und das letzte Festmahl
  ('group_home', '', '', '', '', 'Eckkneipe, Hinterhof, Pizzeria', 'Eckkneipe, Pizzeria', 'Eckkneipe, Geheimtipp, Pizzeria',
     'select string_agg(distinct p #>> ''{}'', '', '') from jsonb_path_query(public.group_home(pg_temp.v(''g'')), ''$.**.place.name'') p'),
  ('rounds',              0, 0, 0, 0, 2, 2, 2, 'select count(*) from public.rounds(pg_temp.v(''g''))'),
  ('round_page', '', '', '', '', '1', '1', '1', 'select jsonb_array_length(public.round_page(pg_temp.v(''r1'')) -> ''meals'')'),
  ('meal_page', '', '', '', '', 'von U1, von U2, von U3, von U7', 'von U1, von U2, von U3, von U7', 'von U1, von U2, von U3, von U7',
     'select string_agg(r ->> ''comment'', '', '' order by r ->> ''comment'') from jsonb_array_elements(public.meal_page(pg_temp.v(''m1'')) -> ''reviews'') r'),
  ('group_stats', '', '', '', '', '1', '1', '1', 'select public.group_stats(pg_temp.v(''g'')) ->> ''visits'''),
  ('group_photos',        0, 0, 0, 0, 1, 1, 1, 'select count(*) from public.group_photos(pg_temp.v(''g''))'),
  ('friend_profile',      0, 0, 1, 0, 0, 0, 0, 'select count(*) from public.friend_profile(pg_temp.u(3))'),
  ('my_friends', '', '', 'U3', '', '', 'U4', '', 'select string_agg(name, '' '') from public.my_friends()'),
  ('friend_requests',     0, 0, 0, 0, 0, 1, 0, 'select count(*) from public.friend_requests()'),
  ('current_invite',      0, 0, 0, 0, 1, 1, 1, 'select count(*) from public.current_invite(pg_temp.v(''g''))'),
  ('preview_invite', 'ok', 'ok', 'ok', 'ok', 'already_member', 'already_member', 'already_member',
     'select public.preview_invite(pg_temp.s(''inv'')) ->> ''state''');  -- den Rest prüft codes_test
do $$
declare
  v text;
begin
  select string_agg(format('%s (%s): erwartet „%s“, sieht „%s“', s.name, p.who, p.expected, x.seen), E'\n') into v
    from sight s,
         lateral (values (6, 'fremd', fremd), (5, 'angefragt', angefragt), (4, 'befreundet', befreundet), (7, 'gegangen', gegangen),
                         (2, 'Mitglied', mitglied), (3, 'ausgelost', ausgelost), (1, 'Admin', admin)) p (i, who, expected),
         lateral pg_temp.sees(p.i, coalesce(s.query, format('select count(*) from public.%I', s.name))) x (seen)
   where x.seen <> p.expected;
  assert v is null, E'\n' || v;
  select string_agg(name, ', ') into v from (
    select relname as name from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm')
    union select proname from pg_proc where pronamespace = 'public'::regnamespace
       -- Lesen heißt: nicht volatile, viele Zeilen oder jsonb. Wer stable vergisst, fällt so trotzdem auf.
       and (provolatile <> 'v' or proretset or prorettype in ('json'::regtype, 'jsonb'::regtype))
       and proname not in ('join_group', 'add_friend_by_code', 'start_meal')  -- die tun etwas und antworten: codes_test, meal_rating_test
       and has_function_privilege('authenticated', oid, 'execute') and not has_function_privilege('anon', oid, 'execute')) x
   where name not in (select name from sight);
  assert v is null, 'hier fehlt eine Zeile für: ' || v;
end $$;

-- Wer eine Zeile sieht, die auf ein Restaurant zeigt, sieht auch das Restaurant. Sonst fehlt der App der Name.
create function pg_temp.places_missing() returns text language sql as $$
  select string_agg(format('%s.%s bei U%s', c.conrelid::regclass, a.attname, i), ', ')
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1], generate_series(1, 7) i
   where c.confrelid = 'private.places'::regclass and c.connamespace = 'public'::regnamespace
     and pg_temp.sees(i, format('select count(*) from %s x where %I is not null and not exists (select 1 from public.places p where p.id = x.%2$I)',
                                c.conrelid::regclass, a.attname)) <> '0' $$;
do $$ begin assert pg_temp.places_missing() is null, 'Restaurant unsichtbar: ' || pg_temp.places_missing(); end $$;

-- Ein Los ist zu, bis es ausgelost ist, auch für Admins (admin_cannot_read_sealed_lot). Das Goldene Ticket verrät es auch nicht,
-- das steht oben in der Zeile ticket_uses (ticket_does_not_reveal_place).
set role authenticated;
select pg_temp.as_user(1);
do $$ begin
  assert (select array_agg(member_id order by member_id) from public.rotation_entries where rotation_id = pg_temp.v('r2'))
    = (select array_agg(id order by id) from public.group_members where id in (pg_temp.mem(1), pg_temp.mem(3))), 'nur das eigene und das ausgeloste';
end $$;

-- An einem Restaurant steht weder wer noch wann. Sonst zeigt der Vergleich mit pot_status, wem es gehört
-- (new_place_does_not_betray_lot). Auch die Reihenfolge sagt nichts: Ohne Sortierung käme zuerst, was zuerst angelegt wurde.
select pg_temp.as_user(6);
select count(pg_temp.place('Reihe ' || i)) from generate_series(1, 12) i;
do $$ begin
  assert (select array_agg(id) from (select id from public.places) x) = (select array_agg(id order by id) from public.places), 'Reihenfolge';
end $$;
reset role;
do $$
declare
  v text := (select string_agg(format('%s.%s', table_schema, column_name), ', ') from information_schema.columns
              where table_name = 'places' and column_name <> 'id' and data_type ~ 'uuid|time|date');
begin
  assert v is null, 'verrät ein Los: ' || v;
end $$;

-- Ob ein Restaurant im Topf liegt, erfährt nur, wer gerade einwerfen darf (taken_is_no_oracle).
-- Die Nummer eines OSM-Orts bekommt man auch ohne Los.
set role authenticated;
select pg_temp.as_user(2);
do $$ begin assert pg_temp.place('Geheimtipp', p_provider => 'osm', p_provider_ref => 'node/2') = pg_temp.v('Geheimtipp'), 'derselbe Ort'; end $$;
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Geheimtipp'), 'x')$$, 'no_ticket_left');
select pg_temp.expect_error($$select public.replace_entry(pg_temp.v('los3'), pg_temp.v('Geheimtipp'), 'x')$$, 'nothing_to_replace');
select pg_temp.as_user(1); update public.groups set tickets_per_rotation = 2;
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Geheimtipp'), 'x')$$, 'place_taken');
-- Raten ist nie umsonst (guess_costs_a_ticket). Mit leerem Plädoyer klingt jedes Restaurant gleich. Und weil eine Anfrage nach dem
-- Aufruf noch scheitern und alles zurückrollen kann, sagt der Aufruf selbst nichts: Das kommt erst beim Speichern.
select pg_temp.expect_error(format('select public.submit_entry(pg_temp.v(%L), pg_temp.v(%L), %L)', 'r2', k, ''), 'note_check') from unnest(array['Geheimtipp', 'Merkort']) k;
begin;
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Geheimtipp'), 'x');
rollback;
-- U1 nimmt für ein Ticket ein anderes Restaurant. Das alte steht noch im Ticket, also sieht U1 es weiter.
-- In der Liste, wer abgegeben hat, bleibt U1 vorn: Wer sein Los ändert, sieht man dort nicht.
select pg_temp.as_user(1); insert into t values ('Zweite Wahl', pg_temp.place('Zweite Wahl', p_provider => 'osm', p_provider_ref => 'node/5'));
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Zweite Wahl'), 'doch lieber das');
do $$ begin
  assert (select string_agg(p.name, ' statt ' order by p.id = u.old_place_id) from public.ticket_uses u join public.places p on p.id in (u.old_place_id, u.new_place_id))
    = 'Zweite Wahl statt Geheimtipp', 'beide stehen im Ticket';
  assert (select array_agg(member_id) from public.pot_status(pg_temp.v('r2')) where entry_id is not null) = array[pg_temp.mem(1), pg_temp.mem(3), pg_temp.mem(2)], 'Reihenfolge der Abgabe';
end $$;

-- Von Hand angelegte Orte kann nur benutzen, wer sie sehen darf, auch wenn jemand die Nummer kennt (stranger_cannot_read_manual_place)
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Hinterhof'), 'x')$$, 'place_not_found');
select pg_temp.as_user(6);
select pg_temp.expect_error($$insert into public.saved_places (place_id) values (pg_temp.v('Hinterhof'))$$, 'row-level security');
select pg_temp.expect_error($$select public.save_solo_rating(pg_temp.v('Hinterhof'), 1, 1, 1, 1, 'x', p_visited_on => '2026-12-20')$$, 'place_not_found');
do $$ begin assert pg_temp.place('Hinterhof', 'Hof 3') <> pg_temp.v('Hinterhof'), 'ein eigener Ort, nicht der von U2'; end $$;
-- Nach der Auslosung gehört er der Gruppe (group_reads_manual_place_after_draw): U2 schlägt die Eckkneipe von U3 selbst vor
select pg_temp.as_user(2);
insert into public.saved_places (place_id) values (pg_temp.v('Eckkneipe'));
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('Eckkneipe'), 'nochmal');
-- Freunde können merken, was geteilt wurde
select pg_temp.as_user(4); insert into public.saved_places (place_id) values (pg_temp.v('Eckkneipe'));

-- Heimatstadt, Freundescode und Sprache liest nur die Person selbst (groupmate_cannot_read_city_or_code)
select pg_temp.as_user(3); update public.profile_private set home_city = 'Hannover';
select pg_temp.expect_error($$update public.profile_private set friend_code = 'AAAAAAAA'$$, 'permission denied');
select pg_temp.expect_error($$delete from public.profile_private$$, 'permission denied');
reset role;
do $$
declare
  v text := (select string_agg(format('%s.%s', table_name, column_name), ', ') from information_schema.columns
              where table_schema = 'public' and column_name in ('home_city', 'friend_code', 'locale') and table_name <> 'profile_private');
begin
  assert v is null, 'gehört in profile_private: ' || v;
  assert (select string_agg(home_city, ', ') from public.profile_private) = 'Hannover', 'U3 ändert nur die eigene Stadt';
  assert (select count(distinct friend_code) from public.profile_private) = 7, 'alle haben einen Code';
end $$;

-- Den Gast-Link kennt nur, wer eingeladen hat (member_cannot_read_guest_code). Die Oma kommt mit ihm trotzdem rein.
do $$ begin
  assert (select code from private.guest_links) = pg_temp.s('gast'), 'add_meal_guest nennt ihn';
  assert public.guest_meal(pg_temp.s('gast')) ->> 'guest' = 'Oma', 'der Link geht';
end $$;

-- „Gibt es nicht mehr“: U3 bleibt dran, also sieht die Gruppe das Los, auch mit dem neuen Restaurant. Gibt U3 es zurück, liegt es
-- wieder verdeckt im Topf. Meldungen und Stimmen hat die Gruppe schon gesehen, sie bleiben sichtbar.
set role authenticated;
select pg_temp.as_user(1); select public.vote_report(pg_temp.v('veto'), false);
select pg_temp.as_user(3); select public.vote_report(pg_temp.v('veto'), false);
select public.report_entry(pg_temp.v('los3'), 'closed');
select pg_temp.as_user(2);
do $$ begin assert (select state from public.rotation_entries where id = pg_temp.v('los3')) = 'replace', 'noch offen'; end $$;
select pg_temp.as_user(3);
select pg_temp.expect_error($$select public.replace_entry(pg_temp.v('los3'), pg_temp.v('Eckkneipe'), 'x')$$, 'place_taken');
select pg_temp.expect_error($$select public.replace_entry(pg_temp.v('los3'), pg_temp.v('Eckkneipe'), '')$$, 'note_check');
begin;
select public.replace_entry(pg_temp.v('los3'), pg_temp.v('Eckkneipe'), 'x');
rollback;
select public.replace_entry(pg_temp.v('los3'), pg_temp.place('Ersatz'), 'neu');
select pg_temp.as_user(2);
do $$ begin
  assert (select state from public.rotation_entries where id = pg_temp.v('los3')) = 'drawn', 'bleibt dran';
  assert exists (select 1 from public.places where name = 'Ersatz'), 'und alle kennen den Ersatz';
  assert (select count(*) from public.entry_reports) = 2 and (select count(*) from public.entry_report_votes) = 4, 'Meldungen bleiben';
end $$;
select pg_temp.as_user(3); select public.skip_drawn((select id from public.meals where entry_id = pg_temp.v('los3')));
select pg_temp.as_user(2);
do $$ begin assert not exists (select 1 from public.rotation_entries where id = pg_temp.v('los3')), 'wieder zu'; end $$;
-- Der Admin nimmt ein Los heraus, ohne es zu sehen (admin_removes_lot_unseen). Danach sieht es nur noch U3.
select pg_temp.as_user(1);
select public.remove_entry((select entry_id from public.pot_status(pg_temp.v('r2')) where member_id = pg_temp.mem(3)));
do $$ begin assert (select string_agg(state, ' ' order by state) from public.rotation_entries) = 'done pot', 'U1 sieht es auch danach nicht'; end $$;
select pg_temp.as_user(3);
do $$ begin assert (select string_agg(state, ' ' order by state) from public.rotation_entries) = 'done dropped', 'U3 schon'; end $$;
reset role;
do $$ begin assert pg_temp.places_missing() is null, 'Restaurant unsichtbar: ' || pg_temp.places_missing(); end $$;

-- Konto weg: Alles Private geht mit, das Restaurant bleibt für die Gruppe
set role authenticated;
select pg_temp.as_user(3); select public.delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from public.profile_private where user_id = pg_temp.u(3)), 'nichts Privates bleibt';
  assert not exists (select 1 from private.place_owners where user_id = pg_temp.u(3)), 'nichts gehört U3 mehr';
  assert pg_temp.sees(2, 'select count(*) from public.places where name = ''Eckkneipe''') = '1', 'U2 war dort';
end $$;

-- Ein altes Veto deckt nichts auf (old_veto_opens_nothing). U4, U5 und U6 spielen, nur U6 hat ein Los.
set role authenticated;
select pg_temp.as_user(4); update t set v = public.create_group('Neue Runde') where k = 'g';
update public.groups set scheduling = 'spontaneous', min_participants = 2;
update t set v = public.create_invite(pg_temp.v('g')) where k = 'inv';
select pg_temp.as_user(5); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(6); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(4); insert into t values ('r', public.start_rotation(pg_temp.v('g')));
select pg_temp.as_user(6); insert into t values ('los6', public.submit_entry(pg_temp.v('r'), pg_temp.v('Fremdlokal'), 'alt'));
select pg_temp.as_user(4); select public.close_pot(pg_temp.v('r')); insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
-- U5 legt ein Veto ein, U6 kann nicht und nimmt für ein Goldenes Ticket ein neues Restaurant. Dann stimmt U4 dem Veto noch zu.
select pg_temp.as_user(5); update t set v = public.report_entry(pg_temp.v('los6'), 'veto') where k = 'veto';
select pg_temp.as_user(6); select public.skip_drawn(pg_temp.v('m'));
select public.submit_entry(pg_temp.v('r'), pg_temp.place('Neues Geheimnis'), 'psst');
select pg_temp.as_user(4);
select pg_temp.expect_error($$select public.vote_report(pg_temp.v('veto'), true)$$, 'vote_over');
do $$ begin
  assert not exists (select 1 from public.rotation_entries), 'das neue Los bleibt zu';
end $$;
-- Nochmal ausgelost. Diesmal beginnt das Festmahl, bevor U4 zustimmt.
update t set v = public.draw_rotation(pg_temp.v('r')) where k = 'm';
select pg_temp.as_user(5); update t set v = public.report_entry(pg_temp.v('los6'), 'veto') where k = 'veto';
select pg_temp.as_user(6); select public.start_meal(pg_temp.v('m'), array[pg_temp.mem(4)]);
select pg_temp.as_user(4);
select pg_temp.expect_error($$select public.vote_report(pg_temp.v('veto'), true)$$, 'vote_over');
do $$ begin
  assert (select state from public.rotation_entries) = 'drawn', 'und U6 muss nichts ersetzen';
end $$;
select public.cancel_meal(pg_temp.v('m')); select public.remove_entry(pg_temp.v('los6'));

-- Durchprobieren geht nicht (guessing_lots_is_stopped): Nach 20 neuen Restaurants in 24 Stunden ist Schluss, bei offenem Topf
-- (dort kostet ein Wechsel nichts) und bei geschlossenem. Gehen und Wiederkommen hilft nicht, auch wenn es neue Goldene Tickets
-- bringt. Das Plädoyer lässt sich weiter ändern, und andere merken nichts.
update t set v = public.start_rotation(pg_temp.v('g')) where k = 'r';
reset role; delete from private.attempts; set role authenticated;
select pg_temp.as_user(6); insert into t select x, pg_temp.place(x) from unnest(array['A', 'B']) x;
select public.submit_entry(pg_temp.v('r'), pg_temp.v(case i % 2 when 1 then 'A' else 'B' end), 'x') from generate_series(1, 18) i;
select public.leave_group(pg_temp.v('g')); select public.join_group(pg_temp.s('inv'));
select public.submit_entry(pg_temp.v('r'), pg_temp.v('A'), 'wieder da'); select public.submit_entry(pg_temp.v('r'), pg_temp.v('B'), 'das zwanzigste');
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('A'), 'x')$$, 'too_many_lots');
select public.submit_entry(pg_temp.v('r'), pg_temp.v('B'), 'nur das Plädoyer');
select pg_temp.as_user(4); select public.submit_entry(pg_temp.v('r'), pg_temp.place('C'), 'von U4');
select public.close_pot(pg_temp.v('r'));
select pg_temp.as_user(6); select public.leave_group(pg_temp.v('g')); select public.join_group(pg_temp.s('inv'));
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('A'), 'mit neuem Ticket')$$, 'too_many_lots');
reset role; update private.attempts set tried_at = now() - interval '23 hours'; set role authenticated;
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('A'), 'mit neuem Ticket')$$, 'too_many_lots');
reset role; update private.attempts set tried_at = now() - interval '25 hours'; set role authenticated;
select public.submit_entry(pg_temp.v('r'), pg_temp.v('A'), 'am nächsten Tag');
\echo 'ALLE TESTS OK'
