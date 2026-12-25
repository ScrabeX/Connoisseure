-- Schritt 22: volle Gruppen, Einladung zum Teilen für alle Mitglieder, Einladung ändern und Bescheid bei neuer Rolle
\ir helpers.sql
create function pg_temp.preview(i int, code text) returns jsonb language sql as $$ select pg_temp.as_user(i); select public.preview_invite(code) $$;
create function pg_temp.join_as(i int, code text) returns text language sql as $$ select pg_temp.as_user(i); select public.join_group(code) ->> 'state' $$;
create function pg_temp.inbox() returns text language sql security definer as $$
  select string_agg(right(user_id::text, 1) || ': ' || title || ' / ' || body, E'\n' order by user_id) from public.notifications $$;

set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Runde Sache'));
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
-- Nacheinander, denn wer in derselben Sekunde beitritt, hat keine Reihenfolge
do $$ begin assert pg_temp.join_as(2, pg_temp.s('inv')) = 'ok', 'U2 ist dabei'; end $$;
do $$ begin assert pg_temp.join_as(3, pg_temp.s('inv')) = 'ok', 'U3 ist dabei'; end $$;
reset role;
update public.profiles set avatar_path = 'users/2/a.jpg' where id = pg_temp.u(2);

-- Die Vorschau zeigt, wer schon dabei ist, in der Reihenfolge des Beitritts
set role authenticated;
do $$ begin
  assert pg_temp.preview(4, pg_temp.s('inv')) -> 'members' = '[{"name": "U1", "avatar": null}, {"name": "U2", "avatar": "users/2/a.jpg"}, {"name": "U3", "avatar": null}]',
    'Namen und Bilder: ' || (pg_temp.preview(4, pg_temp.s('inv')) -> 'members')::text;
end $$;

-- member_reads_current_invite_but_cannot_create: Teilen dürfen alle die neueste gültige, verwalten nur Admins
select pg_temp.as_user(2);
do $$ begin
  assert (select code from public.current_invite(pg_temp.v('g'))) = pg_temp.s('inv'), 'Mitglied sieht den Code';
  assert (select valid_until - now() between interval '6 days 23 hours' and interval '7 days' from public.current_invite(pg_temp.v('g'))), 'und wie lange er gilt';
  assert not exists (select 1 from public.group_invites), 'aber nicht die Liste';
