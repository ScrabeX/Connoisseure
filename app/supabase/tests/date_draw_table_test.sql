-- Schritt 18: Termin, Auslosung, Tisch. Drei ganze Abende (mit Termin, spontan, mit Veto), dazu die Sonderfälle.
\ir round_helpers.sql

create function pg_temp.rate_all(variadic who int[]) returns void language sql as $$
  select pg_temp.act(i, 'rate_meal(pg_temp.v(''m''), 4, 4, 4, 4, ''gut'')') from unnest(who) i $$;
create function pg_temp.keep(p_k text, p_v text) returns void language plpgsql as $$ begin delete from t where k = p_k; insert into t values (p_k, p_v); end $$;
create function pg_temp.pot(i int) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  select string_agg(concat_ws(' ', private.member_name(member_id), coalesce(state, 'nichts'), case when sits_out then 'setzt aus' end,
    case when can_come then 'kann' when not can_come then 'kann nicht' end, 'Tickets ' || tickets_left), ', ' order by private.member_name(member_id))
    into v from public.pot_status(pg_temp.v('r'));
  reset role; return v;
end $$;
grant execute on function private.member_name(uuid) to authenticated;

-- 1. Ein Abend mit Termin. U4 sagt zu spät zu, U5 sagt ab.
select pg_temp.new_round(5, 1, 'planned');
do $$ begin
  perform pg_temp.equal(pg_temp.pot(2), 'Ohne 1 nichts, U1 nichts, U2 nichts Tickets 1, U3 nichts, U4 nichts, U5 nichts', 'noch leer, und Tickets sieht nur die Person selbst');
end $$;
select pg_temp.lots(1, 2, 3, 4);
select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.refused(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days', now() - interval '1 minute')$$, 'answer_by_invalid');
select pg_temp.refused(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days', now() + interval '4 days')$$, 'answer_by_invalid');
insert into t values ('d0', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '9 days')$$));
select pg_temp.act(2, $$answer_meal_date(pg_temp.v('d0'), true)$$);
insert into t values ('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), '2099-12-18 18:30Z')$$));
select pg_temp.refused(2, $$answer_meal_date(pg_temp.v('d0'), true)$$, 'date_closed');
do $$ begin
  perform pg_temp.near((select answer_by from public.meal_dates where id = pg_temp.v('d')), '2099-12-17 19:00Z', 'antworten bis zum Vortag, 20 Uhr dort');
  perform pg_temp.equal((select count(*)::int from public.meal_date_answers where date_id = pg_temp.v('d')), 0, 'neuer Termin, neue Antworten');
end $$;
select pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 hours')$$);
do $$ begin
  perform pg_temp.near((select answer_by from public.meal_dates where rotation_id = pg_temp.v('r') and status = 'open'),
    case when private.local_time(pg_temp.v('g'), private.local_day(pg_temp.v('g'), now() + interval '3 hours') - 1, '20:00') > now()
      then private.local_time(pg_temp.v('g'), private.local_day(pg_temp.v('g'), now() + interval '3 hours') - 1, '20:00') else now() + interval '1 hour' end, 'kurzfristig: zwei Stunden vorher');
end $$;
select pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '1 hour')$$);
do $$ begin perform pg_temp.equal((select answer_by <= starts_at and answer_by > now() from public.meal_dates where rotation_id = pg_temp.v('r') and status = 'open'), true, 'noch kurzfristiger'); end $$;
select pg_temp.keep('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days', now() + interval '1 day')$$));
select pg_temp.act(i, $$answer_meal_date(pg_temp.v('d'), true)$$) from generate_series(1, 3) i;
select pg_temp.act(5, $$answer_meal_date(pg_temp.v('d'), false)$$);
update public.meal_date_answers set answered_at = now() - interval '1 hour';
select pg_temp.act(3, $$answer_meal_date(pg_temp.v('d'), true)$$);  -- nochmal dieselbe Antwort: Es zählt die erste
do $$ begin perform pg_temp.near((select answered_at from public.meal_date_answers where date_id = pg_temp.v('d') and member_id = pg_temp.mem(3)), now() - interval '1 hour', 'bleibt'); end $$;
select pg_temp.act(3, $$answer_meal_date(pg_temp.v('d'), false)$$); delete from public.notifications;
update public.meal_dates set answer_by = now() - interval '1 minute' where id = pg_temp.v('d');
select pg_temp.act(3, $$answer_meal_date(pg_temp.v('d'), true)$$);  -- doch noch, aber zu spät
select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), true)$$);
do $$ begin
  perform pg_temp.equal(pg_temp.pot(4), 'Ohne 1 nichts, U1 pot kann, U2 pot kann, U3 pot kann nicht, U4 pot kann nicht Tickets 1, U5 nichts kann nicht', 'im Spiel ist nur, wer rechtzeitig zugesagt hat');
  perform pg_temp.equal((select count(*)::int from public.notifications), 0, 'vor der Auslosung gibt es dazu keine Nachricht');
