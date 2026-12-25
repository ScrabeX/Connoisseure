-- Jeder Fehler nennt den wahren Grund: von der Gründung bis zum Ende der Runde, an jeder Stelle das, was dort gerade nicht geht.
-- Hier stehen die Schlüssel, die in den anderen Tests nicht vorkommen. Basis: stub_supabase.sql + alle Migrationen.
\ir helpers.sql
insert into t values ('unbekannt', gen_random_uuid());
-- U<i> ruft public.<call> auf und bekommt genau diesen Schlüssel
create function pg_temp.refused(i int, call text, key text, data jsonb default null) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(i);
  perform pg_temp.expect_error('select public.' || call, key, data);
end $$;

-- Konto und Gruppe. U9 hat ein gelöschtes Konto, die Anmeldung auf dem Handy gilt noch.
set role authenticated;
select pg_temp.expect_error($$select public.create_group('Ohne Anmeldung')$$, 'not_signed_in');
select pg_temp.refused(9, $$create_group('Ohne Profil')$$, 'profile_not_found');
select pg_temp.as_user(1);
insert into t values ('g', public.create_group('Grund genug'));
update public.groups set min_participants = 3;
insert into t values ('inv', public.create_invite(pg_temp.v('g')));
select pg_temp.as_user(2); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(3); select public.join_group(pg_temp.s('inv'));
select pg_temp.as_user(4); select public.join_group(pg_temp.s('inv'));
select pg_temp.refused(6, $$leave_group(pg_temp.v('g'))$$, 'not_in_group');
select pg_temp.refused(1, $$remove_member(pg_temp.mem(1))$$, 'leave_instead');
select pg_temp.refused(1, $$set_member_role(pg_temp.mem(2), 'chef')$$, 'invalid_value', '{"field": "role"}');
select pg_temp.refused(1, $$create_invite(pg_temp.v('g'), p_valid_days => 0)$$, 'invite_days_invalid');
select pg_temp.refused(1, $$create_invite(pg_temp.v('g'), p_claims_member => pg_temp.mem(2))$$, 'member_not_claimable');

-- Mitglieder ohne Konto: Zwei Einladungen für denselben Platz, U5 ist schneller. Dass jemand mit Konto als gegangen in der
-- Gruppe steht, gibt es heute nicht mehr (beim Gehen löst sich das Konto), deshalb U6 von Hand.
reset role;
insert into public.group_members (group_id, display_name) values (pg_temp.v('g'), 'Platz 1'), (pg_temp.v('g'), 'Platz 2');
insert into t select display_name, id from public.group_members where display_name like 'Platz%';
insert into public.group_members (group_id, user_id, status, left_at) values (pg_temp.v('g'), pg_temp.u(6), 'left', now());
set role authenticated;
select pg_temp.refused(1, $$set_member_role(pg_temp.v('Platz 1'), 'admin')$$, 'member_without_account');
insert into t select 'c' || i, public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz 1')) from generate_series(1, 2) i;
insert into t values ('c3', public.create_invite(pg_temp.v('g'), p_claims_member => pg_temp.v('Platz 2')));
select pg_temp.as_user(5); select public.join_group(pg_temp.s('c1'));
select pg_temp.refused(6, $$join_group(pg_temp.s('c3'))$$, 'was_member');
reset role; delete from public.group_members where user_id = pg_temp.u(6); set role authenticated;
select pg_temp.refused(6, $$join_group(pg_temp.s('c2'))$$, 'member_already_claimed');

-- Freunde: der eigene Code, und eine Anfrage, die es nicht gibt
select pg_temp.refused(1, $$add_friend_by_code((select friend_code from public.profiles where id = auth.uid()))$$, 'cannot_befriend');
select pg_temp.refused(1, $$answer_friend(pg_temp.u(6), true)$$, 'no_friend_request');

