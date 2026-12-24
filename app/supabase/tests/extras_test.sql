-- Fotos, Gäste, Freunde und Sonderfressung. Basis: stub_supabase.sql + alle Migrationen.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test', jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 6) i;
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;
create function pg_temp.u(i int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.as_user(i int) returns void language sql as $$ select set_config('request.jwt.claim.sub', pg_temp.u(i)::text, false) $$;
create function pg_temp.v(key text) returns uuid language sql as $$ select v::uuid from t where k = key $$;
create function pg_temp.s(key text) returns text language sql as $$ select v from t where k = key $$;
create function pg_temp.mem(i int) returns uuid language sql as $$
  select id from public.group_members where user_id = pg_temp.u(i) and group_id = pg_temp.v('g') $$;
create function pg_temp.expect_error(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(needle in sqlerrm) = 0 then raise exception 'falscher Fehler: % (erwartet %)', sqlerrm, needle; end if;
    return;
  end;
  raise exception 'kein Fehler bei: %', sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Gruppe mit U1..U4, Fressung läuft
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Extras'));
update public.groups set scheduling = 'spontaneous';  -- Termin-Modus testet extras_test
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(4); select public.join_group(pg_temp.s('inv'));
insert into t values ('p', public.upsert_place('Ort', null, 'Hannover', null, null, 'manual', null));
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g')));
select pg_temp.as_user(1); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p'), 'a');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Ort 2'), 'b');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Ort 3'), 'c');
select pg_temp.as_user(4); select public.submit_entry(pg_temp.v('r'), public.upsert_place('Ort 4'), 'd');
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r'));
insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
select set_config('request.jwt.claim.sub', (select gm.user_id::text from public.meals m join public.group_members gm on gm.id = m.host_member_id where m.id = pg_temp.v('m')), false);
select public.start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);

-- Gast per Link
select pg_temp.as_user(1);
insert into t values ('tok', public.add_meal_guest(pg_temp.v('m'), 'Oma'));
reset role; set role anon;
select pg_temp.expect_error($$select public.add_meal_guest(pg_temp.v('m'), 'x')$$, 'permission denied');
do $$ begin assert (select guest_name from public.guest_meal(pg_temp.s('tok'))) = 'Oma'; end $$;
select pg_temp.expect_error($$select * from public.guest_meal('falsch')$$, 'gilt nicht mehr');
select public.submit_guest_rating(pg_temp.s('tok'), 5, 4.5, 4, 4, 'Lecker');
select public.submit_guest_rating(pg_temp.s('tok'), 4.5, 4.5, 4, 4, 'Doch 4,5');
reset role; set role authenticated;

-- Fotos: eigener Ordner, höchstens 6, mit Premium 10
select pg_temp.as_user(1);
insert into t values ('rt', public.rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'gut'));
select pg_temp.expect_error($$select public.add_rating_photo(pg_temp.v('rt'), 'fremd/x.jpg')$$, 'Falscher Speicherort');
select public.add_rating_photo(pg_temp.v('rt'), pg_temp.s('rt') || '/a.jpg') where false;  -- nur Syntax
do $$ declare pre text := pg_temp.u(1)::text || '/' || pg_temp.s('rt') || '/'; begin
  perform public.add_rating_photo(pg_temp.v('rt'), pre || i || '.jpg', pre || i || '-thumb.jpg', 'main') from generate_series(1, 6) i;
