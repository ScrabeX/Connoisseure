-- Schritt 17: Keine Runde bleibt hängen. Vierzehn Lagen, jede mit ihrem Ausweg, dazu zwei Leute im selben Augenblick.
\ir helpers.sql
create extension if not exists dblink;

-- act(2, 'leave_group(…)'): U2 ruft die Funktion auf, mit den Rechten der App. refused: und bekommt genau diesen Schlüssel.
create function pg_temp.act(i int, call text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  execute 'select public.' || call into v;
  reset role; return v;
end $$;
create function pg_temp.refused(i int, call text, key text, data jsonb default null) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(i); set local role authenticated;
  perform pg_temp.expect_error('select public.' || call, key, data);
  reset role;
end $$;
-- Neue Gruppe mit U1 (Admin) bis U<n> und einer offenen Runde: v('g'), v('r')
create function pg_temp.new_round(n int, without_account int default 0, mode text default 'spontaneous') returns void language plpgsql as $$
begin
  delete from public.notifications; delete from private.attempts; delete from t where k in ('g', 'r', 'm');
  with g as (insert into public.groups (name, created_by, scheduling, min_participants) values ('Hängt nie', pg_temp.u(1), mode, 2) returning id)
  insert into t select 'g', id from g;
  insert into public.group_members (group_id, user_id, role, joined_at)
  select pg_temp.v('g'), pg_temp.u(i), case i when 1 then 'admin' else 'member' end, now() - make_interval(days => 9 - i) from generate_series(1, n) i;
  insert into public.group_members (group_id, display_name) select pg_temp.v('g'), 'Ohne ' || i from generate_series(1, without_account) i;
  insert into t values ('r', pg_temp.act(1, $c$start_rotation(pg_temp.v('g'))$c$));
end $$;
create function pg_temp.lots(variadic who int[]) returns void language sql as $$
  select pg_temp.act(i, format('submit_entry(pg_temp.v(''r''), pg_temp.v(''p%s''), ''Los'')', i)) from unnest(who) i $$;
create function pg_temp.lot(i int) returns uuid language sql security definer as $$
  select id from public.rotation_entries where rotation_id = pg_temp.v('r') and member_id = pg_temp.mem(i) $$;
-- U<i> wird ausgelost: Alle anderen setzen einmal aus. v('m') ist das Festmahl.
create function pg_temp.draw(i int) returns void language plpgsql as $$
begin
  update public.rotation_entries set sits_out_next = id <> pg_temp.lot(i) where rotation_id = pg_temp.v('r') and state = 'pot';
  delete from t where k = 'm'; insert into t values ('m', pg_temp.act(1, $c$draw_rotation(pg_temp.v('r'))$c$));
  delete from public.notifications;
end $$;
-- Die Zeit vergeht: Alles in dieser Runde liegt um p_by weiter zurück
create function pg_temp.later(p_by interval) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.rotations set submit_until = submit_until - p_by, paused_at = paused_at - p_by, paused_until = paused_until - p_by where id = pg_temp.v('r');
  update public.meal_dates set starts_at = starts_at - p_by where rotation_id = pg_temp.v('r');
  update public.meals set reserved_for = reserved_for - p_by, started_at = started_at - p_by where group_id = pg_temp.v('g');
  set local session_replication_role = origin;
end $$;
-- Eine Minute der Uhr. Sie ist niemand, also bekommen auch wirklich alle Bescheid.
create function pg_temp.tick() returns void language sql as $$
  select set_config('request.jwt.claim.sub', '', false); select private.tick() $$;
-- sent('drawn') = '123: Titel / Text' heißt: U1, U2 und U3 haben das seit dem letzten Nachsehen bekommen
create function pg_temp.sent(p_event text) returns text language sql as $$
  with n as (delete from public.notifications where event = p_event returning *)
  select string_agg(x.who || ': ' || x.title || ' / ' || x.body, E'\n' order by x.who)
    from (select string_agg(right(user_id::text, 1), '' order by user_id) as who, title, body from n group by title, body) x $$;
create function pg_temp.equal(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception '%: % statt %', what, got, want; end if;
end $$;
create function pg_temp.r() returns public.rotations language sql as $$ select r from public.rotations r where id = pg_temp.v('r') $$;
create function pg_temp.m() returns public.meals language sql as $$ select m from public.meals m where id = pg_temp.v('m') $$;
create function pg_temp.near(a timestamptz, b timestamptz, what text) returns void language plpgsql as $$
begin
  if a is null or abs(extract(epoch from a - b)) > 5 then raise exception '%: % statt %', what, a, b; end if;
end $$;

select pg_temp.as_user(1);
insert into t select 'p' || i, public.upsert_place('Ort ' || i, null, null, null, null, 'osm', 'node/' || i) from generate_series(1, 6) i;

-- 1. Frist vorbei, Topf leer: Die Runde pausiert, statt zu enden. Weiter geht es mit einer neuen Frist.
select pg_temp.new_round(3);
update public.rotations set reminders_sent = '{2 days,1 day,2 hours}' where id = pg_temp.v('r');
select pg_temp.later('8 days'); select pg_temp.tick(); select pg_temp.tick();
do $$ begin
  perform pg_temp.equal((pg_temp.r()).status || ' ' || (pg_temp.r()).pause_reason, 'collecting empty_pot', 'leerer Topf');
  perform pg_temp.equal(pg_temp.sent('pot_empty'), '1: Niemand hat etwas eingeworfen / Runde 1 ist pausiert. Leg eine neue Frist fest, dann geht es weiter.', 'nur Admins, einmal');
  perform pg_temp.equal(pg_temp.sent('pot_closed'), null, 'der Topf ist nicht zu');
end $$;
select pg_temp.refused(1, $$resume_rotation(pg_temp.v('r'))$$, 'deadline_missing');
select pg_temp.refused(1, $$pause_rotation(pg_temp.v('r'), now() + interval '1 day')$$, 'deadline_missing');
select pg_temp.refused(1, $$resume_rotation(pg_temp.v('r'), now() + interval '5 minutes')$$, 'deadline_too_soon', '{"minutes": 10}');
select pg_temp.refused(2, $$resume_rotation(pg_temp.v('r'), now() + interval '3 days')$$, 'admins_only');
select pg_temp.lots(2);  -- wer jetzt doch noch einwirft, braucht kein Goldenes Ticket
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'), now() + interval '26 hours')$$);
do $$ begin
  perform pg_temp.equal((pg_temp.r()).paused_at is null and (pg_temp.r()).pause_reason is null, true, 'läuft wieder');
  perform pg_temp.near((pg_temp.r()).submit_until, now() + interval '26 hours', 'neue Frist');
  perform pg_temp.equal((pg_temp.r()).reminders_sent, '{2 days}'::interval[], 'nur was schon vorbei ist, gilt als erinnert');
  perform pg_temp.equal(left(pg_temp.sent('round_resumed'), 43), '23: Runde 1 geht weiter / Neue Frist: ' || left((select private.when_text(now() + interval '26 hours', 'Europe/Berlin', 'de')), 5), 'alle anderen');
  perform pg_temp.equal((select count(*)::int from public.ticket_uses where rotation_id = pg_temp.v('r')), 0, 'kein Ticket');
end $$;

-- 2. Pause: Frist und Erinnerungen stehen still, mit und ohne Enddatum
select pg_temp.new_round(3); select pg_temp.lots(1);
update public.rotations set submit_until = now() + interval '115 minutes' where id = pg_temp.v('r'); delete from public.notifications;
select pg_temp.tick();
do $$ begin perform pg_temp.equal(left(pg_temp.sent('deadline_reminder'), 32), '23: Topf schließt in 2 Stunden /', 'erinnert'); end $$;
select pg_temp.refused(2, $$pause_rotation(pg_temp.v('r'))$$, 'admins_only');
select pg_temp.refused(1, $$pause_rotation(pg_temp.v('r'), now() - interval '1 minute')$$, 'pause_end_in_past');
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'))$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('round_paused'), '23: Runde 1 ist pausiert / Frist und Erinnerungen stehen still. Die Lose bleiben im Topf.', 'ohne Ende'); end $$;
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'), now() + interval '3 days')$$);  -- Enddatum nachtragen
select pg_temp.refused(1, $$set_rotation_deadline(pg_temp.v('r'), now() + interval '3 days')$$, 'round_paused');
select pg_temp.later('2 days'); select pg_temp.tick();
do $$ begin
  perform pg_temp.equal((pg_temp.r()).status || ((pg_temp.r()).paused_at is not null), 'collectingtrue', 'die Uhr lässt die Pause in Ruhe');
  perform pg_temp.equal((select count(*)::int from public.notifications ), 0, 'in der Pause ist Ruhe');
end $$;
select pg_temp.later('1 day 10 minutes'); select pg_temp.tick(); select pg_temp.tick();
do $$ begin
  perform pg_temp.equal((pg_temp.r()).paused_at, null, 'von selbst weiter');
  perform pg_temp.near((pg_temp.r()).submit_until, now() + interval '105 minutes', 'Frist um die Pause verschoben, gezählt bis zum Enddatum');
  perform pg_temp.equal(left(pg_temp.sent('round_resumed'), 38), '123: Runde 1 geht weiter / Neue Frist:', 'die Uhr meldet es allen');
  perform pg_temp.equal(pg_temp.sent('deadline_reminder'), null, 'keine Erinnerung doppelt');
end $$;
select pg_temp.later('50 minutes'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(left(pg_temp.sent('deadline_reminder'), 35), '23: Topf schließt in einer Stunde /', 'die nächste kommt noch'); end $$;
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'), now() + interval '3 days')$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('round_paused') ~ 'stehen still\. Weiter geht es am \w\w\., ', true, 'mit Ende'); end $$;
select pg_temp.later('1 day');
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$); select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$);  -- zweimal getippt
do $$ begin
  perform pg_temp.near((pg_temp.r()).submit_until, now() + interval '55 minutes', 'vorzeitig weiter, nur um die echte Pause verschoben');
  perform pg_temp.equal(left(pg_temp.sent('round_resumed'), 24), '23: Runde 1 geht weiter ', 'eine Nachricht');
end $$;
-- Topf zu: In der Pause wird nicht ausgelost
select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'))$$);
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'round_paused');
select pg_temp.refused(1, $$resume_rotation(pg_temp.v('r'), now() + interval '3 days')$$, 'pot_closed');
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('round_resumed'), '23: Runde 1 geht weiter / Ihr macht da weiter, wo ihr aufgehört habt.', 'ohne Frist'); end $$;
select pg_temp.draw(1);
-- Wer die Runde in der Pause beendet, lässt keine Pause zurück
select pg_temp.new_round(2); select pg_temp.lots(1); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'), now() + interval '1 day')$$);
select pg_temp.act(1, $$remove_entry(pg_temp.lot(1))$$);
do $$ begin perform pg_temp.equal((pg_temp.r()).status || ((pg_temp.r()).paused_at is null) || ((pg_temp.r()).paused_until is null), 'finishedtruetrue', 'Runde vorbei'); end $$;