end $$;
select pg_temp.expect_error($$select public.create_invite(pg_temp.v('g'))$$, 'admins_only');
select pg_temp.as_user(4);
do $$ begin assert not exists (select 1 from public.current_invite(pg_temp.v('g'))), 'Fremde sehen nichts'; end $$;
select pg_temp.as_user(1);
insert into t select 'id', id from public.group_invites;
insert into t values ('Früher', '');
reset role;
with neu as (insert into public.group_members (group_id, display_name) values (pg_temp.v('g'), 'Früher') returning id) update t set v = neu.id from neu where k = 'Früher';
set role authenticated;
insert into t values ('platz', public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Früher')));
do $$ begin assert (select code from public.current_invite(pg_temp.v('g'))) = pg_temp.s('inv'), 'nie die persönliche'; end $$;

-- update_extends_invite: gilt ab heute neu, mit und ohne Grenze
select pg_temp.expect_error($$select public.update_invite(pg_temp.v('id'), 91, null)$$, 'invite_days_invalid');
select pg_temp.expect_error($$select public.update_invite(pg_temp.v('id'), 30, 100)$$, 'check');
select public.update_invite(pg_temp.v('id'), 30, 10);
do $$ begin
  assert (select expires_at - now() between interval '29 days 23 hours' and interval '30 days' and max_uses = 10 and use_count = 2 from public.group_invites where id = pg_temp.v('id')), 'verlängert';
end $$;
select public.update_invite(pg_temp.v('id'), 30, null);
select public.update_invite(id, 5, null) from public.group_invites where claims_member_id is not null;
do $$ begin
  assert (select max_uses from public.group_invites where id = pg_temp.v('id')) is null, 'ohne Grenze';
  assert (select max_uses from public.group_invites where claims_member_id is not null) = 1, 'eine persönliche bleibt für eine Person';
end $$;
select pg_temp.as_user(2);
select pg_temp.expect_error($$select public.update_invite(pg_temp.v('id'), 7, null)$$, 'admins_only');
select pg_temp.as_user(1);
select pg_temp.expect_error($$select public.update_invite(gen_random_uuid(), 7, null)$$, 'admins_only');
-- Was nicht mehr gilt, lebt nicht wieder auf: Wer rausgeflogen ist, kennt den Code vielleicht noch
reset role;
update public.group_invites set expires_at = now() where id = pg_temp.v('id');
set role authenticated;
select pg_temp.expect_error($$select public.update_invite(pg_temp.v('id'), 7, null)$$, 'invite_over');
do $$ begin assert not exists (select 1 from public.current_invite(pg_temp.v('g'))), 'gerade gilt keine'; end $$;
insert into t values ('inv2', public.create_invite(pg_temp.v('g'), p_max_uses => 60));

-- Wer einen Platz übernimmt, heißt danach wie im eigenen Profil
do $$ begin
  assert pg_temp.preview(4, pg_temp.s('platz')) ->> 'claims_name' = 'Früher', 'vorher der alte Name';
  assert pg_temp.join_as(4, pg_temp.s('platz')) = 'ok', 'übernommen';
  perform pg_temp.as_user(1);
  assert (select display_name is null and user_id = pg_temp.u(4) from public.group_members where id = pg_temp.v('Früher')), 'jetzt der eigene';
end $$;

-- role_change_reaches_inbox
reset role; delete from public.notifications; set role authenticated;
select public.set_member_role(pg_temp.mem(2), 'admin');
do $$ begin
  assert pg_temp.inbox() = E'2: Du bist jetzt Admin / U1 hat dich zum Admin gemacht.\n3: U2 ist jetzt Admin / \n4: U2 ist jetzt Admin / ', pg_temp.inbox();
end $$;
select public.set_member_role(pg_temp.mem(2), 'admin');
reset role;
do $$ begin
  assert (select count(*) from public.notifications) = 3, 'nichts geändert, nichts gemeldet';
  assert (select count(*) from public.notifications where actor_id = pg_temp.u(2)) = 2, 'der Name gehört zu U2';
end $$;
delete from public.notifications; set role authenticated;
select pg_temp.as_user(2);
select public.set_member_role(pg_temp.mem(1), 'member');
do $$ begin
  assert pg_temp.inbox() = E'1: Du bist kein Admin mehr / U2 hat das geändert.\n3: U1 ist kein Admin mehr / \n4: U1 ist kein Admin mehr / ', pg_temp.inbox();
end $$;
select public.set_member_role(pg_temp.mem(1), 'admin');
reset role; delete from public.notifications; set role authenticated;
select public.set_member_role(pg_temp.mem(2), 'member');
do $$ begin
  assert pg_temp.inbox() = E'1: U2 ist kein Admin mehr / \n3: U2 ist kein Admin mehr / \n4: U2 ist kein Admin mehr / ', 'wer selbst zurücktritt, weiß es: ' || pg_temp.inbox();
end $$;
reset role; delete from public.notifications; set role authenticated;
-- Geht der letzte Admin, erfahren es alle
select pg_temp.as_user(1); select public.leave_group(pg_temp.v('g'));
do $$ begin
  assert pg_temp.inbox() = E'2: Du bist jetzt Admin / In Runde Sache gibt es keinen anderen Admin mehr. Du bist am längsten dabei.\n3: U2 ist jetzt Admin / \n4: U2 ist jetzt Admin / ', pg_temp.inbox();
end $$;

-- group_full: höchstens 50 Leute, Gäste zählen nicht. Ein Platz von früher zählt schon mit, den kann man noch übernehmen.
reset role;
insert into public.group_members (group_id, display_name) select pg_temp.v('g'), 'M' || i from generate_series(1, 46) i;
insert into public.group_members (group_id, display_name, role) values (pg_temp.v('g'), 'Gast', 'guest');
insert into t select 'M1', id from public.group_members where display_name = 'M1';
set role authenticated;
select pg_temp.as_user(2);
insert into t values ('platz1', public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('M1')));
do $$ begin
  assert pg_temp.preview(5, pg_temp.s('inv2')) ->> 'state' = 'ok', '49 sind dabei, einer passt noch';
  assert jsonb_array_length(pg_temp.preview(5, pg_temp.s('inv2')) -> 'members') = 49, 'alle ohne Gast';
  assert pg_temp.join_as(5, pg_temp.s('inv2')) = 'ok', 'der fünfzigste';
  assert pg_temp.preview(6, pg_temp.s('inv2')) - 'valid_until' = '{"state": "group_full", "group_name": "Runde Sache", "max_uses": 60}', 'voll, mit Namen: ' || pg_temp.preview(6, pg_temp.s('inv2'));
  assert pg_temp.join_as(6, pg_temp.s('inv2')) = 'group_full', 'der einundfünfzigste nicht';
  assert pg_temp.preview(6, pg_temp.s('platz1')) ->> 'state' = 'ok', 'sein eigener Platz schon';
end $$;

-- too_many_groups: höchstens 20 Gruppen je Konto, beim Beitreten und beim Gründen
select pg_temp.as_user(6);
do $$ begin for i in 1..20 loop perform public.create_group('Gruppe ' || i); end loop; end $$;
select pg_temp.expect_error($$select public.create_group('Noch eine')$$, 'too_many_groups', '{"max": 20}');
do $$ begin
  assert pg_temp.preview(6, pg_temp.s('platz1')) ->> 'state' = 'too_many_groups', 'Vorschau';
  assert pg_temp.join_as(6, pg_temp.s('platz1')) = 'too_many_groups', 'Beitritt';
  perform public.leave_group((select id from public.groups where name = 'Gruppe 1'));
  assert pg_temp.join_as(6, pg_temp.s('platz1')) = 'ok', 'nach dem Verlassen geht es wieder';
end $$;
\echo 'ALLE TESTS OK'