end $$;
update public.rotation_entries set sits_out_next = true where id in (pg_temp.lot(1), pg_temp.lot(2));
select pg_temp.keep('m', pg_temp.act(1, $$draw_rotation(pg_temp.v('r'))$$));
do $$ begin perform pg_temp.equal((select private.member_name(host_member_id) in ('U1', 'U2') from public.meals where id = pg_temp.v('m')), true, 'lieber wer aussetzt als wer zu spät ist'); end $$;
select pg_temp.act(1, $$skip_drawn(pg_temp.v('m'))$$);
update public.meal_date_answers set available = true, answered_at = now() - interval '1 hour' where date_id = pg_temp.v('d') and member_id in (pg_temp.mem(1), pg_temp.mem(2));
select pg_temp.draw(2);
-- Nach der Auslosung: U4 kommt doch nicht, U5 doch. Die ausgeloste Person erfährt es und kann selbst nicht einfach absagen.
select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), false)$$);
select pg_temp.act(5, $$answer_meal_date(pg_temp.v('d'), true)$$); select pg_temp.act(5, $$answer_meal_date(pg_temp.v('d'), true)$$);
do $$ begin perform pg_temp.equal(regexp_replace(pg_temp.sent('date_answer'), ', \w\w\., [^\n]*', '', 'g'), E'2: U4 kann nicht / Ort 2\n2: U5 ist dabei / Ort 2', 'nur U2, nur Änderungen'); end $$;
select pg_temp.refused(2, $$answer_meal_date(pg_temp.v('d'), false)$$, 'you_are_drawn');
-- Der Tisch: Ohne Zeit bleibt der Termin, mit Termin ändert sich höchstens die Uhrzeit
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m'), now() + interval '6 days')$$, 'day_is_fixed');
select pg_temp.refused(3, $$confirm_meal(pg_temp.v('m'))$$, 'host_or_admin_only');
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'))$$);
do $$ begin
  perform pg_temp.near((pg_temp.m()).reserved_for, now() + interval '3 days', 'confirm_without_time_keeps_date');
  perform pg_temp.equal(pg_temp.sent('table_confirmed'), '1345: Der Tisch steht / Ort 2, ' || private.when_text((pg_temp.m()).reserved_for, 'Europe/Berlin', 'de') || '.', 'alle anderen');
end $$;
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'))$$);  -- zweimal getippt
do $$ begin perform pg_temp.equal(pg_temp.sent('table_confirmed'), null, 'nichts Neues'); end $$;
select pg_temp.keep('zeit', private.local_time(pg_temp.v('g'), private.local_day(pg_temp.v('g'), now() + interval '3 days'), '21:15')::text);
select pg_temp.act(1, $$confirm_meal(pg_temp.v('m'), pg_temp.s('zeit')::timestamptz)$$);
do $$ begin
  perform pg_temp.near((pg_temp.m()).reserved_for, pg_temp.s('zeit')::timestamptz, 'neue Uhrzeit');
  perform pg_temp.equal(pg_temp.sent('table_confirmed'), '2345: Neue Uhrzeit für Ort 2 / Euer Tisch ist jetzt für ' || private.when_text(pg_temp.s('zeit')::timestamptz, 'Europe/Berlin', 'de') || ' reserviert.', 'time_change_notifies_all: auch die ausgeloste Person');