-- 3. Los rausgenommen: Bescheid, und die Person kann neu einwerfen
select pg_temp.new_round(4); select pg_temp.lots(1, 2, 3);
select pg_temp.act(1, $$remove_entry(pg_temp.lot(1))$$);
select pg_temp.act(1, $$remove_entry(pg_temp.lot(3))$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('lot_removed'), '3: Dein Los ist raus / Ein Admin hat es aus dem Topf genommen. Solange der Topf offen ist, kannst du ein neues einwerfen.', 'nur die Person, nicht der Admin selbst'); end $$;
select pg_temp.act(4, $$poke_member(pg_temp.v('r'), pg_temp.mem(3))$$);
select pg_temp.refused(4, $$poke_member(pg_temp.v('r'), pg_temp.mem(2))$$, 'has_lot');
update public.rotations set submit_until = now() + interval '115 minutes' where id = pg_temp.v('r'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(left(pg_temp.sent('deadline_reminder'), 5), '134: ', 'erinnert auch, wessen Los raus ist'); end $$;
select pg_temp.lots(3);  -- dasselbe Restaurant nochmal
do $$ begin
  perform pg_temp.equal((select state || sits_out_next from public.rotation_entries where id = pg_temp.lot(3)), 'potfalse', 'wieder im Topf');
  perform pg_temp.equal((select count(*)::int from public.ticket_uses where rotation_id = pg_temp.v('r')), 0, 'bis zur Frist ohne Ticket');
  perform pg_temp.equal((select count(*)::int from private.attempts where user_id = pg_temp.u(3)), 2, 'zählt für die Bremse');
end $$;
select pg_temp.act(4, $$submit_entry(pg_temp.v('r'), pg_temp.v('p1'), 'Jetzt meins')$$);  -- U1s Restaurant ist frei
select pg_temp.refused(1, $$submit_entry(pg_temp.v('r'), pg_temp.v('p1'), 'Zu spät')$$, 'place_taken');
select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.act(1, $$remove_entry(pg_temp.lot(2))$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('lot_removed'), '2: Dein Los ist raus / Ein Admin hat es aus dem Topf genommen. Mit einem Goldenen Ticket kannst du noch ein neues einwerfen.', 'Topf zu'); end $$;
select pg_temp.lots(2);
do $$ begin
  perform pg_temp.equal((select reason || (old_place_id is null) from public.ticket_uses where rotation_id = pg_temp.v('r')), 'latetrue', 'kostet ein Goldenes Ticket');
  perform pg_temp.equal((select state || sits_out_next from public.rotation_entries where id = pg_temp.lot(2)), 'pottrue', 'und setzt einmal aus');
end $$;
select pg_temp.act(1, $$remove_entry(pg_temp.lot(2))$$);
select pg_temp.refused(2, $$submit_entry(pg_temp.v('r'), pg_temp.v('p2'), 'Nochmal')$$, 'no_ticket_left');

-- 4. Frist geändert: Alle bekommen Bescheid
select pg_temp.new_round(3);
select pg_temp.act(1, $$set_rotation_deadline(pg_temp.v('r'), '2099-03-02 18:00Z')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('deadline_changed'), '23: Neue Frist / Der Topf schließt jetzt am Mo., 2. März, 19:00.', 'alle anderen');
end $$;

-- 5. Termin verstrichen, nicht ausgelost: Er zählt nicht mehr, Admins bekommen Bescheid
select pg_temp.new_round(3, 0, 'planned'); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
insert into t values ('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '2 days')$$));
select pg_temp.act(i, $$answer_meal_date(pg_temp.v('d'), true)$$) from generate_series(1, 2) i;
select pg_temp.later('49 hours');
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'date_missing');
select pg_temp.tick(); select pg_temp.tick();
do $$ begin
  perform pg_temp.equal((select status from public.meal_dates where id = pg_temp.v('d')), 'cancelled', 'abgesagt');
  perform pg_temp.equal(pg_temp.sent('date_passed'), '1: Der Termin ist vorbei / Es wurde nicht ausgelost. Leg einen neuen Termin fest.', 'nur Admins, einmal');
end $$;

-- Endet die Runde vor dem Termin, ist er weg, ohne Bescheid
select pg_temp.new_round(2, 0, 'planned'); select pg_temp.lots(1); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '2 days')$$); select pg_temp.act(1, $$remove_entry(pg_temp.lot(1))$$);
select pg_temp.later('49 hours'); select pg_temp.tick();
do $$ begin perform pg_temp.equal((pg_temp.r()).status || coalesce(pg_temp.sent('date_passed'), ' ohne Bescheid'), 'finished ohne Bescheid', 'Runde vorbei'); end $$;