-- Der Topf ist offen. Lose haben U2 (Bella), U3 (Cala) und U4 (Dora), das von U4 nimmt der Admin heraus.
select pg_temp.refused(1, $$start_rotation(pg_temp.v('g'), now() - interval '1 minute')$$, 'deadline_in_past');
insert into t values ('r', public.start_rotation(pg_temp.v('g')));
select pg_temp.refused(1, $$set_rotation_deadline(pg_temp.v('r'), now() + interval '5 minutes')$$, 'deadline_too_soon', '{"minutes": 10}');
select pg_temp.refused(2, $$submit_entry(pg_temp.v('r'), pg_temp.v('unbekannt'), 'x')$$, 'place_not_found');
insert into t values ('Bella', public.upsert_place('Bella')), ('Cala', public.upsert_place('Cala')), ('Dora', public.upsert_place('Dora')), ('Enzo', public.upsert_place('Enzo'));
insert into t values ('los2', public.submit_entry(pg_temp.v('r'), pg_temp.v('Bella'), 'b'));
select pg_temp.as_user(3); insert into t values ('los3', public.submit_entry(pg_temp.v('r'), pg_temp.v('Cala'), 'c'));
select pg_temp.as_user(4); insert into t values ('los4', public.submit_entry(pg_temp.v('r'), pg_temp.v('Dora'), 'd'));
select pg_temp.as_user(1); select public.remove_entry(pg_temp.v('los4'));
select pg_temp.refused(1, $$remove_entry(pg_temp.v('los4'))$$, 'lot_not_in_pot');
select pg_temp.refused(4, $$submit_entry(pg_temp.v('r'), pg_temp.v('Dora'), 'd')$$, 'lot_not_in_pot');
select pg_temp.refused(2, $$poke_member(pg_temp.v('r'), pg_temp.mem(4))$$, 'cannot_nudge');
select pg_temp.refused(2, $$poke_member(pg_temp.v('r'), pg_temp.mem(2))$$, 'cannot_nudge');
select pg_temp.refused(2, $$poke_member(pg_temp.v('unbekannt'), pg_temp.mem(3))$$, 'round_not_found');
select pg_temp.refused(2, $$report_entry(pg_temp.v('unbekannt'), 'veto')$$, 'lot_not_found');
select pg_temp.refused(2, $$report_entry(pg_temp.v('los3'), 'veto')$$, 'report_not_possible');
select pg_temp.refused(2, $$vote_report(pg_temp.v('unbekannt'), true)$$, 'report_not_found');
select pg_temp.refused(2, $$replace_entry(pg_temp.v('los2'), pg_temp.v('Enzo'), 'x')$$, 'nothing_to_replace');
select pg_temp.refused(1, $$set_meal_date(pg_temp.v('r'), now() - interval '1 minute')$$, 'date_in_past');
select pg_temp.refused(2, $$answer_meal_date(pg_temp.v('unbekannt'), true)$$, 'date_not_found');

-- Der Topf ist zu, der Termin steht. Solange niemand mit Los zugesagt hat, gibt es nichts auszulosen.
select pg_temp.as_user(1); select public.close_pot(pg_temp.v('r'));
insert into t values ('d', public.set_meal_date(pg_temp.v('r'), '2099-12-18 18:30+00'));
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'nothing_to_draw');
select pg_temp.as_user(2); select public.answer_meal_date(pg_temp.v('d'), true);
select pg_temp.as_user(1); insert into t values ('m', public.draw_rotation(pg_temp.v('r')));
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'already_drawn');
select pg_temp.refused(3, $$answer_meal_date(pg_temp.v('d'), true)$$, 'date_closed');
select pg_temp.refused(3, $$report_entry(pg_temp.v('los2'), 'keine Lust')$$, 'invalid_value', '{"field": "kind"}');

-- U2 ist ausgelost, der Tisch steht, dann sagt der Admin ab: Ein abgesagtes Festmahl ist weder bestätigt noch vorbei
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('unbekannt'))$$, 'feast_not_found');
select public.confirm_meal(pg_temp.v('m'), '2099-12-18 18:30+00');
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m'))$$, 'table_already_confirmed');
select pg_temp.refused(3, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1)])$$, 'host_only');
select pg_temp.refused(2, $$start_meal(pg_temp.v('m'), array[pg_temp.v('unbekannt')])$$, 'person_not_in_group');
select pg_temp.as_user(1); select public.cancel_meal(pg_temp.v('m'));
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m'))$$, 'feast_cancelled');
select pg_temp.refused(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1)])$$, 'feast_cancelled');
select pg_temp.refused(2, $$skip_drawn(pg_temp.v('m'))$$, 'feast_cancelled');
select pg_temp.refused(2, $$cancel_meal(pg_temp.v('m'))$$, 'feast_cancelled');

-- Neuer Termin, U3 ist ausgelost, aber Cala gibt es nicht mehr. Das gilt sofort, und bis ein neues Restaurant da ist, wird
-- nicht ausgelost.
select pg_temp.as_user(1); insert into t values ('d2', public.set_meal_date(pg_temp.v('r'), '2099-12-20 18:30+00'));
select pg_temp.as_user(3); select public.answer_meal_date(pg_temp.v('d2'), true);
select pg_temp.as_user(1); insert into t values ('m2', public.draw_rotation(pg_temp.v('r')));
select pg_temp.as_user(3); insert into t values ('meldung', public.report_entry(pg_temp.v('los3'), 'closed'));
select pg_temp.refused(2, $$vote_report(pg_temp.v('meldung'), false)$$, 'vote_over');
select pg_temp.refused(3, $$withdraw_report(pg_temp.v('meldung'))$$, 'vote_over');
select pg_temp.refused(1, $$draw_rotation(pg_temp.v('r'))$$, 'replacement_missing');
select pg_temp.refused(3, $$replace_entry(pg_temp.v('los3'), pg_temp.v('Bella'), 'x')$$, 'place_taken');
select pg_temp.as_user(3); select public.replace_entry(pg_temp.v('los3'), pg_temp.v('Enzo'), 'e');

