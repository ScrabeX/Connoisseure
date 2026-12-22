-- Abgleich mit dem Design: Rollen, Topf, Meldungen, Teilen, Statistik. Basis: stub_supabase.sql + alle Migrationen.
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

-- Gruppe mit U1..U4 (spontan), U1 Admin
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Design'));
update public.groups set scheduling = 'spontaneous', avatar_path = 'groups/x/a.jpg';
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
do $$ begin assert (select group_avatar from public.preview_invite(pg_temp.s('inv'))) = 'groups/x/a.jpg', 'Vorschau mit Bild'; end $$;
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(4); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g')));
select pg_temp.expect_error($$select public.close_pot(pg_temp.v('r'))$$, 'noch nichts');
select pg_temp.as_user(1); select public.submit_entry(pg_temp.v('r'), public.upsert_place('A'), 'a');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), public.upsert_place('B'), 'b');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), public.upsert_place('C'), 'c');
select pg_temp.as_user(4); select public.submit_entry(pg_temp.v('r'), public.upsert_place('D'), 'd');
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r'));

-- Admin meldet U4 "länger weg bis" (Zukunft), U3 "setzt aus": nur U1 oder U2 kann gezogen werden
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.set_entry_away((select id from public.rotation_entries where member_id = pg_temp.mem(4)), true)$$, 'Nur eigene');
select pg_temp.expect_error($$select public.set_entry_sits_out((select id from public.rotation_entries where member_id = pg_temp.mem(3)), true)$$, 'Nur Admins');
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.set_entry_away((select id from public.rotation_entries where member_id = pg_temp.mem(4)), true, now() - interval '1 day')$$, 'Zukunft');
select public.set_entry_away((select id from public.rotation_entries where member_id = pg_temp.mem(4)), true, now() + interval '2 weeks');
select public.set_entry_sits_out((select id from public.rotation_entries where member_id = pg_temp.mem(3)), true);
insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
do $$ begin assert (select host_member_id from public.meals where id = pg_temp.v('m')) in (pg_temp.mem(1), pg_temp.mem(2)), 'weg/aussetzen nicht gezogen'; end $$;
-- abgelaufenes "weg bis" zählt wieder
reset role; update public.rotation_entries set away_until = now() - interval '1 minute' where member_id = pg_temp.mem(4); set role authenticated;

-- Veto von anderen braucht Abstimmung
insert into t select 'host', host_member_id from public.meals where id = pg_temp.v('m');
select set_config('request.jwt.claim.sub', (select case when pg_temp.v('host') = pg_temp.mem(1) then pg_temp.u(3) else pg_temp.u(1) end)::text, false);
insert into t values ('rep', public.report_entry((select entry_id from public.meals where id = pg_temp.v('m')), 'no_table'));
do $$ begin assert (select status from public.entry_reports where id = pg_temp.v('rep')) = 'open', 'andere: Abstimmung'; end $$;
-- Ausgeloste:r stimmt mit Ja: entschieden, auch wenn andere zuerst gemeldet haben
select set_config('request.jwt.claim.sub', (select user_id::text from public.group_members where id = pg_temp.v('host')), false);
do $$ begin assert public.vote_report(pg_temp.v('rep'), true) = 'accepted', 'Ja der/des Ausgelosten reicht'; end $$;
do $$ begin assert (select status from public.meals where id = pg_temp.v('m')) = 'cancelled', 'abgesagt'; end $$;

-- Ausgeloste:r meldet selbst "kein Tisch": gilt sofort, Push sagt das auch
select pg_temp.as_user(1);
reset role; update public.rotation_entries set sits_out_next = false, away = false; set role authenticated;
insert into t values ('mx', public.draw_rotation(pg_temp.v('r')));
update t set v = (select host_member_id from public.meals where id = pg_temp.v('mx')) where k = 'host';
select set_config('request.jwt.claim.sub', (select user_id::text from public.group_members where id = pg_temp.v('host')), false);
select public.report_entry((select entry_id from public.meals where id = pg_temp.v('mx')), 'no_table');
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('mx')) = 'cancelled', 'sofort abgesagt';
  assert (select sits_out_next from public.rotation_entries where member_id = pg_temp.v('host')), 'setzt nächste Auslosung aus';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.notifications where title like '%fällt aus') = 3, 'die anderen 3 erfahren es';
  assert not exists (select 1 from public.notifications where body like '%Stimm ab!' and data->>'report_id' = (
    select id::text from public.entry_reports where entry_id = (select entry_id from public.meals where id = pg_temp.v('mx')) limit 1)), 'kein Abstimmen';
end $$;
set role authenticated;

-- Nächste Auslosung: U4 wieder dabei, Festmahl bis zum Ende
select pg_temp.as_user(1);
reset role; update public.rotation_entries set sits_out_next = false, away = false; set role authenticated;
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
select set_config('request.jwt.claim.sub', (select gm.user_id::text from public.meals m join public.group_members gm on gm.id = m.host_member_id where m.id = pg_temp.v('m2')), false);
select public.start_meal(pg_temp.v('m2'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);
select pg_temp.as_user(1); insert into t values ('rt1', public.rate_meal(pg_temp.v('m2'), 2, 2, 2, 2, 'streng'));
select pg_temp.as_user(2); select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'gut');
select pg_temp.as_user(3); select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'gut');
-- Teilen vor Abschluss: Freund U5 sieht es noch nicht
select pg_temp.as_user(5); insert into t select 'code5', friend_code from public.profiles where id = pg_temp.u(5);
select pg_temp.as_user(1); select public.add_friend_by_code(pg_temp.s('code5'));
select pg_temp.as_user(5); select public.answer_friend(pg_temp.u(1), true);
select pg_temp.as_user(1); select public.set_rating_shared(pg_temp.v('rt1'), true);
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.set_rating_shared(pg_temp.v('rt1'), true)$$, 'Nur eigene');
select pg_temp.as_user(5);
do $$ begin assert (select count(*) from public.ratings) = 0, 'vor Abschluss nicht im Feed'; end $$;
select pg_temp.as_user(4); select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'gut');
do $$ begin assert (select status from public.meals where id = pg_temp.v('m2')) = 'completed'; end $$;
select pg_temp.as_user(5);
do $$ begin assert (select count(*) from public.ratings) = 1, 'geteilte Bewertung im Feed'; end $$;
select pg_temp.as_user(1); select public.set_rating_shared(pg_temp.v('rt1'), false);
select pg_temp.as_user(5);
do $$ begin assert (select count(*) from public.ratings) = 0, 'zurückgenommen'; end $$;