-- 6. Die ausgeloste Person ist weg, bevor es losgeht: neu auslosen, der Termin bleibt
select pg_temp.new_round(3, 0, 'planned'); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
delete from t where k = 'd';
insert into t values ('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '2 days')$$));
select pg_temp.act(i, $$answer_meal_date(pg_temp.v('d'), true)$$) from generate_series(1, 2) i;
select pg_temp.draw(2);
insert into t values ('veto', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
insert into t values ('los2', pg_temp.lot(2));
select pg_temp.act(2, $$leave_group(pg_temp.v('g'))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).status || ' ' || (pg_temp.m()).cancel_reason, 'cancelled host_left', 'Festmahl fällt aus');
  perform pg_temp.near((pg_temp.m()).cancelled_at, now(), 'mit Zeitpunkt');
  perform pg_temp.equal((select state from public.rotation_entries where id = pg_temp.v('los2')), 'dropped', 'Los raus');
  perform pg_temp.equal((select status from public.entry_reports where id = pg_temp.v('veto')), 'rejected', 'die Abstimmung ist vorbei');
  perform pg_temp.equal((select status || (meal_id is null) from public.meal_dates where id = pg_temp.v('d')), 'opentrue', 'Termin gilt weiter');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '13: Ort 2 fällt aus / Die ausgeloste Person ist nicht mehr in der Gruppe.', 'alle, die noch da sind');