end $$;
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(5)])$$);
select pg_temp.refused(5, $$answer_meal_date(pg_temp.v('d'), false)$$, 'date_closed');
select pg_temp.rate_all(1, 2, 5);
do $$ begin perform pg_temp.equal((pg_temp.m()).status || (pg_temp.r()).status, 'completedrunning', 'Abend 1 vorbei, drei Lose noch im Topf'); end $$;
do $$ begin perform pg_temp.equal(pg_temp.pot(1), 'Ohne 1 nichts, U1 pot Tickets 1, U2 done, U3 pot, U4 pot, U5 nichts', 'die alten Antworten zählen nicht mehr'); end $$;

-- 2. Spontan: erst auslosen, dann sucht die ausgeloste Person einen Abend (spontaneous_evening_start_to_end)
select pg_temp.new_round(4); select pg_temp.lots(1, 2, 3); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(3);
do $$ begin perform pg_temp.equal((pg_temp.m()).number || ' ' || coalesce((pg_temp.m()).reserved_for::text, 'ohne Zeit'), '1 ohne Zeit', 'Festmahl 1'); end $$;
select pg_temp.refused(3, $$confirm_meal(pg_temp.v('m'))$$, 'time_missing');
select pg_temp.refused(3, $$confirm_meal(pg_temp.v('m'), now() - interval '1 minute')$$, 'date_in_past');
select pg_temp.act(3, $$confirm_meal(pg_temp.v('m'), '2099-12-18 18:30Z')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('table_confirmed'), '124: Der Tisch steht / Ort 3, Fr., 18. Dez., 19:30. Bist du dabei?', 'gleich mit Frage');
  perform pg_temp.equal(pg_temp.sent('date_set'), null, 'eine Nachricht reicht');
  perform pg_temp.equal((select status || (starts_at = '2099-12-18 18:30Z') || (created_by = pg_temp.mem(3)) from public.meal_dates where meal_id = pg_temp.v('m')), 'drawntruetrue', 'der Termin gehört zum Festmahl');
  perform pg_temp.equal((select string_agg(private.member_name(member_id) || available, ' ') from public.meal_date_answers a join public.meal_dates d on d.id = a.date_id where d.meal_id = pg_temp.v('m')), 'U3true', 'wer den Tisch macht, kommt');
end $$;
select pg_temp.keep('d', id::text) from public.meal_dates where meal_id = pg_temp.v('m');
select pg_temp.act(1, $$answer_meal_date(pg_temp.v('d'), true)$$); select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), false)$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('date_answer'), E'3: U1 ist dabei / Ort 3, Fr., 18. Dez., 19:30.\n3: U4 kann nicht / Ort 3, Fr., 18. Dez., 19:30.', 'zusagen wie mit Termin'); end $$;
select pg_temp.act(3, $$confirm_meal(pg_temp.v('m'), '2099-12-18 19:00Z')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('table_confirmed'), '124: Neue Uhrzeit für Ort 3 / Euer Tisch ist jetzt für Fr., 18. Dez., 20:00 reserviert.', 'nur später');
  perform pg_temp.equal((select count(*)::int from public.meal_date_answers where date_id = pg_temp.v('d')), 3, 'Antworten bleiben');
end $$;
select pg_temp.act(3, $$confirm_meal(pg_temp.v('m'), '2099-12-19 19:00Z')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('table_confirmed'), '124: Der Tisch steht / Ort 3, Sa., 19. Dez., 20:00. Bist du dabei?', 'anderer Tag');
  perform pg_temp.equal((select string_agg(status || (select count(*) from public.meal_date_answers where date_id = d.id), ' ' order by starts_at) from public.meal_dates d where rotation_id = pg_temp.v('r')), 'cancelled3 drawn1', 'alle Antworten beginnen von vorn');
