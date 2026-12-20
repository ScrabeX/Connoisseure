-- Schritt 9: Lücken zu Version 1. Basis: stub_supabase.sql + alle Migrationen (eigene Daten).
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'u' || i || '@test',
       jsonb_build_object('display_name', 'U' || i)
  from generate_series(1, 6) i;
create temp table t (k text primary key, v text);
grant all on t to authenticated;
create function pg_temp.u(i int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000000' || i)::uuid $$;
create function pg_temp.as_user(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pg_temp.u(i)::text, false) $$;
create function pg_temp.v(key text) returns uuid language sql as $$ select v::uuid from t where k = key $$;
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
grant execute on all functions in schema pg_temp to authenticated;
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Lücken'));
update public.groups set scheduling = 'spontaneous';
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(3); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(4); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(5); select public.join_group((select v from t where k='inv'));
insert into t select 'p' || i, public.upsert_place('Ort ' || i, null, 'Hannover', null, null, 'manual', null)
  from generate_series(1, 6) i;
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g')));

-- Frist ändern und pausieren: nur Admins
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.set_rotation_deadline(pg_temp.v('r'), now() + interval '3 days')$$, 'Nur Admins');
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.set_rotation_deadline(pg_temp.v('r'), now() - interval '1 day')$$, 'Zukunft');
select public.set_rotation_deadline(pg_temp.v('r'), now() + interval '3 days');
select public.set_rotation_paused(pg_temp.v('r'), true);

-- Abgeben, Abgabe-Stand, Anstupsen
select public.submit_entry(pg_temp.v('r'), pg_temp.v('p1'), 'Pizza');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p2'), 'Sushi');
do $$ begin
  assert (select count(*) from public.rotation_submitters(pg_temp.v('r'))) = 2, 'zwei haben abgegeben';
  assert (select count(*) from public.rotation_entries) = 1, 'Inhalt bleibt geheim';
end $$;
select public.poke_member(pg_temp.v('r'), pg_temp.mem(3));
select pg_temp.expect_error($$select public.poke_member(pg_temp.v('r'), pg_temp.mem(3))$$, 'schon angestupst');
select pg_temp.expect_error($$select public.poke_member(pg_temp.v('r'), pg_temp.mem(1))$$, 'schon abgegeben');
reset role;
do $$ begin assert (select count(*) from public.notifications where event = 'poke' and user_id = pg_temp.u(3)) = 1, 'Stups kommt an'; end $$;
set role authenticated;

-- Mitglied pausieren: U5 pausiert sich, U3 und U4 geben ab -> wegen Pause der Rotation startet nichts
select pg_temp.as_user(5); select public.set_member_paused(pg_temp.mem(5), true);
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p3'), 'Burger');
select pg_temp.as_user(4); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p4'), 'Thai');
do $$ begin assert (select status from public.rotations) = 'collecting', 'pausierte Rotation startet nicht'; end $$;
select pg_temp.as_user(1); select public.set_rotation_paused(pg_temp.v('r'), false);
do $$ begin assert (select status from public.rotations) = 'collecting', 'nach Pause: offen bis Frist oder Admin'; end $$;
select public.close_pot(pg_temp.v('r'));
do $$ begin assert (select status from public.rotations) = 'running', 'Admin hat geschlossen'; end $$;

-- Vorschlag aus dem Topf nehmen
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.remove_entry((select id from public.rotation_entries where member_id = pg_temp.mem(4)))$$, 'Nur Admins');
select pg_temp.as_user(1);
select public.remove_entry((select id from public.rotation_entries where member_id = pg_temp.mem(4)));
do $$ begin assert (select state from public.rotation_entries where member_id = pg_temp.mem(4)) = 'dropped', 'raus'; end $$;

-- Ziehen, Meldung zurückziehen, Fressung abbrechen
insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
select pg_temp.as_user(3);
insert into t values ('rep', public.report_entry((select entry_id from public.meals where id = pg_temp.v('m')), 'veto'));
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.withdraw_report(pg_temp.v('rep'))$$, 'Nur wer gemeldet hat');
select pg_temp.as_user(3); select public.withdraw_report(pg_temp.v('rep'));
do $$ begin assert (select status from public.entry_reports) = 'rejected', 'zurückgezogen'; end $$;
select pg_temp.as_user(1);
select public.cancel_meal(pg_temp.v('m'));
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m')) = 'cancelled', 'abgebrochen';
  assert (select count(*) from public.rotation_entries where state = 'pot') = 3, 'Vorschlag zurück im Topf';
end $$;

-- Neu ziehen, essen, Bewertungs-Erinnerung, Restaurantnote mit Gast
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
-- Die Ziehung ist zufällig: der Ausgeloste wird hier auf U1 gesetzt, damit der Ablauf feststeht
reset role; update public.meals set host_member_id = pg_temp.mem(1) where id = pg_temp.v('m2'); set role authenticated; select pg_temp.as_user(1);
select public.start_meal(pg_temp.v('m2'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4)]);
select public.add_meal_guest(pg_temp.v('m2'), 'Oma');
select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'gut');
reset role;
update public.meals set started_at = now() - interval '13 hours' where id = pg_temp.v('m2');
select private.tick(); select private.tick();
do $$ begin
  assert (select count(*) from public.notifications where event = 'rating_reminder') = 3, 'drei fehlen (Gast ohne Konto bekommt nichts)';
end $$;
set role authenticated;
select pg_temp.as_user(2); select public.rate_meal(pg_temp.v('m2'), 2, 2, 2, 2, 'naja');
select pg_temp.as_user(3); select public.rate_meal(pg_temp.v('m2'), 3, 3, 3, 3, 'ok');
select pg_temp.as_user(4); select public.rate_meal(pg_temp.v('m2'), 3, 3, 3, 3, 'ok');
reset role;
insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
select pg_temp.v('m2'), id, (select place_id from public.meals where id = pg_temp.v('m2')), 5, 5, 5, 5, 'Oma liebt es'
  from public.group_members where role = 'guest';
update public.meals set status = 'completed', completed_at = now() where id = pg_temp.v('m2');
set role authenticated;
select pg_temp.as_user(1);
do $$ declare s record; begin
  select * into s from public.group_place_scores(pg_temp.v('g'));
  assert s.ratings = 5 and s.score = 3.4 and s.ranking_score = 3.0, format('Note mit/ohne Gast: %s', s);
end $$;
select pg_temp.as_user(6);
do $$ begin assert (select count(*) from public.group_place_scores(pg_temp.v('g'))) = 0, 'Fremde sehen nichts'; end $$;

-- Restaurant-Kontakt
select pg_temp.as_user(1);
select public.set_place_contact(pg_temp.v('p1'), '0511 123', null, 'Mo-Fr 12-22');
select public.set_place_contact(pg_temp.v('p1'), '', 'https://x.de', null);
reset role;
do $$ begin assert (select phone || '|' || website || '|' || opening_hours from public.places where id = pg_temp.v('p1')) = '0511 123|https://x.de|Mo-Fr 12-22'; end $$;
do $$ begin assert (select count(*) from storage.buckets where id = 'avatars') = 1, 'Bilder-Bucket'; end $$;
select 'LUECKEN-TESTS OK';