end $$;
select pg_temp.draw(1);
do $$ begin perform pg_temp.equal((pg_temp.m()).rotation_id, pg_temp.v('r'), 'neu ausgelost, das Festmahl kennt seine Runde'); end $$;
-- Vom Admin entfernt, und es war das letzte Los: Die Runde ist vorbei, eine neue kann starten
select pg_temp.new_round(3); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(1, $$confirm_meal(pg_temp.v('m'), now() + interval '1 day')$$);
select pg_temp.act(1, $$remove_member(pg_temp.mem(2))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).cancel_reason || ((pg_temp.m()).cancelled_by is null), 'host_lefttrue', 'auch mit bestätigtem Tisch');
  perform pg_temp.equal((pg_temp.r()).status, 'finished', 'kein Los mehr');
end $$;
select pg_temp.act(1, $$start_rotation(pg_temp.v('g'))$$);

-- 7. Nach einem Veto kommt kein Ersatz: Ein Admin nimmt das Los raus und lost neu aus
select pg_temp.new_round(3); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
insert into t values ('veto7', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.act(1, $$vote_report(pg_temp.v('veto7'), true)$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).status || ' ' || (pg_temp.m()).cancel_reason, 'cancelled veto', 'Veto hat die Mehrheit');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '123: Ort 2 fällt aus / Das Veto hat eine Mehrheit. U2 sucht ein neues Restaurant aus.', 'alle');
end $$;
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'replacement_missing');
select pg_temp.act(1, $$remove_entry(pg_temp.lot(2))$$);
select pg_temp.draw(1);

-- 8. Die ausgeloste Person reagiert nicht: Ein Admin kann alles selbst
select pg_temp.new_round(4); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(1, $$skip_drawn(pg_temp.v('m'))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).cancel_reason || ((pg_temp.m()).cancelled_by = pg_temp.mem(1)), 'canttrue', 'Grund und wer');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '234: Ort 2 fällt aus / Für U2 klappt es nicht. Es wird neu ausgelost.', 'alle anderen');
  perform pg_temp.equal((select state from public.rotation_entries where id = pg_temp.lot(2)), 'pot', 'Los zurück im Topf');
end $$;
select pg_temp.draw(2);
select pg_temp.act(1, $$confirm_meal(pg_temp.v('m'), now() + interval '1 hour')$$);
select pg_temp.refused(3, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3)])$$, 'host_or_admin_only');
insert into t values ('veto8', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.act(1, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(3), pg_temp.mem(4)])$$);
do $$ begin
  perform pg_temp.equal((select array_agg(member_id order by member_id) from public.meal_participants where meal_id = pg_temp.v('m')),
    (select array_agg(id order by id) from public.group_members where id in (pg_temp.mem(3), pg_temp.mem(4))), 'nur wer wirklich da ist');
  perform pg_temp.equal((select status from public.entry_reports where id = pg_temp.v('veto8')), 'rejected', 'beim Start endet die Abstimmung');
end $$;
select pg_temp.refused(2, $$vote_report(pg_temp.v('veto8'), true)$$, 'vote_over');

-- 11. Niemand hat bewertet: Abschließen geht nicht, absagen schon
select pg_temp.refused(1, $$finish_meal(pg_temp.v('m'))$$, 'no_ratings');
select pg_temp.act(1, $$cancel_meal(pg_temp.v('m'))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).cancel_reason, 'admin', 'abgesagt');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '234: Ort 2 fällt aus / U1 hat das Festmahl abgesagt.', 'alle anderen');
end $$;

