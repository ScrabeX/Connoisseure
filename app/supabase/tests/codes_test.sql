-- Einladungen und Freundescodes: jeder Zustand einmal, und Durchprobieren lohnt sich nicht. Basis: stub_supabase.sql + alle Migrationen.
\ir helpers.sql
-- U<i> sieht sich eine Einladung an, tritt bei oder gibt einen Freundescode ein
create function pg_temp.preview(i int, code text) returns jsonb language sql as $$ select pg_temp.as_user(i); select public.preview_invite(code) $$;
create function pg_temp.enter(i int, code text) returns jsonb language sql as $$ select pg_temp.as_user(i); select public.join_group(code) $$;
create function pg_temp.befriend(i int, code text) returns jsonb language sql as $$ select pg_temp.as_user(i); select public.add_friend_by_code(code) $$;

insert into t select 'code' || right(user_id::text, 1), friend_code from public.profile_private;
set role authenticated;
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Codeknacker'));
insert into t select k, public.create_invite(pg_temp.v('g')) from unnest(array['inv', 'alt', 'weg']) k;
insert into t values ('einmal', public.create_invite(pg_temp.v('g'), p_max_uses => 1, p_valid_days => 3)), ('nebenan', public.create_invite(public.create_group('Nebenan')));
select public.revoke_invite((select id from public.group_invites where code = pg_temp.s('weg')));
reset role;
update public.group_invites set expires_at = '2026-12-01 12:00+00' where code = pg_temp.s('alt');
insert into public.group_members (group_id, display_name, role)
values (pg_temp.v('g'), 'Platz 1', 'guest'), (pg_temp.v('g'), 'Platz 2', 'admin'), (pg_temp.v('g'), 'Platz 3', 'member');
insert into public.group_members (group_id, display_name, status, left_at) values (pg_temp.v('g'), 'Gelöschter User', 'left', now());
insert into t select display_name, id from public.group_members where display_name like 'Platz%';
set role authenticated;

-- Gültig: Die Vorschau zeigt, wer in welche Gruppe einlädt. Der Code geht so, wie man ihn abtippt oder kopiert.
do $$
declare
  c text := pg_temp.s('inv');
  v jsonb := pg_temp.preview(2, c);
begin
  assert v - 'valid_until' = '{"state": "ok", "group_name": "Codeknacker", "group_avatar": null, "member_count": 3, "invited_by": "U1", "claims_name": null, "max_uses": null}', v;
  assert (v ->> 'valid_until')::timestamptz > now() + interval '13 days', 'Frist';
  assert pg_temp.preview(2, lower(left(c, 4)) || ' ' || right(c, 4)) = v, 'mit Leerzeichen und klein';
  assert pg_temp.preview(2, format(E' %s-%s\n', left(c, 4), right(c, 4))) = v, 'mit Strich und Zeilenende';
  assert pg_temp.enter(2, c) = jsonb_build_object('state', 'ok', 'group_id', pg_temp.v('g')), 'beigetreten';
end $$;

-- Schon dabei: kein Fehler, die App öffnet die Gruppe. Das gilt auch, wenn der Finger zweimal tippt.
do $$ begin
  assert pg_temp.enter(2, pg_temp.s('inv')) = jsonb_build_object('state', 'already_member', 'group_id', pg_temp.v('g'));
  assert pg_temp.preview(2, pg_temp.s('inv')) - 'valid_until' = jsonb_build_object('state', 'already_member', 'group_name', 'Codeknacker', 'max_uses', null, 'group_id', pg_temp.v('g'));
  assert pg_temp.enter(2, pg_temp.s('weg')) ->> 'state' = 'already_member', 'auch mit einem alten Link';
end $$;
select pg_temp.as_user(1);
do $$ begin assert (select use_count from public.group_invites where code = pg_temp.s('inv')) = 1, 'zählt nur das Beitreten'; end $$;

-- Abgelaufen, aufgebraucht, widerrufen, unbekannt: jedes hat seinen eigenen Screen, und niemand kommt damit rein
do $$ begin
  assert pg_temp.preview(3, pg_temp.s('alt')) = '{"state": "expired", "group_name": "Codeknacker", "valid_until": "2026-12-01T12:00:00+00:00", "max_uses": null}';
  assert pg_temp.enter(3, pg_temp.s('einmal')) ->> 'state' = 'ok';
  assert pg_temp.preview(4, pg_temp.s('einmal')) - 'valid_until' = '{"state": "used_up", "group_name": "Codeknacker", "max_uses": 1}';
  assert (pg_temp.preview(4, pg_temp.s('einmal')) ->> 'valid_until')::timestamptz < now() + interval '4 days', 'gilt 3 Tage';
  assert pg_temp.preview(4, pg_temp.s('weg')) = '{"state": "revoked"}', 'ohne Namen';
  assert pg_temp.preview(4, 'AAAAAAAA') = '{"state": "unknown"}';
  assert pg_temp.enter(4, pg_temp.s('alt')) = '{"state": "expired"}';
  assert pg_temp.enter(4, pg_temp.s('einmal')) = '{"state": "used_up"}';
  assert pg_temp.enter(4, pg_temp.s('weg')) = '{"state": "revoked"}';
  assert pg_temp.enter(4, null) = '{"state": "unknown"}';
  assert (select count(*) from public.groups) = 0, 'U4 ist nirgends dabei';
