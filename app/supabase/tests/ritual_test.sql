-- Läuft nach groups_test.sql nicht nötig: eigene Daten. Basis: stub_supabase.sql + alle Migrationen.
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
-- Gruppe mit 5 Mitgliedern, U1 ist Admin und zieht
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Ritual'));
update public.groups set scheduling = 'spontaneous';  -- Termin-Modus testet extras_test
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(3); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(4); select public.join_group((select v from t where k='inv'));
select pg_temp.as_user(5); select public.join_group((select v from t where k='inv'));
insert into t select 'p' || i, public.upsert_place('Ort ' || i, null, 'Hannover', null, null, 'manual', null)
  from generate_series(1, 8) i;

-- Rotation starten: nur Admins
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.start_rotation(pg_temp.v('g'))$$, 'Nur Admins');
select pg_temp.as_user(1);
insert into t values ('r', public.start_rotation(pg_temp.v('g')));
select pg_temp.expect_error($$select public.start_rotation(pg_temp.v('g'))$$, 'schon eine Rotation');
do $$ begin assert (select submit_until > now() + interval '6 days' from public.rotations), 'Frist Standard 7 Tage'; end $$;

-- Sammeln: geheim, frei änderbar
select public.submit_entry(pg_temp.v('r'), pg_temp.v('p1'), 'Pizza');
select public.submit_entry(pg_temp.v('r'), pg_temp.v('p6'), 'doch lieber das');  -- beim Sammeln kostenlos
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('p6'), 'auch')$$, 'schon im Topf');
select pg_temp.as_user(2); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p2'), 'Sushi');
do $$ begin
  assert (select count(*) from public.rotation_entries) = 1, 'fremde Vorschläge beim Sammeln verdeckt';
  assert (select count(*) from public.ticket_uses) = 0, 'Ändern beim Sammeln kostet nichts';
end $$;
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'Nur Admins ziehen');
select pg_temp.as_user(3); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p3'), 'Burger');
select pg_temp.as_user(4); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p4'), 'Thai');
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'noch gesammelt');
-- U5 gibt als Letzter ab: Topf bleibt offen bis zur Frist oder bis ein Admin schließt
select pg_temp.as_user(5); select public.submit_entry(pg_temp.v('r'), pg_temp.v('p5'), 'Grieche');
do $$ begin assert (select status from public.rotations) = 'collecting', 'alle abgegeben -> noch offen'; end $$;
select pg_temp.expect_error($$select public.close_pot(pg_temp.v('r'))$$, 'Nur Admins');
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('p5'), repeat('x', 281))$$, 'check');
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r'));
select pg_temp.expect_error($$select public.close_pot(pg_temp.v('r'))$$, 'schon zu');
do $$ begin
  assert (select status from public.rotations) = 'running', 'Admin schließt -> läuft';
  assert (select count(*) from public.rotation_entries) = 5, 'jetzt sieht man alle';
end $$;

-- Goldenes Ticket: Ändern kostet jetzt eins, zweites Mal nicht mehr möglich
select pg_temp.as_user(4);
select public.submit_entry(pg_temp.v('r'), pg_temp.v('p7'), 'umentschieden');
select pg_temp.expect_error($$select public.submit_entry(pg_temp.v('r'), pg_temp.v('p8'), 'nochmal')$$, 'Ticket ist schon weg');
select public.submit_entry(pg_temp.v('r'), pg_temp.v('p7'), 'nur Notiz ändern');  -- gleicher Ort: kostenlos
do $$ begin assert (select count(*) from public.ticket_uses) = 1; end $$;

-- Ziehen
select pg_temp.as_user(1);
insert into t values ('m1', public.draw_rotation(pg_temp.v('r')));
select pg_temp.expect_error($$select public.draw_rotation(pg_temp.v('r'))$$, 'laufende Fressung');
insert into t select 'host', host_member_id from public.meals where id = pg_temp.v('m1');
insert into t select 'hostuser', (select user_id from public.group_members where id = pg_temp.v('host'));
do $$ begin
  assert (select count(*) from public.draws) = 1;
  assert (select state from public.rotation_entries e join public.meals m on m.entry_id = e.id) = 'drawn';
end $$;