-- 9. Der Tisch stand, 24 Stunden später hat niemand gestartet: ein Hinweis
select pg_temp.new_round(3); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'), now() + interval '1 hour')$$);
select pg_temp.later('24 hours 50 minutes'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(pg_temp.sent('feast_overdue'), null, 'noch nicht'); end $$;
select pg_temp.later('20 minutes'); select pg_temp.tick(); select pg_temp.tick();
do $$ begin perform pg_temp.equal(pg_temp.sent('feast_overdue'), '12: Wart ihr schon essen? / Ort 2: Das Festmahl ist noch nicht gestartet. Startet es oder sagt es ab.', 'Ausgeloste und Admins, einmal'); end $$;

-- Doch ein anderer Tag: Die Hinweise kommen für den neuen Termin nochmal
update public.meals set status = 'planned' where id = pg_temp.v('m');
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'), now() + interval '2 days')$$);
select pg_temp.later('46 hours'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(left(pg_temp.sent('feast_day'), 26), '123: Heute ist Festmahl / ', 'neuer Termin, neuer Hinweis'); end $$;

-- 10. Das Festmahl läuft seit drei Tagen: ein Hinweis an die Admins
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(3)])$$);
select pg_temp.later('71 hours'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(pg_temp.sent('feast_open'), null, 'noch nicht'); end $$;
select pg_temp.later('2 hours'); select pg_temp.tick(); select pg_temp.tick();
do $$ begin perform pg_temp.equal(pg_temp.sent('feast_open'), '1: Das Festmahl läuft noch / Ort 2: Seit drei Tagen offen. Schließ es ab, dann sind die Noten aufgedeckt.', 'nur Admins, einmal'); end $$;

-- 12. Jemand geht, während das Festmahl läuft: Es geht weiter, auch ohne die ausgeloste Person
select pg_temp.act(3, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'gut')$$);
do $$ begin perform pg_temp.equal((pg_temp.m()).status, 'running', 'U2 fehlt noch'); end $$;
select pg_temp.act(2, $$leave_group(pg_temp.v('g'))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).status, 'completed', 'es fehlte nur noch diese Bewertung');
  perform pg_temp.equal((pg_temp.r()).status, 'finished', 'und die Runde ist fertig');
end $$;
select pg_temp.new_round(4); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(3)])$$);
select pg_temp.act(2, $$leave_group(pg_temp.v('g'))$$); select pg_temp.act(3, $$leave_group(pg_temp.v('g'))$$);
do $$ begin perform pg_temp.equal((pg_temp.m()).status, 'running', 'ohne eine einzige Bewertung schließt nichts von selbst ab'); end $$;
select pg_temp.act(1, $$cancel_meal(pg_temp.v('m'))$$);
do $$ begin perform pg_temp.equal((pg_temp.r()).status, 'finished', 'das Los ist mitgegangen, also ist die Runde vorbei'); end $$;