-- Statistik
select pg_temp.as_user(1);
do $$ begin
  assert (select strictness from public.group_member_stats(pg_temp.v('g')) where member_id = pg_temp.mem(1)) = -2, 'U1 am strengsten';
  assert (select ratings from public.group_member_stats(pg_temp.v('g')) where member_id = pg_temp.mem(2)) = 1;
  assert (select sum(picks) from public.group_member_stats(pg_temp.v('g'), pg_temp.v('r'))) = 1, 'ein Pick';
  assert (select visits from public.my_stats()) = 1 and (select avg_given from public.my_stats()) = 2, 'Profilstatistik';
end $$;
select pg_temp.as_user(5);
do $$ begin assert (select count(*) from public.group_member_stats(pg_temp.v('g'))) = 0, 'Fremde sehen nichts'; end $$;

-- Abgelaufenes "weg bis" zählt wieder: nur noch weg-Vorschläge im Topf
reset role;
update public.rotation_entries set away = true, away_until = null, sits_out_next = false where state = 'pot';
insert into t select 'expired', id from public.rotation_entries where state = 'pot' order by id limit 1;
update public.rotation_entries set away_until = now() - interval '1 minute' where id = pg_temp.v('expired');
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('m3', public.draw_rotation(pg_temp.v('r')));
do $$ begin assert (select entry_id from public.meals where id = pg_temp.v('m3')) = pg_temp.v('expired'), 'abgelaufen = wieder dabei'; end $$;

-- Solo mit Datum
select public.save_solo_rating(public.upsert_place('Solo'), 4, 4, 4, 4, 'x', 'friends', null, current_date - 3);
do $$ begin assert (select visited_on from public.ratings where meal_id is null) = current_date - 3; end $$;
select pg_temp.expect_error($$select public.save_solo_rating(public.upsert_place('Solo'), 4, 4, 4, 4, 'x', 'friends', null, (now() at time zone 'Europe/Berlin')::date + 1)$$, 'Zukunft');

-- Gast-Link bis morgen 12 Uhr
reset role;
do $$ begin assert (select pg_get_expr(adbin, adrelid) from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where d.adrelid = 'public.guest_links'::regclass and a.attname = 'expires_at') like '%Europe/Berlin%'; end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', (select gm.user_id::text from public.meals m join public.group_members gm on gm.id = m.host_member_id where m.id = pg_temp.v('m3')), false);
select public.start_meal(pg_temp.v('m3'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);
select public.add_meal_guest(pg_temp.v('m3'), 'Oma');
reset role;
do $$ declare v timestamptz := (select expires_at from public.guest_links where meal_id = pg_temp.v('m3'));
begin assert extract(hour from v at time zone 'Europe/Berlin') = 12 and v > now() and v < now() + interval '37 hours', 'Gast-Link bis morgen 12 Uhr'; end $$;

-- Letzter Vorschlag fliegt raus, weil jemand geht: Runde endet, neue Runde geht
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g2', public.create_group('Klein'));
insert into t values ('inv2', public.create_invite(pg_temp.v('g2')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv2'));
select pg_temp.as_user(1); insert into t values ('r2', public.start_rotation(pg_temp.v('g2')));
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r2'), public.upsert_place('Z'), 'z');
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r2'));
select pg_temp.as_user(2); select public.leave_group(pg_temp.v('g2'));
reset role;
do $$ begin assert (select status from public.rotations where id = pg_temp.v('r2')) = 'finished', 'Runde nicht hängen geblieben'; end $$;
set role authenticated;
select pg_temp.as_user(1); select public.start_rotation(pg_temp.v('g2'));
reset role;

-- Rollen: letzter Admin geht -> am längsten aktiv dabei wird Admin + Postfach (U2 pausiert, also U3); allein -> Gruppe weg
set role authenticated;
select pg_temp.as_user(2); select public.set_member_paused(pg_temp.mem(2), true);
select pg_temp.as_user(1); select public.leave_group(pg_temp.v('g'));
reset role;
do $$ begin
  assert (select role from public.group_members where user_id = pg_temp.u(3) and group_id = pg_temp.v('g')) = 'admin', 'U3 rückt nach, nicht die pausierte U2';
  assert (select count(*) from public.notifications where event = 'role' and user_id = pg_temp.u(3)) = 1, 'U3 bekommt Bescheid';
end $$;
set role authenticated;
select pg_temp.as_user(3); select public.leave_group(pg_temp.v('g'));
select pg_temp.as_user(4); select public.leave_group(pg_temp.v('g'));
select pg_temp.as_user(2); select public.leave_group(pg_temp.v('g'));
reset role;
do $$ begin assert not exists (select 1 from public.groups where id = pg_temp.v('g')), 'Gruppe gelöscht'; end $$;
select 'design_sync ok';