end $$;
select pg_temp.refused(1, $$answer_meal_date(pg_temp.v('d'), true)$$, 'date_closed');
select pg_temp.act(1, $$answer_meal_date((select id from public.meal_dates where meal_id = pg_temp.v('m') and status = 'drawn'), true)$$);
select pg_temp.act(3, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1)])$$); select pg_temp.rate_all(1, 3);

-- Die Nummer zählt abgesagte nicht mit (numbers_skip_cancelled): 1, 2 abgesagt, 2, 3. Grund und Runde bleiben am Festmahl.
select pg_temp.draw(1);
select pg_temp.act(1, $$report_entry(pg_temp.lot(1), 'no_table')$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).number || (pg_temp.m()).status || (pg_temp.m()).cancel_reason || ((pg_temp.m()).rotation_id = pg_temp.v('r')), '2cancelledno_tabletrue', 'cancel_keeps_reason_and_round');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '234: Ort 1 fällt aus / Dort ist kein Tisch frei. Es wird neu ausgelost.', 'alle anderen');
  perform pg_temp.equal(pg_temp.pot(4), 'U1 pot setzt aus, U2 pot, U3 done, U4 nichts Tickets 1', 'no_table_redraws_and_sits_out_once');
end $$;
select pg_temp.keep('m', pg_temp.act(1, $$draw_rotation(pg_temp.v('r'))$$));
do $$ begin perform pg_temp.equal((pg_temp.m()).number || private.member_name((pg_temp.m()).host_member_id), '2U2', 'U1 setzt aus'); end $$;
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1)])$$); select pg_temp.rate_all(1, 2);
select pg_temp.keep('m', pg_temp.act(1, $$draw_rotation(pg_temp.v('r'))$$));
do $$ begin perform pg_temp.equal((pg_temp.m()).number || private.member_name((pg_temp.m()).host_member_id), '3U1', 'und ist danach wieder dabei'); end $$;