-- 13. Leute ohne Konto können nicht abstimmen, also zählen sie dabei nicht mit
select pg_temp.new_round(3, 4); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
insert into t values ('veto13', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
do $$ begin perform pg_temp.equal(pg_temp.act(1, $c$vote_report(pg_temp.v('veto13'), true)$c$), 'accepted', 'zwei von drei'); end $$;
-- Beim Essen zählen sie zur Mindestzahl, frühere Gäste nicht
select pg_temp.act(1, $$remove_entry(pg_temp.lot(2))$$); select pg_temp.draw(1);
insert into public.group_members (group_id, display_name, role) values (pg_temp.v('g'), 'Oma', 'guest');
select pg_temp.refused(1, $$start_meal(pg_temp.v('m'), array(select id from public.group_members where role = 'guest'))$$, 'person_not_in_group');
select pg_temp.act(1, $$start_meal(pg_temp.v('m'), array[(select id from public.group_members where group_id = pg_temp.v('g') and display_name = 'Ohne 1')])$$);
-- Wer geht, stimmt nicht mehr mit, und die Mehrheit wird neu gezählt
select pg_temp.new_round(6); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
insert into t values ('veto13b', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.act(i, $$vote_report(pg_temp.v('veto13b'), true)$$) from generate_series(4, 5) i;
select pg_temp.act(5, $$leave_group(pg_temp.v('g'))$$);
do $$ begin perform pg_temp.equal((select status from public.entry_reports where id = pg_temp.v('veto13b')), 'open', 'zwei von fünf: Die Stimme ist mitgegangen'); end $$;
select pg_temp.act(6, $$leave_group(pg_temp.v('g'))$$); select pg_temp.act(1, $$set_member_role(pg_temp.mem(3), 'admin')$$); select pg_temp.act(1, $$leave_group(pg_temp.v('g'))$$);
do $$ begin perform pg_temp.equal((select status from public.entry_reports where id = pg_temp.v('veto13b')), 'accepted', 'zwei von drei'); end $$;

-- 14. Neue Regeln gelten auch für die laufende Runde
create function pg_temp.rules(p_set text) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(1); set local role authenticated;
  execute format('update public.groups set %s where id = pg_temp.v(''g'')', p_set);
  reset role;
end $$;
select pg_temp.new_round(3, 0, 'planned');
update public.rotations set submit_until = '2099-03-27 19:00Z' where id = pg_temp.v('r');  -- Fr., 20:00 in Berlin, zwei Tage vor der Sommerzeit
delete from public.notifications;
select pg_temp.rules('default_deadline_days = 10, default_deadline_time = ''19:30''');
do $$ begin
  perform pg_temp.near((pg_temp.r()).submit_until, '2099-03-30 17:30Z', 'drei Tage später, halbe Stunde früher, nach Ortszeit');
  perform pg_temp.equal(pg_temp.sent('deadline_changed'), '23: Neue Frist / Der Topf schließt jetzt am Mo., 30. März, 19:30.', 'mit Bescheid');
  perform pg_temp.equal(left(pg_temp.sent('rules'), 16), '23: Neue Regeln ', 'und die Regeln selbst');
end $$;
select pg_temp.rules('timezone = ''Europe/London''');
do $$ begin perform pg_temp.near((pg_temp.r()).submit_until, '2099-03-30 18:30Z', 'andere Zeitzone, dieselbe Uhrzeit'); end $$;
select pg_temp.rules('min_participants = 3');
do $$ begin perform pg_temp.equal(pg_temp.sent('deadline_changed'), '23: Neue Frist / Der Topf schließt jetzt am Mo., 30. März, 19:30.', 'andere Regeln lassen die Frist in Ruhe'); end $$;
-- Die Frist läge in der Vergangenheit: Sie bleibt, wie sie ist
update public.rotations set submit_until = now() + interval '2 days' where id = pg_temp.v('r');
select pg_temp.rules('default_deadline_days = 1');
do $$ begin perform pg_temp.near((pg_temp.r()).submit_until, now() + interval '2 days', 'bleibt'); end $$;
-- In der Pause zählt, was von der Frist noch übrig ist
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'))$$); select pg_temp.later('5 days');
select pg_temp.rules('default_deadline_days = 2');
do $$ begin perform pg_temp.near((pg_temp.r()).submit_until, now() - interval '2 days', 'einen Tag länger, auch wenn die Frist in der Pause schon durch wäre'); end $$;
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$);
do $$ begin perform pg_temp.near((pg_temp.r()).submit_until, now() + interval '3 days', 'drei Tage übrig'); end $$;
-- Spontan braucht keinen Termin mehr, ein ausgelostes Festmahl behält seinen
insert into t values ('d14', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '9 days')$$));
select pg_temp.rules('scheduling = ''spontaneous''');
do $$ begin perform pg_temp.equal((select status from public.meal_dates where id = pg_temp.v('d14')), 'cancelled', 'offener Termin weg'); end $$;
select pg_temp.lots(1); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.rules('scheduling = ''planned''');
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'date_missing');
insert into t values ('d14b', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '9 days')$$));
select pg_temp.act(1, $$answer_meal_date(pg_temp.v('d14b'), true)$$); select pg_temp.draw(1);
select pg_temp.rules('scheduling = ''spontaneous'''); select pg_temp.rules('default_deadline_days = 5');
do $$ begin perform pg_temp.equal((select status from public.meal_dates where id = pg_temp.v('d14b')) || (pg_temp.m()).status, 'drawnplanned', 'unberührt'); end $$;

-- Der einzige Admin geht, zurück bleiben Leute ohne Konto: Wer als Nächstes mit einem Konto kommt, wird Admin
select pg_temp.new_round(1, 1);
insert into t values ('inv', pg_temp.act(1, $$create_invite(pg_temp.v('g'))$$));
select pg_temp.act(1, $$leave_group(pg_temp.v('g'))$$);
delete from public.notifications;
select pg_temp.later('8 days'); select pg_temp.tick();
do $$ begin perform pg_temp.equal((pg_temp.r()).pause_reason || coalesce(pg_temp.sent('pot_empty'), ' ohne Bescheid'), 'empty_pot ohne Bescheid', 'niemand da'); end $$;
select pg_temp.act(5, $$join_group(pg_temp.s('inv'))$$); select pg_temp.act(4, $$join_group(pg_temp.s('inv'))$$);
do $$ begin perform pg_temp.equal((select string_agg(role, ' ' order by user_id) from public.group_members where group_id = pg_temp.v('g') and user_id is not null),
  'member admin', 'der erste wird Admin, der zweite nicht'); end $$;
select pg_temp.act(5, $$resume_rotation(pg_temp.v('r'), now() + interval '3 days')$$);

-- Zwei im selben Augenblick. a und b sind zwei eigene Verbindungen, a hat die Runde gerade in der Hand.
select dblink_connect(c, format('host=%s port=%s dbname=%s user=%s', split_part(current_setting('unix_socket_directories'), ',', 1),
  current_setting('port'), current_database(), current_user)) from unnest(array['a', 'b']) c;