end $$;
select pg_temp.expect_error($$select public.add_rating_photo(pg_temp.v('rt'), pg_temp.u(1)::text || '/' || pg_temp.s('rt') || '/7.jpg')$$, 'Mehr als 6');
reset role; update public.groups set premium_until = now() + interval '1 month'; set role authenticated;
select public.add_rating_photo(pg_temp.v('rt'), pg_temp.u(1)::text || '/' || pg_temp.s('rt') || '/7.jpg');
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.add_rating_photo(pg_temp.v('rt'), pg_temp.u(2)::text || '/x.jpg')$$, 'eigenen Bewertung');
do $$ begin assert (select count(*) from public.rating_photos) = 0, 'Fotos verdeckt, solange B nicht bewertet hat'; end $$;
select public.rate_meal(pg_temp.v('m'), 3, 3, 3, 3, 'ok');
do $$ begin assert (select count(*) from public.rating_photos) = 7, 'jetzt sichtbar'; end $$;
select pg_temp.as_user(3); select public.rate_meal(pg_temp.v('m'), 3, 3, 3, 3, 'ok');
do $$ begin assert (select status from public.meals where id = pg_temp.v('m')) = 'running', 'U4 fehlt noch'; end $$;
select pg_temp.as_user(4); select public.rate_meal(pg_temp.v('m'), 3, 3, 3, 3, 'ok');
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m')) = 'completed', 'alle inkl. Gast bewertet';
  assert (select count(*) from public.ratings where member_id = (select guest_member_id from public.guest_links)) = 1;
end $$;
reset role; set role anon;
select pg_temp.expect_error($$select public.submit_guest_rating(pg_temp.s('tok'), 1, 1, 1, 1, 'zu spät')$$, 'solange die Fressung läuft');
reset role; set role authenticated;

-- Freunde: U5 kennt niemanden, fragt U1 per Code an
select pg_temp.as_user(1);
insert into t select 'code1', friend_code from public.profiles where id = pg_temp.u(1);
select pg_temp.as_user(5);
do $$ begin assert public.add_friend_by_code(lower(pg_temp.s('code1'))) = 'pending'; end $$;
select pg_temp.expect_error($$select public.add_friend_by_code('XXXXXXXX')$$, 'gibt es nicht');
insert into t values ('solo', public.save_solo_rating(pg_temp.v('p'), 5, 5, 5, 5, 'Sonderfressung mit Kollegen'));
insert into t values ('priv', public.save_solo_rating(pg_temp.v('p'), 2, 2, 2, 2, 'nur für mich', 'private'));
select pg_temp.as_user(1);
do $$ begin
  assert (select count(*) from public.profiles where id = pg_temp.u(5)) = 1, 'Anfragender sichtbar';
  assert (select count(*) from public.ratings where meal_id is null) = 0, 'vor dem Annehmen kein Feed';
end $$;
select public.answer_friend(pg_temp.u(5), true);
do $$ begin
  assert (select count(*) from public.ratings where meal_id is null) = 1, 'Feed zeigt Sonderfressung, nicht die private';
  assert (select count(*) from public.ratings where meal_id is not null) = 5, 'Gruppenbewertungen sieht U5 nicht, U1 schon';
end $$;
select pg_temp.as_user(5);
do $$ begin assert (select count(*) from public.ratings where meal_id is not null) = 0, 'Freund sieht keine Gruppendaten'; end $$;
select pg_temp.expect_error($$select public.add_friend_from_group(pg_temp.mem(2))$$, 'nicht hinzufügen');
-- Freund aus der Gruppe: U2 fragt U3 an, U3 fragt zurück -> Freunde
select pg_temp.as_user(2); select public.add_friend_from_group(pg_temp.mem(3));
select pg_temp.as_user(3); do $$ begin assert public.add_friend_from_group(pg_temp.mem(2)) = 'accepted'; end $$;
-- Sonderfressung ändern/löschen nur eigene
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.delete_solo_rating(pg_temp.v('solo'))$$, 'Nur eigene');
select pg_temp.as_user(5);
select public.save_solo_rating(pg_temp.v('p'), 4, 4, 4, 4, 'geändert', 'friends', pg_temp.v('solo'));
select public.delete_solo_rating(pg_temp.v('priv'));
-- Freundschaft beenden
select public.answer_friend(pg_temp.u(1), false);
select pg_temp.as_user(1);
do $$ begin assert (select count(*) from public.ratings where meal_id is null) = 0, 'nach Ende kein Feed mehr'; end $$;

