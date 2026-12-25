-- Schritt 26: Live-Signale. Basis: stub_supabase.sql + alle Migrationen.
\ir round_helpers.sql
-- Was seit dem letzten Nachsehen gesendet wurde: „g“ ist der Kanal der Gruppe, „u2“ der von U2
create function pg_temp.signals() returns text language sql as $$
  with m as (delete from realtime.messages returning *)
  select coalesce(string_agg(x.line, ', ' order by x.line), '') from (
    select case when topic = 'group:' || pg_temp.s('g') then 'g' when topic like 'user:%' then 'u' || right(topic, 1) else topic end || ' ' || event as line from m) x $$;
create function pg_temp.group_signals() returns text language sql as $$
  select coalesce(string_agg(l, ', '), '') from unnest(string_to_array(pg_temp.signals(), ', ')) l where l not like 'u%' $$;

select pg_temp.new_round(4);
delete from realtime.messages;

-- Ein Los wandert in den Topf: Alle sehen, dass sich etwas getan hat. Wer sein Los tauscht, bleibt unbemerkt, das zeigt auch pot_status nicht.
select pg_temp.lots(1);
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'g changed', 'Los eingeworfen'); end $$;
select pg_temp.act(1, $$submit_entry(pg_temp.v('r'), pg_temp.v('p6'), 'Doch lieber das')$$);
do $$ begin perform pg_temp.equal(pg_temp.signals(), '', 'Los getauscht'); end $$;
select pg_temp.lots(2, 3); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
delete from realtime.messages;

-- Die Auslosung ist ein eigenes Signal mit dem Festmahl, und nur dieses eine (one_signal_per_transaction)
insert into t values ('m', pg_temp.act(1, $$draw_rotation(pg_temp.v('r'))$$));
do $$ begin
  assert (select array_agg(event || ' ' || (payload ->> 'meal_id')) from realtime.messages where topic = 'group:' || pg_temp.s('g')) = array['drawn ' || pg_temp.s('m')], 'ausgelost';
  assert (select bool_and(private and extension = 'broadcast') from realtime.messages), 'nur private Kanäle';
  -- signal_has_no_content: Außer der Nummer des Festmahls steht nichts darin
  assert (select bool_and(payload - 'id' - 'meal_id' = '{}') from realtime.messages), 'Inhalt im Signal';
  perform pg_temp.equal((select string_agg(distinct right(topic, 1), '' order by right(topic, 1)) from realtime.messages where topic like 'user:%'), '1234', 'neues im Postfach');
end $$;
delete from realtime.messages;

-- Veto, Stimme, Tisch, Start, Bewertung, Foto, Abschluss: je ein Signal, auch wenn dabei viel passiert
insert into t values ('e', (select entry_id::text from public.meals where id = pg_temp.v('m'))), ('h', (select right(user_id::text, 1) from public.group_members where id = (select host_member_id from public.meals where id = pg_temp.v('m'))));
insert into t values ('veto', pg_temp.act(4, $$report_entry(pg_temp.v('e'), 'veto')$$));
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Veto'); end $$;
select pg_temp.act((select min(i) from generate_series(1, 3) i where i <> pg_temp.s('h')::int), $$vote_report(pg_temp.v('veto'), false)$$);
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Stimme'); end $$;
select pg_temp.act(pg_temp.s('h')::int, $$confirm_meal(pg_temp.v('m'), now() + interval '1 day')$$);
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Tisch'); end $$;
select pg_temp.act(1, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3)], array['Oma'])$$);
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Start mit Gast'); end $$;
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'Gut')$$);
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'g changed', 'Bewertung'); end $$;
insert into t values ('f', pg_temp.with_files(2, format('add_meal_photo(%L, %L, %L)', pg_temp.v('m'), 'meals/' || pg_temp.s('m') || '/' || pg_temp.u(2) || '.jpg', 'meals/' || pg_temp.s('m') || '/' || pg_temp.u(2) || '_t.jpg')));
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'g changed', 'Foto'); end $$;
select pg_temp.act(2, $$delete_photo(pg_temp.v('f'))$$);
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'g changed', 'Foto weg'); end $$;
select pg_temp.act(1, $$finish_meal(pg_temp.v('m'))$$);
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Abschluss'); end $$;