-- call ohne Hilfsfunktionen, denn die andere Verbindung kennt sie nicht: {r}, {m}, {los2}, {1} werden eingesetzt
create function pg_temp.send(c text, i int, call text) returns void language plpgsql as $$
begin
  call := replace(replace(call, '{r}', quote_literal(pg_temp.v('r')) || '::uuid'), '{g}', quote_literal(pg_temp.v('g')) || '::uuid');
  call := replace(replace(call, '{m}', coalesce(quote_literal(pg_temp.s('m')), 'null') || '::uuid'), '{report}', coalesce(quote_literal(pg_temp.s('report')), 'null') || '::uuid');
  for k in 1..4 loop
    call := replace(replace(call, format('{los%s}', k), coalesce(quote_literal(pg_temp.lot(k)), 'null') || '::uuid'), format('{%s}', k), coalesce(quote_literal(pg_temp.mem(k)), 'null') || '::uuid');
  end loop;
  perform dblink_exec(c, format('do $x$ begin perform set_config(''request.jwt.claim.sub'', %L, false); end $x$', pg_temp.u(i)));
  perform dblink_send_query(c, 'select (public.' || call || ')::text');
end $$;
-- Antwort von c: das Ergebnis oder der Schlüssel des Fehlers. Danach ist die Verbindung frei.
create function pg_temp.answer(c text) returns text language plpgsql as $$
declare v text; v_key text;
begin
  begin
    select x into v from dblink_get_result(c) as (x text);
  exception when others then
    get stacked diagnostics v = message_text, v_key = pg_exception_hint;
    v := coalesce(nullif(v_key, ''), v);
  end;
  perform * from dblink_get_result(c, false) as (x text);
  return v;
end $$;

-- Alles, was eine Runde ändert, sperrt zuerst die Runde und wartet dort. So kann nie jeder etwas haben, worauf der andere wartet.
create function pg_temp.waits_for_round(i int, call text) returns void language plpgsql as $$
begin
  perform dblink_exec('a', format('begin; do $x$ begin perform 1 from public.rotations where id = %L for update; end $x$', pg_temp.v('r')), false);
  perform dblink_exec('b', 'begin');
  perform pg_temp.send('b', i, call); perform pg_sleep(0.15);
  if dblink_is_busy('b') = 0 then raise exception 'wartet nicht auf die Runde: % (%)', call, pg_temp.answer('b'); end if;
  begin  -- b hat noch nichts anderes in der Hand
    perform 1 from public.meals where rotation_id = pg_temp.v('r') for update nowait;
    perform 1 from public.rotation_entries where rotation_id = pg_temp.v('r') for update nowait;
    perform 1 from public.entry_reports where entry_id in (select id from public.rotation_entries where rotation_id = pg_temp.v('r')) for update nowait;
    perform 1 from public.group_members where group_id = pg_temp.v('g') for update nowait;
    raise exception 'frei';
  exception when lock_not_available then raise exception 'sperrt etwas vor der Runde: %', call;
    when raise_exception then null;  -- gibt die eigenen Sperren wieder her
  end;
  perform dblink_exec('a', 'rollback'); perform pg_temp.answer('b'); perform dblink_exec('b', 'rollback');
end $$;
select pg_temp.new_round(4); select pg_temp.lots(1, 2, 3);
select pg_temp.waits_for_round(i, c) from (values (2, 'submit_entry({r}, gen_random_uuid(), ''x'')'), (1, 'remove_entry({los3})'), (1, 'pause_rotation({r})'),
  (1, 'set_rotation_deadline({r}, now() + interval ''1 day'')'), (3, 'leave_group({g})')) x (i, c);
select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.waits_for_round(i, c) from (values (3, 'report_entry({los2}, ''veto'')'), (2, 'skip_drawn({m})'), (1, 'cancel_meal({m})'), (2, 'confirm_meal({m})'),
  (2, 'start_meal({m}, array[{1}])'), (2, 'leave_group({g})'), (1, 'remove_member({2})'), (2, 'delete_my_account()')) x (i, c);