-- Andere melden kein "kein Tisch", sie legen ein Veto ein: abgelehnt, wenn die Mehrheit dagegen ist (3 von 5)
select set_config('request.jwt.claim.sub', (case when pg_temp.v('hostuser') = pg_temp.u(2) then pg_temp.u(5) else pg_temp.u(2) end)::text, false);
select pg_temp.expect_error($$select public.report_entry((select entry_id from public.meals where id = pg_temp.v('m1')), 'no_table')$$, 'Ausgeloste');
insert into t values ('veto', public.report_entry((select entry_id from public.meals where id = pg_temp.v('m1')), 'veto'));
select set_config('request.jwt.claim.sub', (select v from t where k = 'hostuser'), false);
select pg_temp.expect_error($$select public.report_entry((select entry_id from public.meals where id = pg_temp.v('m1')), 'no_table')$$, 'schon eine Abstimmung');
select pg_temp.as_user(1); do $$ begin assert public.vote_report(pg_temp.v('veto'), false) = 'open'; end $$;
select pg_temp.as_user(3); do $$ begin assert public.vote_report(pg_temp.v('veto'), false) = 'open'; end $$;
select pg_temp.as_user(4); do $$ begin assert public.vote_report(pg_temp.v('veto'), false) = 'rejected'; end $$;

-- "Kein Tisch" der/des Ausgelosten gilt sofort: abgesagt, zurück in den Topf
select set_config('request.jwt.claim.sub', (select v from t where k = 'hostuser'), false);
insert into t values ('rep', public.report_entry((select entry_id from public.meals where id = pg_temp.v('m1')), 'no_table'));
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m1')) = 'cancelled';
  assert (select count(*) from public.rotation_entries where state = 'pot') = 5, 'zurück im Topf';
  assert (select e.sits_out_next from public.rotation_entries e join public.entry_reports r on r.entry_id = e.id
           where r.id = pg_temp.v('rep')), 'kein Tisch setzt eine Ziehung aus';
end $$;

-- Neu ziehen, Gastgeber startet mit zu wenigen, dann mit genug Leuten
select pg_temp.as_user(1);
insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
update t set v = (select host_member_id from public.meals where id = pg_temp.v('m2')) where k = 'host';
update t set v = (select user_id from public.group_members where id = pg_temp.v('host')) where k = 'hostuser';
select set_config('request.jwt.claim.sub', (select v from t where k = 'hostuser'), false);
select public.confirm_meal(pg_temp.v('m2'));
select pg_temp.expect_error($$select public.start_meal(pg_temp.v('m2'), array[pg_temp.mem(1)])$$, 'mindestens 4');
select public.start_meal(pg_temp.v('m2'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3), pg_temp.mem(4), pg_temp.mem(5)]);
do $$ begin assert (select count(*) from public.meal_participants) = 5; end $$;

-- Bewerten: fremde Bewertungen erst nach der eigenen
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.rate_meal(pg_temp.v('m2'), 4.3, 4, 4, 4, 'x')$$, 'check');
select public.rate_meal(pg_temp.v('m2'), 4.5, 4, 3.5, 5, 'Sehr gut');
select pg_temp.as_user(2);
do $$ begin assert (select count(*) from public.ratings) = 0, 'B sieht vor eigener Bewertung nichts'; end $$;
select public.rate_meal(pg_temp.v('m2'), 3, 3, 3, 3, 'Okay');
do $$ begin assert (select count(*) from public.ratings) = 2, 'B sieht nach eigener Bewertung alles'; end $$;
select public.rate_meal(pg_temp.v('m2'), 3.5, 3, 3, 3, 'Doch besser');  -- ändern geht
select pg_temp.as_user(6);
do $$ begin assert (select count(*) from public.ratings) = 0 and (select count(*) from public.meals) = 0, 'Fremde sehen nichts'; end $$;
select pg_temp.expect_error($$select public.rate_meal(pg_temp.v('m2'), 3, 3, 3, 3, 'x')$$, 'Nur wer dabei war');

-- U5 verlässt die Gruppe: Bewertung bleibt als "Gelöschter User"
select pg_temp.as_user(5);
select public.rate_meal(pg_temp.v('m2'), 2, 2, 2, 2, 'Naja');
insert into t select 'mem5', pg_temp.mem(5);
select public.leave_group(pg_temp.v('g'));
do $$ begin assert (select count(*) from public.groups) = 0, 'weg ist weg'; end $$;
select pg_temp.as_user(1);
do $$ begin
  assert (select display_name from public.group_members where id = pg_temp.v('mem5')) = 'Gelöschter User';
  assert (select user_id from public.group_members where id = pg_temp.v('mem5')) is null;
  assert (select count(*) from public.ratings where member_id = pg_temp.v('mem5')) = 1, 'Bewertung bleibt';
end $$;