-- Termin und Antwort, Regeln, eigene Notizen der Uhr
insert into t values ('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days')$$));
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Termin'); end $$;
select pg_temp.act(2, $$answer_meal_date(pg_temp.v('d'), true)$$);
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'g changed', 'Antwort'); end $$;
update public.groups set tickets_per_rotation = 2 where id = pg_temp.v('g');
do $$ begin perform pg_temp.equal(pg_temp.group_signals(), 'g changed', 'Regeln'); end $$;
update public.rotations set reminders_sent = array[interval '1 day'] where id = pg_temp.v('r');
update public.meals set day_reminder_sent = true, rating_reminder_sent = true where id = pg_temp.v('m');
do $$ begin perform pg_temp.equal(pg_temp.signals(), '', 'was sich nur die Uhr merkt'); end $$;

-- Eigener Kanal: gelesen auf dem einen Handy, weg auf dem anderen. Und Freunde.
insert into public.notifications (user_id, event, title, body) values (pg_temp.u(2), 'drawn', 'x', 'y');
delete from realtime.messages;
select pg_temp.act(2, 'mark_notifications_read()');
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'u2 changed', 'gelesen'); end $$;
insert into public.friendships (user_a, user_b, requested_by, status) values (pg_temp.u(1), pg_temp.u(2), pg_temp.u(1), 'pending');
do $$ begin perform pg_temp.equal(pg_temp.signals(), 'u1 changed, u2 changed', 'Freundschaft'); end $$;

-- stranger_cannot_join_channel. Realtime prüft beim Verbinden, ob die Person eine Nachricht auf dem Kanal lesen dürfte.
create function pg_temp.hears(i int, topic text) returns boolean language plpgsql as $$
declare v boolean;
begin
  insert into realtime.messages (topic, extension, event, private) values (topic, 'broadcast', 'changed', true);
  perform pg_temp.as_user(i); perform set_config('realtime.topic', topic, true);
  set local role authenticated;
  select count(*) > 0 into v from realtime.messages;
  reset role;
  delete from realtime.messages;
  return v;
end $$;
do $$
declare g text := 'group:' || pg_temp.s('g');
begin
  assert pg_temp.hears(2, g) and pg_temp.hears(2, 'user:' || pg_temp.u(2)), 'eigene Kanäle';
  assert not pg_temp.hears(6, g), 'fremde Gruppe';
  assert not pg_temp.hears(1, 'user:' || pg_temp.u(2)), 'fremdes Postfach';
  assert not pg_temp.hears(2, 'group:') and not pg_temp.hears(2, 'group:x') and not pg_temp.hears(2, 'irgendwas') and not pg_temp.hears(2, 'GROUP:' || pg_temp.s('g')), 'Unsinn';
end $$;
-- Niemand kann selbst etwas senden, sonst gäbe es falsche Auslosungen
select set_config('realtime.topic', 'group:' || pg_temp.s('g'), false), pg_temp.as_user(2);
set role authenticated;
select pg_temp.expect_error($$insert into realtime.messages (topic, extension, event, private) values ('group:' || pg_temp.s('g'), 'broadcast', 'drawn', true)$$, 'row-level security');
select pg_temp.expect_error($$select private.signal('group:' || pg_temp.s('g'))$$, 'permission denied');
reset role;

-- Wer aus der Gruppe fliegt, erfährt es auf dem eigenen Kanal und hört danach nichts mehr
delete from realtime.messages;
select pg_temp.act(1, $$remove_member(pg_temp.mem(2))$$);
do $$ begin
  assert (select count(*) from realtime.messages where topic = 'user:' || pg_temp.u(2)) = 1 and (select count(*) from realtime.messages where topic = 'group:' || pg_temp.s('g')) = 1, 'entfernt';
  assert not pg_temp.hears(2, 'group:' || pg_temp.s('g')), 'hört noch mit';
end $$;
-- Ohne Realtime läuft alles weiter
delete from realtime.messages;
alter table realtime.messages add constraint kaputt check (false) not valid;
set client_min_messages = error;  -- send warnt nur
select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), true)$$);
do $$ begin assert (select available from public.meal_date_answers where member_id = pg_temp.mem(4)), 'Signal kaputt, Antwort weg'; end $$;

select 'ALLE TESTS OK';