-- 3. Mit Veto: Festmahl, Termin und ausgeloste Person bleiben, nur das Restaurant wechselt (veto_keeps_host_date_and_meal)
select pg_temp.new_round(5, 0, 'planned'); select pg_temp.lots(1, 2, 5); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.keep('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days')$$));
select pg_temp.act(i, $$answer_meal_date(pg_temp.v('d'), true)$$) from generate_series(1, 4) i;
select pg_temp.draw(2); select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'))$$);
insert into t values ('veto', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.act(4, $$vote_report(pg_temp.v('veto'), true)$$); delete from public.notifications;
select pg_temp.act(1, $$vote_report(pg_temp.v('veto'), true)$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('vote_result'), '2345: Veto angenommen / U2 sucht statt Ort 2 ein neues Restaurant aus.', 'mit Ergebnis');
  perform pg_temp.equal((pg_temp.m()).status || ((pg_temp.m()).confirmed_at is null) || ((pg_temp.m()).host_member_id = pg_temp.mem(2)), 'plannedtruetrue', 'dasselbe Festmahl, der Tisch ist wieder offen');
  perform pg_temp.near((pg_temp.m()).reserved_for, now() + interval '3 days', 'derselbe Termin');
  perform pg_temp.equal(pg_temp.pot(3), 'U1 pot kann, U2 replace kann, U3 nichts kann Tickets 1, U4 nichts kann, U5 pot', 'das Los wartet');
  perform pg_temp.equal((select count(*)::int from public.notifications), 0, 'sonst keine Nachricht');
end $$;
-- Bis der Ersatz da ist, geht es nicht weiter
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'replacement_missing');
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m'))$$, 'replacement_missing');
select pg_temp.refused(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1)])$$, 'replacement_missing');
select pg_temp.refused(4, $$report_entry(pg_temp.lot(2), 'veto')$$, 'replacement_missing');
select pg_temp.refused(2, $$submit_entry(pg_temp.v('r'), pg_temp.v('p3'), 'x')$$, 'lot_not_in_pot');
select pg_temp.refused(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p5'), 'x')$$, 'place_taken');
select pg_temp.refused(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p2'), 'Doch dasselbe')$$, 'same_place');
insert into private.attempts (user_id, kind) select pg_temp.u(2), 'lot' from generate_series(1, 19);
select pg_temp.refused(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p3'), 'x')$$, 'too_many_lots');  -- sonst lässt sich der Topf durchprobieren
delete from private.attempts;
update public.meals set reserved_for = now() + interval '2 hours' where id = pg_temp.v('m'); select pg_temp.tick();
do $$ begin perform pg_temp.equal(pg_temp.sent('feast_day'), null, 'kein Hinweis auf ein Restaurant, das es nicht wird'); end $$;
select pg_temp.act(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p3'), 'Dann das')$$);
do $$ begin
  perform pg_temp.equal((select name from private.places where id = (pg_temp.m()).place_id) || (pg_temp.m()).status, 'Ort 3planned', 'am selben Festmahl getauscht');
  perform pg_temp.equal((select state || note from public.rotation_entries where id = pg_temp.lot(2)), 'drawnDann das', 'bleibt dran');
  perform pg_temp.equal(pg_temp.sent('place_replaced'), '1345: Neues Restaurant: Ort 3 / U2 hat Ersatz gefunden. Der Tisch fehlt noch.', 'alle anderen');
end $$;
select pg_temp.tick();
do $$ begin perform pg_temp.equal(left(pg_temp.sent('feast_day'), 35), '12345: Heute ist Festmahl / Ort 3, ', 'jetzt schon'); end $$;
-- „Gibt es nicht mehr“ gilt sofort, sonst ist alles wie nach dem Veto
select pg_temp.act(2, $$report_entry(pg_temp.lot(2), 'closed')$$);
do $$ begin
  perform pg_temp.equal(pg_temp.sent('place_closed'), '1345: Ort 3 gibt es nicht mehr / U2 sucht ein neues Restaurant aus.', 'alle anderen');
  perform pg_temp.equal(pg_temp.sent('vote_result'), null, 'keine Abstimmung');
  perform pg_temp.equal((pg_temp.m()).status, 'planned', 'das Festmahl bleibt');
end $$;
select pg_temp.act(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p4'), 'Oder das')$$);
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'))$$);
-- Andere Uhrzeit am selben Tag: Der Hinweis zum Tag war schon da und kommt nicht nochmal
update public.meals set day_reminder_sent = true, reserved_for = private.local_time(pg_temp.v('g'), private.local_day(pg_temp.v('g')) + 1, '18:00') where id = pg_temp.v('m');
select pg_temp.act(2, format('confirm_meal(pg_temp.v(''m''), %L)', (pg_temp.m()).reserved_for + interval '1 hour'));
do $$ begin perform pg_temp.equal((pg_temp.m()).day_reminder_sent, true, 'nur einmal'); end $$;
-- Noch ein Veto, diesmal ohne Mehrheit
delete from t where k = 'veto'; insert into t values ('veto', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$)); delete from public.notifications;
select pg_temp.act(i, $$vote_report(pg_temp.v('veto'), false)$$) from unnest(array[1, 2, 5]) i;
do $$ begin
  perform pg_temp.equal(pg_temp.sent('vote_result'), '1234: Veto abgelehnt / Es bleibt bei Ort 4.', 'mit Ergebnis');
  perform pg_temp.equal((pg_temp.m()).status, 'confirmed', 'der Tisch steht noch');
end $$;
-- Und eins, bei dem zu wenige abstimmen
delete from t where k = 'veto'; insert into t values ('veto', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$)); delete from public.notifications;
select private.expire_reports();
update public.entry_reports set created_at = now() - interval '25 hours' where id = pg_temp.v('veto');
select set_config('request.jwt.claim.sub', '', false); select private.expire_reports(); select private.expire_reports();
do $$ begin perform pg_temp.equal(pg_temp.sent('vote_result'), '12345: Veto abgelaufen / Es kam keine Mehrheit zusammen. Es bleibt bei Ort 4.', 'einmal'); end $$;
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3), pg_temp.mem(4)])$$); select pg_temp.rate_all(1, 2, 3, 4);
do $$ begin perform pg_temp.equal((pg_temp.m()).status, 'completed', 'Abend 3 vorbei'); end $$;