-- Das Festmahl von U2 läuft mit U1, U2 und U3
select pg_temp.as_user(1); insert into t values ('d3', public.set_meal_date(pg_temp.v('r'), '2099-12-22 18:30+00'));
select pg_temp.as_user(2); select public.answer_meal_date(pg_temp.v('d3'), true);
select pg_temp.as_user(1); insert into t values ('m3', public.draw_rotation(pg_temp.v('r')));
select pg_temp.as_user(2); select public.start_meal(pg_temp.v('m3'), array[pg_temp.mem(1), pg_temp.mem(3)]);
select pg_temp.refused(2, $$start_meal(pg_temp.v('m3'), array[pg_temp.mem(1)])$$, 'feast_already_started');
select pg_temp.refused(2, $$confirm_meal(pg_temp.v('m3'))$$, 'feast_already_started');
select pg_temp.refused(2, $$skip_drawn(pg_temp.v('m3'))$$, 'feast_already_started');
select pg_temp.refused(4, $$add_meal_guest(pg_temp.v('m3'), 'Oma')$$, 'not_at_feast');
select pg_temp.refused(2, $$add_meal_guest(pg_temp.v('m3'), ' ')$$, 'guest_name_invalid', '{"max": 40}');

-- Bewertungen und Fotos gehören einer Person, und ein Sonderfestmahl ist kein Festmahl
select pg_temp.as_user(1);
insert into t values ('note', public.rate_meal(pg_temp.v('m3'), 4, 4, 4, 4, 'gut'));
insert into t values ('solo', public.save_solo_rating(pg_temp.v('Dora'), 4, 4, 4, 4, 'allein', p_visited_on => '2026-12-20'));
insert into t values ('foto', public.add_rating_photo(pg_temp.v('note'), pg_temp.u(1) || '/' || pg_temp.s('note') || '/1.jpg'));
select pg_temp.refused(1, $$cancel_meal(pg_temp.v('m3'))$$, 'has_ratings');
select pg_temp.refused(1, $$set_rating_shared(pg_temp.v('solo'), true)$$, 'not_your_feast_rating');
select pg_temp.refused(1, $$delete_solo_rating(pg_temp.v('note'))$$, 'not_your_solo_rating');
select pg_temp.refused(1, $$save_solo_rating(pg_temp.v('Dora'), 4, 4, 4, 4, 'x', p_rating => pg_temp.v('note'))$$, 'not_your_solo_rating');
select pg_temp.refused(1, $$save_solo_rating(pg_temp.v('Dora'), 4, 4, 4, 4, 'ohne Tag')$$, 'invalid_value', '{"field": "visited_on"}');
select pg_temp.refused(1, $$save_solo_rating(pg_temp.v('Dora'), 4, 4, 4, 4, 'für alle', 'public', p_visited_on => '2026-12-20')$$, 'invalid_value', '{"field": "visibility"}');
select pg_temp.refused(2, $$delete_rating_photo(pg_temp.v('foto'))$$, 'not_your_photo');

-- Vorbei: erst das Festmahl, dann die Runde. Gäste haben kein Konto, deshalb U4 von Hand.
select pg_temp.as_user(1); select public.finish_meal(pg_temp.v('m3'));
select pg_temp.refused(1, $$cancel_meal(pg_temp.v('m3'))$$, 'feast_over');
select pg_temp.refused(1, $$confirm_meal(pg_temp.v('m3'))$$, 'feast_already_started');
select pg_temp.refused(1, $$submit_entry(pg_temp.v('r'), pg_temp.v('Bella'), 'nochmal')$$, 'place_taken');
reset role; update public.group_members set role = 'guest' where id = pg_temp.mem(4); set role authenticated;
select pg_temp.refused(4, $$submit_entry(pg_temp.v('r'), pg_temp.v('Dora'), 'x')$$, 'guests_cannot');
select pg_temp.refused(4, $$report_entry(pg_temp.v('los3'), 'veto')$$, 'guests_cannot');
select pg_temp.refused(4, $$vote_report(pg_temp.v('meldung'), true)$$, 'guests_cannot');
select pg_temp.as_user(1); select public.remove_entry(pg_temp.v('los3'));
select pg_temp.refused(2, $$submit_entry(pg_temp.v('r'), pg_temp.v('Dora'), 'x')$$, 'round_over');
select pg_temp.refused(1, $$set_meal_date(pg_temp.v('r'), '2099-12-24 18:30+00')$$, 'round_over');
select pg_temp.refused(1, $$set_rotation_paused(pg_temp.v('r'), true)$$, 'round_over');
reset role;
\echo 'ALLE TESTS OK'
