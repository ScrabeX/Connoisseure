-- Gruppen, Einladungen, Merkliste. Basis: stub_supabase.sql + alle Migrationen.
\ir helpers.sql

do $$ begin assert (select count(*) from public.profiles) = 6, 'Profile per Trigger';
  assert (select display_name from public.profiles where id = pg_temp.u(1)) = 'U1'; end $$;

set role authenticated;
select pg_temp.as_user(1);
insert into t values ('ga', public.create_group('Connoisseure'));
insert into t values ('inv', public.create_invite(pg_temp.v('ga')));
do $$ begin assert (select count(*) from public.group_members) = 1; assert (select role from public.group_members) = 'admin'; end $$;

-- U3 gründet eine eigene Gruppe
select pg_temp.as_user(3);
insert into t values ('gb', public.create_group('Andere Gruppe'));
do $$ begin
  assert (select count(*) from public.groups) = 1, 'U3 sieht nur seine Gruppe';
  assert (select count(*) from public.group_members) = 1, 'U3 sieht nur eigene Mitglieder';
  assert (select count(*) from public.profiles) = 1, 'U3 sieht nur sich selbst';
  assert (select count(*) from public.group_invites) = 0, 'U3 sieht keine fremden Einladungen';
end $$;
select pg_temp.expect_error($$select public.create_invite(pg_temp.v('ga'))$$, 'Nur Admins');
update public.groups set name='gehackt' where id=pg_temp.v('ga');  -- RLS: trifft 0 Zeilen
do $$ begin assert (select count(*) from public.groups where name='gehackt') = 0; end $$;

-- U2 tritt der ersten Gruppe bei
select pg_temp.as_user(2);
do $$ begin assert (select count(*) from public.groups) = 0, 'U2 sieht vor Beitritt nichts'; end $$;
select * from public.preview_invite(pg_temp.s('inv'));
select public.join_group(lower(pg_temp.s('inv')));
select pg_temp.expect_error($$select public.join_group(pg_temp.s('inv'))$$, 'schon in dieser Gruppe');
do $$ begin
  assert (select count(*) from public.group_members) = 2, 'U2 sieht beide Mitglieder';
  assert (select count(*) from public.profiles) = 2, 'U2 sieht U1';
  assert (select count(*) from public.group_invites) = 0, 'Mitglied sieht keine Einladungen';
end $$;
select pg_temp.expect_error($$select public.set_member_role((select id from public.group_members where role='admin'), 'member')$$, 'Nur Admins');
select pg_temp.expect_error($$insert into public.group_members (group_id, user_id, role) values (pg_temp.v('ga'), auth.uid(), 'admin')$$, 'permission denied');
select pg_temp.expect_error($$update public.group_members set role='admin'$$, 'permission denied');
select public.set_my_group_name(pg_temp.v('ga'), 'Zwei');

-- Admin: letzter Admin bleibt, Rolle vergeben
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.set_member_role((select id from public.group_members where user_id=auth.uid()), 'member')$$, 'mindestens einen Admin');
select public.set_member_role((select id from public.group_members where user_id=pg_temp.u(2)), 'admin');
do $$ begin assert (select role from public.group_members where display_name='Zwei') = 'admin'; end $$;
update public.groups set min_participants = 5 where id=pg_temp.v('ga');
do $$ begin assert (select min_participants from public.groups) = 5; end $$;
select pg_temp.expect_error($$update public.groups set premium_until=now()$$, 'permission denied');

-- Restaurants und Merkliste
insert into t values ('p1', public.upsert_place('Trattoria Roma', 'Lister Meile 1', 'Hannover', 52.38, 9.74, 'osm', 'node/1'));
do $$ begin assert public.upsert_place('Trattoria Roma', null, null, null, null, 'osm', 'node/1') = pg_temp.v('p1'), 'kein Duplikat'; end $$;
insert into public.saved_places (place_id, note) values (pg_temp.v('p1'), 'Pizza probieren');
select pg_temp.as_user(2);
do $$ begin assert (select count(*) from public.places) = 1; assert (select count(*) from public.saved_places) = 0, 'fremde Merkliste unsichtbar'; end $$;
select pg_temp.expect_error($$insert into public.saved_places (user_id, place_id) values (pg_temp.u(1), pg_temp.v('p1'))$$, 'row-level security');
select pg_temp.expect_error($$insert into public.places (name) values ('x')$$, 'permission denied');

-- Persönliche Einladung für importiertes Mitglied ("Das bin ich")
reset role;
insert into public.group_members (group_id, display_name, legacy_member_id) values (pg_temp.v('ga'), 'Früher', gen_random_uuid());
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('claim', public.create_invite(pg_temp.v('ga'), null, 14, (select id from public.group_members where display_name='Früher')));
select pg_temp.as_user(3);
select * from public.preview_invite(pg_temp.s('claim'));
select public.join_group(pg_temp.s('claim'));
do $$ begin assert (select user_id from public.group_members where display_name='Früher') = auth.uid(), 'übernommen'; end $$;
select pg_temp.expect_error($$select public.join_group(pg_temp.s('claim'))$$, 'abgelaufen');

-- Ohne Anmeldung geht nichts
reset role; set role anon;
select pg_temp.expect_error($$select count(*) from public.groups$$, 'permission denied');
select pg_temp.expect_error($$select public.create_group('x')$$, 'permission denied');
reset role;
\echo 'ALLE TESTS OK'