-- Der Ersatz kommt erst, als der Termin schon vorbei ist: Dann darf es ein neuer Tag sein, und alle antworten neu
select pg_temp.new_round(3, 0, 'planned'); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.keep('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '1 day')$$)); select pg_temp.act(2, $$answer_meal_date(pg_temp.v('d'), true)$$);
select pg_temp.draw(2); select pg_temp.act(2, $$report_entry(pg_temp.lot(2), 'closed')$$); select pg_temp.later('2 days');
select pg_temp.act(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p3'), 'Spät gefunden')$$);
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m'))$$, 'date_in_past');
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'), now() + interval '5 days')$$);
do $$ begin perform pg_temp.equal((select count(*)::int from public.meal_dates where meal_id = pg_temp.v('m') and status = 'drawn'), 1, 'ein neuer Termin'); end $$;
-- Ein Admin entfernt die Person, deren Stimme noch fehlte: Das Ergebnis sieht der Admin auch, denn abgestimmt hat er nicht
select pg_temp.new_round(5); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
delete from t where k = 'veto'; insert into t values ('veto', pg_temp.act(3, $$report_entry(pg_temp.lot(2), 'veto')$$));
select pg_temp.act(4, $$vote_report(pg_temp.v('veto'), false)$$); select pg_temp.act(2, $$vote_report(pg_temp.v('veto'), false)$$); delete from public.notifications;
select pg_temp.act(1, $$remove_member(pg_temp.mem(5))$$);
do $$ begin perform pg_temp.equal(pg_temp.sent('vote_result'), '1234: Veto abgelehnt / Es bleibt bei Ort 2.', 'zwei von vier dagegen'); end $$;

-- 4. Der Ersatz kommt nicht (missing_replacement_can_be_redrawn): Ein Admin nimmt das Los raus, der Termin bleibt
select pg_temp.new_round(3, 0, 'planned'); select pg_temp.lots(1, 2, 3); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$);
select pg_temp.keep('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '3 days')$$));
select pg_temp.act(i, $$answer_meal_date(pg_temp.v('d'), true)$$) from generate_series(1, 3) i;
select pg_temp.draw(2); select pg_temp.act(2, $$report_entry(pg_temp.lot(2), 'closed')$$); delete from public.notifications;
select pg_temp.refused(3, $$remove_entry(pg_temp.lot(2))$$, 'admins_only');
select pg_temp.act(1, $$remove_entry(pg_temp.lot(2))$$);
do $$ begin
  perform pg_temp.equal((pg_temp.m()).status || (pg_temp.m()).cancel_reason, 'cancelledno_replacement', 'Grund');
  perform pg_temp.equal(pg_temp.sent('meal_cancelled'), '23: Ort 2 fällt aus / Es kam kein neues Restaurant. Es wird neu ausgelost.', 'eine Nachricht, auch an U2');
  perform pg_temp.equal((select count(*)::int from public.notifications), 0, 'und keine zweite');
  perform pg_temp.equal((select status from public.meal_dates where id = pg_temp.v('d')), 'open', 'der Termin gilt weiter');
end $$;
-- Kann die Person selbst nicht, während der Ersatz fehlt, kommt das alte Restaurant nicht zurück in den Topf
select pg_temp.draw(3); select pg_temp.act(3, $$report_entry(pg_temp.lot(3), 'closed')$$); select pg_temp.act(3, $$skip_drawn(pg_temp.v('m'))$$);
do $$ begin perform pg_temp.equal((select state from public.rotation_entries where id = pg_temp.lot(3)), 'dropped', 'Los raus'); end $$;
select pg_temp.draw(1);
\echo 'ALLE TESTS OK'