-- Restliche bewerten -> Fressung automatisch abgeschlossen
select pg_temp.as_user(3); select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'Gut');
select pg_temp.as_user(4); select public.rate_meal(pg_temp.v('m2'), 4, 4, 4, 4, 'Gut');
do $$ begin
  assert (select status from public.meals where id = pg_temp.v('m2')) = 'completed', 'alle bewertet -> fertig';
  assert (select state from public.rotation_entries e join public.meals m on m.entry_id = e.id where m.id = pg_temp.v('m2')) = 'done';
end $$;

-- Remove + Konto löschen
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.remove_member(pg_temp.mem(3))$$, 'Nur Admins');
select pg_temp.as_user(1);
insert into t select 'mem3', pg_temp.mem(3);
select public.remove_member(pg_temp.mem(3));
do $$ begin assert (select display_name from public.group_members where id = pg_temp.v('mem3')) = 'Gelöschter User'; end $$;
-- Admin U1 löscht sein Konto: U2 wird Admin und darf ziehen
insert into t select 'mem1', pg_temp.mem(1);
select public.delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = pg_temp.u(1));
  assert (select display_name from public.group_members where id = pg_temp.v('mem1')) = 'Gelöschter User';
  assert (select count(*) from public.ratings where member_id = pg_temp.v('mem1') and user_id is null) = 1, 'Bewertung bleibt ohne Konto';
  assert (select role = 'admin' from public.group_members where user_id = pg_temp.u(2)), 'Nachfolger';
end $$;

-- Direktes Schreiben ist gesperrt
set role authenticated;
select pg_temp.as_user(2);
select pg_temp.expect_error($$insert into public.ratings (place_id, food, service, ambience, value, comment) values (pg_temp.v('p1'), 5, 5, 5, 5, 'x')$$, 'permission denied');
select pg_temp.expect_error($$update public.rotations set status = 'finished'$$, 'permission denied');

-- Rotation läuft bis der Topf leer ist
select pg_temp.as_user(2);
do $$
declare v_meal uuid; v_host uuid; v_parts uuid[];
begin
  while (select status from public.rotations) = 'running'
        and exists (select 1 from public.rotation_entries where state = 'pot') loop
    v_meal := public.draw_rotation(pg_temp.v('r'));
    select user_id into v_host from public.group_members
     where id = (select host_member_id from public.meals where id = v_meal);
    if v_host is null then  -- Vorschlag einer gelöschten Person: wird nicht mehr gezogen
      raise exception 'Gelöschte Person gezogen';
    end if;
    perform set_config('request.jwt.claim.sub', v_host::text, false);
    select array_agg(id) into v_parts from public.group_members where status <> 'left';
    begin
      perform public.start_meal(v_meal, v_parts);
    exception when others then
      -- nur noch 2 Aktive: Mindestgröße per Gruppeneinstellung senken
      perform set_config('request.jwt.claim.sub', pg_temp.u(2)::text, false);
      update public.groups set min_participants = 2;
      perform set_config('request.jwt.claim.sub', v_host::text, false);
      perform public.start_meal(v_meal, v_parts);
    end;
    perform public.finish_meal(v_meal);
    perform set_config('request.jwt.claim.sub', pg_temp.u(2)::text, false);
  end loop;
  assert (select status from public.rotations) = 'finished', 'Topf leer -> Rotation fertig';
end $$;

-- Zu spät: neue Rotation, Frist läuft ab, Nachzügler zahlt mit Ticket und setzt aus
select pg_temp.as_user(2);
insert into t values ('r2', public.start_rotation(pg_temp.v('g'), now() + interval '1 hour'));
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('p1'), 'pünktlich');
reset role;
update public.rotations set submit_until = now() - interval '1 minute' where id = pg_temp.v('r2');
set role authenticated;
select pg_temp.as_user(4);
select public.submit_entry(pg_temp.v('r2'), pg_temp.v('p2'), 'zu spät');
do $$ begin
  assert (select sits_out_next from public.rotation_entries where rotation_id = pg_temp.v('r2') and place_id = pg_temp.v('p2'));
  assert (select count(*) from public.ticket_uses where rotation_id = pg_temp.v('r2') and reason = 'late') = 1;
end $$;
select pg_temp.as_user(2);
do $$ begin
  perform public.draw_rotation(pg_temp.v('r2'));
  assert (select m.place_id from public.meals m join public.rotation_entries e on e.id = m.entry_id
           where e.rotation_id = pg_temp.v('r2')) = pg_temp.v('p1'), 'Nachzügler setzt aus';
end $$;

reset role;
select 'RITUAL-TESTS OK';