end $$;

-- „Das bin ich“: Ein Platz ohne Konto geht mit seiner Historie an die erste Person mit persönlicher Einladung
select pg_temp.as_user(1);
insert into t select 'platz' || i, public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz ' || i)) from generate_series(1, 3) i;
insert into t values ('nochmal1', public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz 1')));
do $$ begin
  assert pg_temp.preview(5, pg_temp.s('platz1')) @> '{"claims_name": "Platz 1", "max_uses": 1}';
  assert pg_temp.enter(5, pg_temp.s('platz1')) ->> 'state' = 'ok' and pg_temp.mem(5) = pg_temp.v('Platz 1'), 'übernommen, nicht neu angelegt';
  assert (select role from public.group_members where id = pg_temp.mem(5)) = 'member', 'aus dem Gast wird ein Mitglied';
  assert pg_temp.enter(6, pg_temp.s('platz1')) = '{"state": "used_up"}';
  assert pg_temp.enter(6, pg_temp.s('nochmal1')) = '{"state": "used_up"}', 'der Platz ist weg';
end $$;
select pg_temp.as_user(1); select public.remove_member(pg_temp.v('Platz 2'));
do $$ begin
  assert pg_temp.enter(6, pg_temp.s('platz2')) = '{"state": "revoked"}', 'diesen Platz hat der Admin entfernt';
  assert pg_temp.preview(6, pg_temp.s('inv')) ->> 'state' = 'ok' and pg_temp.preview(6, pg_temp.s('platz3')) ->> 'state' = 'ok',
    'alle anderen Codes bleiben, auch wenn es ein Admin war: Ohne Konto kannte sie niemand';
end $$;

-- Wer selbst geht, kommt mit dem Link zurück, als neues Mitglied. Wer entfernt wurde, nicht (removed_cannot_return).
select pg_temp.as_user(1); insert into t select 'früher3', pg_temp.mem(3);
select public.set_member_role(pg_temp.mem(3), 'admin');
select pg_temp.as_user(3); insert into t values ('von3', public.create_invite(pg_temp.v('g')));
select public.leave_group(pg_temp.v('g'));
do $$ begin
  assert pg_temp.preview(3, pg_temp.s('von3')) -> 'invited_by' = 'null', 'nicht „Gelöschter User lädt dich ein“';
  assert pg_temp.enter(3, pg_temp.s('von3')) ->> 'state' = 'ok' and pg_temp.mem(3) <> pg_temp.v('früher3'), 'zurück als neues Mitglied';
  assert (select display_name from public.group_members where id = pg_temp.v('früher3')) = 'Gelöschter User', 'das alte bleibt namenlos';
end $$;
select pg_temp.as_user(1); select public.remove_member(pg_temp.mem(3));
do $$ begin
  assert pg_temp.preview(3, pg_temp.s('von3')) = '{"state": "revoked"}' and pg_temp.enter(3, pg_temp.s('von3')) = '{"state": "revoked"}', 'draußen';
  assert pg_temp.preview(6, pg_temp.s('platz3')) ->> 'state' = 'ok', 'persönliche Einladungen für andere bleiben';
  assert pg_temp.preview(6, pg_temp.s('nebenan')) ->> 'state' = 'ok', 'andere Gruppen merken nichts';
end $$;
-- Admins kennen auch die persönlichen Codes. Verliert jemand die Rolle, gelten sie nicht mehr, sonst käme die Person nach dem
-- Entfernen als Platz 3 zurück (former_admin_cannot_return). Der Link der Gruppe gilt weiter, solange die Person dabei ist.
select pg_temp.as_user(1); update t set v = public.create_invite(pg_temp.v('g')) where k = 'inv';
select public.set_member_role(pg_temp.mem(5), 'admin'); select public.set_member_role(pg_temp.mem(5), 'admin');
do $$ begin assert pg_temp.preview(6, pg_temp.s('platz3')) ->> 'state' = 'ok', 'Admin werden ändert nichts'; end $$;
select pg_temp.as_user(1); select public.set_member_role(pg_temp.mem(5), 'member');
do $$ begin
  assert pg_temp.preview(6, pg_temp.s('platz3')) = '{"state": "revoked"}', 'U5 kannte diesen Code';
  assert pg_temp.preview(6, pg_temp.s('inv')) ->> 'state' = 'ok', 'den Link der Gruppe kennen alle';
end $$;
select pg_temp.as_user(1); update t set v = public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz 3')) where k = 'platz3';
select public.set_member_role(pg_temp.mem(2), 'admin'); select public.remove_member(pg_temp.mem(2));
do $$ begin assert pg_temp.enter(2, pg_temp.s('platz3')) = '{"state": "revoked"}', 'auch als Platz 3 kommt U2 nicht zurück'; end $$;
-- Was schon abgelaufen oder aufgebraucht war, sagt das auch weiterhin
do $$ begin
  assert pg_temp.preview(6, pg_temp.s('alt')) ->> 'state' = 'expired' and pg_temp.preview(6, pg_temp.s('einmal')) ->> 'state' = 'used_up'
     and pg_temp.preview(6, pg_temp.s('platz1')) ->> 'state' = 'used_up', 'der wahre Grund';
end $$;
select pg_temp.as_user(1); update t set v = public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz 3')) where k = 'platz3';

-- Freunde: jeder Zustand mit Namen, denn die App sagt „Anfrage an U2 gesendet“
do $$ begin
  assert pg_temp.befriend(1, lower(left(pg_temp.s('code2'), 4)) || ' ' || right(pg_temp.s('code2'), 4)) = '{"state": "sent", "name": "U2"}';
  assert pg_temp.befriend(1, pg_temp.s('code2')) = '{"state": "already_sent", "name": "U2"}';
  assert pg_temp.befriend(2, pg_temp.s('code1')) = '{"state": "accepted", "name": "U1"}', 'beide wollen';
  assert pg_temp.befriend(2, pg_temp.s('code1')) = '{"state": "already_friends", "name": "U1"}';
  assert pg_temp.befriend(1, pg_temp.s('code2')) = '{"state": "already_friends", "name": "U2"}';
  assert pg_temp.befriend(1, pg_temp.s('code1')) = '{"state": "self", "name": "U1"}';
  assert pg_temp.befriend(1, 'AAAAAAAA') = '{"state": "unknown"}';
end $$;
select pg_temp.as_user(5);
do $$ begin
  assert public.add_friend_from_group(pg_temp.mem(1)) = 'sent' and public.add_friend_from_group(pg_temp.mem(1)) = 'already_sent';
  assert public.add_friend_from_group(pg_temp.mem(5)) = 'self';
end $$;
select pg_temp.expect_error($$select public.add_friend_from_group(pg_temp.v('Platz 3'))$$, 'cannot_befriend');
reset role;
do $$ begin assert (select string_agg(event || ' an U' || right(user_id::text, 1), ', ' order by event, user_id) from public.notifications
  where event like 'friend%') = 'friend_accepted an U1, friend_request an U1, friend_request an U2', 'jede Nachricht einmal'; end $$;

-- Nach 20 falschen Codes in einer Stunde ist Schluss, auch für den richtigen (guessing_codes_is_stopped). Vorschau und Beitreten
-- zählen zusammen, richtige Codes nicht, Freundescodes für sich, und andere Personen merken nichts davon.
delete from private.attempts;
set role authenticated;
do $$ begin
  for i in 1..19 loop
    if i % 2 = 0 then perform pg_temp.preview(6, 'BBBBBBB' || i); else perform pg_temp.enter(6, 'BBBBBBB' || i); end if;
  end loop;
  assert pg_temp.preview(6, pg_temp.s('platz3')) ->> 'state' = 'ok', '19 falsche gehen noch';
  assert pg_temp.preview(6, 'BBBBBBBB') = '{"state": "unknown"}', 'der zwanzigste';
  assert pg_temp.preview(6, pg_temp.s('platz3')) = '{"state": "slow_down"}' and pg_temp.enter(6, pg_temp.s('platz3')) = '{"state": "slow_down"}', 'Schluss';
  assert pg_temp.preview(4, pg_temp.s('platz3')) ->> 'state' = 'ok', 'U4 merkt nichts';
  for i in 1..20 loop assert pg_temp.befriend(6, 'BBBBBBBB') = '{"state": "unknown"}', 'Freundescodes zählen für sich'; end loop;
  assert pg_temp.befriend(6, pg_temp.s('code1')) = '{"state": "slow_down"}', 'auch hier ist Schluss';
end $$;
reset role;
update private.attempts set tried_at = now() - interval '61 minutes';
do $$ begin
  assert pg_temp.enter(6, pg_temp.s('platz3')) ->> 'state' = 'ok' and pg_temp.befriend(6, pg_temp.s('code1')) ->> 'state' = 'sent', 'nach einer Stunde geht es weiter';
  perform private.daily_cleanup();
  assert (select count(*) from private.attempts) = 40, 'noch keinen Tag alt';
  update private.attempts set tried_at = now() - interval '25 hours';
  perform private.daily_cleanup();
  assert (select count(*) from private.attempts) = 0, 'nach einem Tag weg';
end $$;

-- Codes lassen sich nicht vorhersagen und nutzen alle 32 Zeichen
do $$
declare
  v text := (select string_agg(private.random_code(), '') from generate_series(1, 2000));
  a text;
begin
  assert length(v) = 16000 and (select string_agg(c, '' order by c collate "C") from (select distinct regexp_split_to_table(v, '') as c) x)
    = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 'Zeichenvorrat';
  perform setseed(0.5); a := private.random_code();
  perform setseed(0.5); assert private.random_code() <> a, 'vorhersagbar';
end $$;
\echo 'ALLE TESTS OK'
