-- Läuft gegen eine Datenbank mit stub_supabase.sql + allen Migrationen. Bricht beim ersten Fehler ab.
\set ON_ERROR_STOP 1
\set a '''aaaaaaaa-0000-0000-0000-000000000001'''
\set b '''bbbbbbbb-0000-0000-0000-000000000002'''
\set c '''cccccccc-0000-0000-0000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:a, 'a@test', '{"display_name":"Cerell"}'), (:b, 'b@test', '{}'), (:c, 'c@test', '{"display_name":"Tom"}');
create temp table t (k text primary key, v text);
grant all on t to authenticated;

create function pg_temp.as_user(u uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u::text, false); $$;
create function pg_temp.expect_error(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(needle in sqlerrm) = 0 then raise exception 'falscher Fehler: % (erwartet %)', sqlerrm, needle; end if;
    return;
  end;
  raise exception 'kein Fehler bei: %', sql;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

do $$ begin assert (select count(*) from public.profiles) = 3, 'Profile per Trigger'; 
  assert (select display_name from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001') = 'Cerell'; end $$;

set role authenticated;
select pg_temp.as_user(:a);
insert into t values ('ga', public.create_group('Connoisseure'));
insert into t values ('inv', public.create_invite((select v::uuid from t where k='ga')));
do $$ begin assert (select count(*) from public.group_members) = 1; assert private.can_draw((select v::uuid from t where k='ga')); end $$;

-- C gründet eigene Gruppe B
select pg_temp.as_user(:c);
insert into t values ('gb', public.create_group('Andere Gruppe'));
do $$ begin
  assert (select count(*) from public.groups) = 1, 'C sieht nur seine Gruppe';
  assert (select count(*) from public.group_members) = 1, 'C sieht nur eigene Mitglieder';
  assert (select count(*) from public.profiles) = 1, 'C sieht nur sich selbst';
  assert (select count(*) from public.group_invites) = 0, 'C sieht keine fremden Einladungen';
end $$;
select pg_temp.expect_error($$select public.create_invite((select v::uuid from t where k='ga'))$$, 'Nur Admins');
update public.groups set name='gehackt' where id=(select v::uuid from t where k='ga');  -- RLS: trifft 0 Zeilen
do $$ begin assert (select count(*) from public.groups where name='gehackt') = 0; end $$;

-- B tritt Gruppe A bei
select pg_temp.as_user(:b);
do $$ begin assert (select count(*) from public.groups) = 0, 'B sieht vor Beitritt nichts'; end $$;
select * from public.preview_invite((select v from t where k='inv'));
select public.join_group(lower((select v from t where k='inv')));
select pg_temp.expect_error($$select public.join_group((select v from t where k='inv'))$$, 'schon in dieser Gruppe');
do $$ begin
  assert (select count(*) from public.group_members) = 2, 'B sieht beide Mitglieder';
  assert (select count(*) from public.profiles) = 2, 'B sieht Cerell';
  assert (select count(*) from public.group_invites) = 0, 'Mitglied sieht keine Einladungen';
end $$;
select pg_temp.expect_error($$select public.set_member_role((select id from public.group_members where role='admin'), 'member', false)$$, 'Nur Admins');
select pg_temp.expect_error($$insert into public.group_members (group_id, user_id, role) values ((select v::uuid from t where k='ga'), auth.uid(), 'admin')$$, 'permission denied');
select pg_temp.expect_error($$update public.group_members set role='admin'$$, 'permission denied');
select public.set_my_group_name((select v::uuid from t where k='ga'), 'Luki');

-- Admin: letzter Admin bleibt, Rolle vergeben
select pg_temp.as_user(:a);
select pg_temp.expect_error($$select public.set_member_role((select id from public.group_members where user_id=auth.uid()), 'member', true)$$, 'mindestens einen Admin');
select public.set_member_role((select id from public.group_members where user_id='bbbbbbbb-0000-0000-0000-000000000002'), 'member', true);
do $$ begin assert (select can_draw from public.group_members where display_name='Luki'); end $$;
update public.groups set min_participants = 5 where id=(select v::uuid from t where k='ga');
do $$ begin assert (select min_participants from public.groups) = 5; end $$;
select pg_temp.expect_error($$update public.groups set premium_until=now()$$, 'permission denied');

-- Restaurants und Merkliste
insert into t values ('p1', public.upsert_place('Trattoria Roma', 'Lister Meile 1', 'Hannover', 52.38, 9.74, 'osm', 'node/1'));
do $$ begin assert public.upsert_place('Trattoria Roma', null, null, null, null, 'osm', 'node/1') = (select v::uuid from t where k='p1'), 'kein Duplikat'; end $$;
insert into public.saved_places (place_id, note) values ((select v::uuid from t where k='p1'), 'Pizza probieren');
select pg_temp.as_user(:b);
do $$ begin assert (select count(*) from public.places) = 1; assert (select count(*) from public.saved_places) = 0, 'fremde Merkliste unsichtbar'; end $$;
select pg_temp.expect_error($$insert into public.saved_places (user_id, place_id) values ('aaaaaaaa-0000-0000-0000-000000000001', (select v::uuid from t where k='p1'))$$, 'row-level security');
select pg_temp.expect_error($$insert into public.places (name) values ('x')$$, 'permission denied');

-- Persönliche Einladung für importiertes Mitglied ("Das bin ich")
reset role;
insert into public.group_members (group_id, display_name, legacy_member_id) values ((select v::uuid from t where k='ga'), 'Lucas', gen_random_uuid());
set role authenticated;
select pg_temp.as_user(:a);
insert into t values ('claim', public.create_invite((select v::uuid from t where k='ga'), null, 14, (select id from public.group_members where display_name='Lucas')));
select pg_temp.as_user(:c);
select * from public.preview_invite((select v from t where k='claim'));
select public.join_group((select v from t where k='claim'));
do $$ begin assert (select user_id from public.group_members where display_name='Lucas') = auth.uid(), 'übernommen'; end $$;
select pg_temp.expect_error($$select public.join_group((select v from t where k='claim'))$$, 'abgelaufen');

-- Ohne Anmeldung geht nichts
reset role; set role anon;
select pg_temp.expect_error($$select count(*) from public.groups$$, 'permission denied');
select pg_temp.expect_error($$select public.create_group('x')$$, 'permission denied');
reset role;
\echo 'ALLE TESTS OK'