-- Mitglieder sind keine Admins
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.create_invite(pg_temp.v('g'))$$, 'Nur Admins');
select pg_temp.expect_error($$select public.set_member_role(pg_temp.mem(2), 'admin')$$, 'Nur Admins');

-- Spontan: Ausgeloster kann nicht -> raus, neu ziehen (noch läuft Rotation r mit 3 Vorschlägen im Topf)
select pg_temp.as_user(1);
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
insert into t select 'skipped', entry_id from public.meals where id = pg_temp.v('m2');
select pg_temp.as_user(3);
select pg_temp.expect_error($$select public.skip_drawn(pg_temp.v('m2'))$$, 'Nur der Ausgeloste') where (select host_member_id from public.meals where id = pg_temp.v('m2')) <> pg_temp.mem(3);
select pg_temp.as_user(1);
select public.skip_drawn(pg_temp.v('m2'));
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m2')) = 'cancelled';
  assert (select state = 'pot' and sits_out_next from public.rotation_entries where id = pg_temp.v('skipped'));
end $$;
insert into t values ('m3', public.draw_rotation(pg_temp.v('r')));
do $$ begin assert (select entry_id from public.meals where id = pg_temp.v('m3')) <> pg_temp.v('skipped'), 'neu gezogen, nicht derselbe'; end $$;
select public.skip_drawn(pg_temp.v('m3'));

-- Mit Termin (Standard): ohne Termin kein Ziehen, nur wer zusagt kommt in Frage
update public.groups set scheduling = 'planned';
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'Erst einen Termin');
select pg_temp.as_user(3);
select pg_temp.expect_error($$select public.set_meal_date(pg_temp.v('r'), now() + interval '3 days')$$, 'Nur Admins');
select pg_temp.as_user(1);
insert into t values ('d', public.set_meal_date(pg_temp.v('r'), now() + interval '3 days'));
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'niemand mit Vorschlag hat Zeit');
insert into t select 'yes', member_id::text from public.rotation_entries where rotation_id = pg_temp.v('r') and state = 'pot' order by submitted_at limit 1;
select set_config('request.jwt.claim.sub', (select user_id::text from public.group_members where id = pg_temp.v('yes')), false);
select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(1);
insert into t values ('m4', public.draw_rotation(pg_temp.v('r')));
do $$ begin
  assert (select host_member_id from public.meals where id = pg_temp.v('m4')) = pg_temp.v('yes'), 'nur Zusager gezogen';
  assert (select reserved_for is not null from public.meals where id = pg_temp.v('m4')), 'Termin übernommen';
  assert (select status from public.meal_dates where id = pg_temp.v('d')) = 'drawn';
end $$;
-- Ausgeloste:r meldet "kein Tisch": gilt sofort, der Termin bleibt offen, gleich neu ziehen
select set_config('request.jwt.claim.sub', (select user_id::text from public.group_members where id = pg_temp.v('yes')), false);
select public.report_entry((select entry_id from public.meals where id = pg_temp.v('m4')), 'no_table');
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m4')) = 'cancelled';
  assert (select status from public.meal_dates where id = pg_temp.v('d')) = 'open', 'Termin bleibt nach Meldung';
end $$;
select pg_temp.as_user(1);
insert into t values ('m5', public.draw_rotation(pg_temp.v('r')));
-- Zusager sagt doch ab: Termin wieder offen, neu ziehen findet niemanden
select set_config('request.jwt.claim.sub', (select user_id::text from public.group_members where id = pg_temp.v('yes')), false);
select public.skip_drawn(pg_temp.v('m5'));
do $$ begin assert (select status from public.meal_dates where id = pg_temp.v('d')) = 'open'; end $$;
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'niemand mit Vorschlag hat Zeit');

reset role;
select 'EXTRAS-TESTS OK';