insert into t values ('report', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.waits_for_round(i, c) from (values (1, 'vote_report({report}, true)'), (3, 'withdraw_report({report})')) x (i, c);

-- Zwei Stimmen zugleich: beide zählen (two_votes_at_once)
create function pg_temp.at_once(i int, call_i text, j int, call_j text) returns text language plpgsql as $$
declare v_a text; v_b text;
begin
  perform dblink_exec('a', 'begin');
  perform pg_temp.send('a', i, call_i); v_a := pg_temp.answer('a');
  perform pg_temp.send('b', j, call_j); perform pg_sleep(0.15);
  if dblink_is_busy('b') = 0 then raise exception 'wartet nicht: %', call_j; end if;
  perform dblink_exec('a', 'commit');
  v_b := pg_temp.answer('b');
  return case when v_a ~ '^[0-9a-f-]{36}$' then 'ok' else v_a end || ' ' || case when v_b ~ '^[0-9a-f-]{36}$' then 'ok' else v_b end;
end $$;
do $$ begin
  perform pg_temp.equal(pg_temp.at_once(1, 'vote_report({report}, false)', 4, 'vote_report({report}, true)'), 'open open', 'zwei Stimmen');
  perform pg_temp.equal((select count(*)::int from public.entry_report_votes where report_id = pg_temp.v('report')), 3, 'alle drei gezählt');
end $$;
select pg_temp.act(3, $$withdraw_report(pg_temp.v('report'))$$);
-- Zwei Vetos zugleich: das zweite erfährt von der laufenden Abstimmung (two_reports_at_once)
do $$ begin perform pg_temp.equal(pg_temp.at_once(3, 'report_entry({los2}, ''veto'')', 4, 'report_entry({los2}, ''veto'')'), 'ok vote_running', 'zwei Vetos'); end $$;
-- Zwei Admins losen zugleich aus: genau eine Auslosung, und der zweite erfährt, welche (two_admins_draw_once)
select pg_temp.act(1, $$skip_drawn(pg_temp.v('m'))$$); select pg_temp.act(1, $$set_member_role(pg_temp.mem(3), 'admin')$$);
do $$ declare v_before int := (select count(*) from public.draws); begin
  perform pg_temp.equal(pg_temp.at_once(1, 'draw_rotation({r})', 3, 'draw_rotation({r})'), 'ok already_drawn', 'zwei Auslosungen');
  perform pg_temp.equal((select count(*)::int from public.draws) - v_before, 1, 'nur eine');
  perform pg_temp.refused(3, $c$draw_rotation(pg_temp.v('r'))$c$, 'already_drawn',
    jsonb_build_object('meal_id', (select id from public.meals where rotation_id = pg_temp.v('r') and status = 'planned')));
end $$;
-- Zwei Admins starten zugleich eine Runde
select pg_temp.new_round(3); select pg_temp.act(1, $$set_member_role(pg_temp.mem(3), 'admin')$$);
select pg_temp.lots(1); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.act(1, $$remove_entry(pg_temp.lot(1))$$);
do $$ begin perform pg_temp.equal(pg_temp.at_once(1, 'start_rotation({g})', 3, 'start_rotation({g})'), 'ok round_running', 'zwei neue Runden'); end $$;
-- Die Uhr wartet auf niemanden: Hat gerade jemand die Runde in der Hand, ist sie eine Minute später dran
delete from t where k = 'r'; insert into t select 'r', id from public.rotations where group_id = pg_temp.v('g') and status = 'collecting';
select pg_temp.lots(1); select pg_temp.later('8 days');
do $$ begin
  perform dblink_exec('a', format('begin; do $x$ begin perform 1 from public.rotations where id = %L for update; end $x$', pg_temp.v('r')), false);
  set local lock_timeout = '1s';
  perform pg_temp.tick();
  perform pg_temp.equal((pg_temp.r()).status, 'collecting', 'übersprungen');
  perform dblink_exec('a', 'rollback'); perform pg_temp.tick();
  perform pg_temp.equal((pg_temp.r()).status, 'running', 'eine Minute später');
end $$;
select pg_temp.draw(1); update public.meals set reserved_for = now() + interval '2 hours' where id = pg_temp.v('m');
do $$ begin
  perform dblink_exec('a', format('begin; do $x$ begin perform 1 from public.rotations where id = %L for update; end $x$', pg_temp.v('r')), false);
  perform pg_temp.tick();
  perform pg_temp.equal(pg_temp.sent('feast_day'), null, 'auch das Festmahl wird übersprungen');
  perform dblink_exec('a', 'rollback'); perform pg_temp.tick();
  perform pg_temp.equal(left(pg_temp.sent('feast_day'), 23), '123: Heute ist Festmahl', 'eine Minute später');
end $$;
-- Zwei Admins gehen oder entfernen sich zugleich: Einer bleibt übrig
create function pg_temp.two_admins(with_round boolean) returns void language plpgsql as $$
begin
  perform pg_temp.new_round(3);
  perform pg_temp.act(1, $c$set_member_role(pg_temp.mem(3), 'admin')$c$);
  if not with_round then delete from public.rotations where id = pg_temp.v('r'); end if;
end $$;
create function pg_temp.admins() returns text language sql as $$
  select string_agg(private.member_name(id), ' ') from public.group_members where group_id = pg_temp.v('g') and role = 'admin' $$;
select pg_temp.two_admins(false);
do $$ begin perform pg_temp.at_once(1, 'leave_group({g})', 3, 'leave_group({g})'); perform pg_temp.equal(pg_temp.admins(), 'U2', 'beide gehen, U2 rückt nach'); end $$;
select pg_temp.two_admins(false);
do $$ begin perform pg_temp.at_once(1, 'set_member_role({1}, ''member'')', 3, 'leave_group({g})'); perform pg_temp.equal(pg_temp.admins(), 'U1', 'U1 bleibt es dann doch'); end $$;
select pg_temp.two_admins(false);
do $$ begin perform pg_temp.equal(pg_temp.at_once(1, 'set_member_role({1}, ''member'')', 3, 'set_member_role({3}, ''member'')'), ' last_admin', 'einer muss bleiben'); end $$;
select pg_temp.two_admins(true);
do $$ begin perform pg_temp.equal(pg_temp.at_once(1, 'remove_member({3})', 3, 'remove_member({1})'), ' admins_only', 'wer schon draußen ist, entfernt niemanden mehr'); end $$;
select dblink_disconnect('a'), dblink_disconnect('b');

-- Konto gelöscht, während man ausgelost ist
select pg_temp.new_round(3); select pg_temp.lots(1, 2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, 'delete_my_account()');
do $$ begin perform pg_temp.equal((pg_temp.m()).cancel_reason, 'host_left', 'neu auslosen'); end $$;
select pg_temp.draw(1);
\echo 'ALLE TESTS OK'
