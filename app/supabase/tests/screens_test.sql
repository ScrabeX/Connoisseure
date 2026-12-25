-- Schritt 25: ein Aufruf pro Bildschirm. Basis: stub_supabase.sql + alle Migrationen.
\ir round_helpers.sql
create function pg_temp.home(i int) returns jsonb language sql as $$ select pg_temp.act(i, $c$group_home(pg_temp.v('g'))$c$)::jsonb $$;
-- Der Ordner ist das Festmahl
create function pg_temp.photo(i int, meal text) returns void language sql as $$
  select pg_temp.with_files(i, format('add_meal_photo(%L, %L, %L)', pg_temp.v(meal), 'meals/' || pg_temp.s(meal) || '/' || pg_temp.u(i) || '.jpg', 'meals/' || pg_temp.s(meal) || '/' || pg_temp.u(i) || '_t.jpg')) $$;
create function pg_temp.page(i int, call text) returns jsonb language sql as $$ select pg_temp.act(i, call)::jsonb $$;
-- Startseite und Gruppenliste sagen dasselbe: in welcher Lage die Gruppe ist und was U<i> zu tun hat
create function pg_temp.phase(i int, p_phase text, p_part text, what text) returns void language plpgsql as $$
declare
  v_home jsonb := pg_temp.home(i);
  v_list record;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  select * into v_list from public.my_groups() where group_id = pg_temp.v('g');
  reset role;
  perform pg_temp.equal(concat_ws(' ', v_home ->> 'phase', v_home ->> 'my_part'), concat_ws(' ', p_phase, p_part), what || ', Startseite');
  perform pg_temp.equal(concat_ws(' ', v_list.phase, v_list.my_part), concat_ws(' ', p_phase, p_part), what || ', Gruppenliste');
  perform pg_temp.equal((v_home ->> 'due_at')::timestamptz, v_list.due_at, what || ', Frist');
end $$;

-- home_phase_for_each_state: alle zwölf Lagen, mit Termin
select pg_temp.new_round(4, 0, 'planned');
delete from public.rotations where id = pg_temp.v('r');
select pg_temp.phase(1, 'new', null, 'noch keine Runde');
do $$
declare v jsonb := pg_temp.home(2);
begin
  perform pg_temp.equal(v -> 'round', 'null'::jsonb, 'keine Runde');
  perform pg_temp.equal(jsonb_array_length(v -> 'members'), 4, 'alle Mitglieder');
  perform pg_temp.equal(v -> 'me' ->> 'role', 'member', 'meine Rolle');
end $$;
update t set v = pg_temp.act(1, $$start_rotation(pg_temp.v('g'))$$) where k = 'r';
select pg_temp.phase(2, 'collecting', 'lot_missing', 'Topf offen');
select pg_temp.lots(1, 2, 3);
select pg_temp.phase(2, 'collecting', 'lot_in', 'Los drin');
do $$
declare v jsonb := pg_temp.home(2);
begin
  perform pg_temp.near((v ->> 'due_at')::timestamptz, (pg_temp.r()).submit_until, 'Frist des Topfs');
  perform pg_temp.equal(v -> 'round' -> 'my_lot' -> 'place' ->> 'name', 'Ort 2', 'mein Los');
  perform pg_temp.equal(v -> 'round' ->> 'tickets_left', '1', 'meine Tickets');
  perform pg_temp.equal((select string_agg(m ->> 'name', ' ' order by m ->> 'name') from jsonb_array_elements(v -> 'members') m where m ->> 'lot' is null), 'U4', 'wer fehlt');
  -- home_hides_sealed_lots: Vom Los der anderen steht da nur, dass es drin ist
  assert v::text !~ 'Ort [13]' and position(pg_temp.s('p1') in v::text) = 0 and position(pg_temp.s('p3') in v::text) = 0, 'fremdes Los verraten';
end $$;
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'))$$);
select pg_temp.phase(2, 'paused', null, 'Pause');
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$);
-- Frist vorbei, die Uhr hat noch nicht getickt: Der Countdown steht auf null, also ist der Topf zu
select pg_temp.later((select submit_until - now() + interval '1 second' from public.rotations where id = pg_temp.v('r')));
select pg_temp.phase(2, 'date_needed', 'lot_in', 'Frist eben vorbei');
select pg_temp.tick();
select pg_temp.phase(1, 'date_needed', 'lot_in', 'Topf zu');
select pg_temp.phase(4, 'date_needed', 'lot_missing', 'Topf zu, ohne Los');
insert into t values ('d', pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '5 days')$$));
select pg_temp.phase(2, 'date_vote', 'answer_date', 'Abstimmung');
select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), true)$$);
select pg_temp.phase(4, 'date_vote', 'lot_missing', 'geantwortet');
do $$
declare v jsonb := pg_temp.home(1);
begin
  perform pg_temp.near((v ->> 'due_at')::timestamptz, (select answer_by from public.meal_dates where id = pg_temp.v('d')), 'Frist der Antworten');
  perform pg_temp.equal(v -> 'date' -> 'set_by' ->> 'name', 'U1', 'wer den Termin festgelegt hat');
  perform pg_temp.equal(v -> 'date' -> 'moved_from', 'null'::jsonb, 'nicht verschoben');
  perform pg_temp.equal((select string_agg(m ->> 'name', ' ') from jsonb_array_elements(v -> 'members') m where (m ->> 'answer')::boolean), 'U4', 'wer dabei ist');
end $$;
-- Verschoben: Die Antworten zählen neu, der alte Termin steht dabei
update t set v = pg_temp.act(1, $$set_meal_date(pg_temp.v('r'), now() + interval '6 days')$$) where k = 'd';
do $$
declare v jsonb := pg_temp.home(4);
begin
  perform pg_temp.near((v -> 'date' ->> 'moved_from')::timestamptz, now() + interval '5 days', 'verschoben');
  perform pg_temp.equal(v ->> 'my_part', 'answer_date', 'noch mal gefragt');
end $$;
select pg_temp.act(i, 'answer_meal_date(pg_temp.v(''d''), false)') from generate_series(1, 3) i;
select pg_temp.act(4, $$answer_meal_date(pg_temp.v('d'), true)$$);
select pg_temp.phase(1, 'date_needed', 'lot_in', 'alle Lose können nicht');
select pg_temp.act(2, $$answer_meal_date(pg_temp.v('d'), true)$$), pg_temp.act(3, $$answer_meal_date(pg_temp.v('d'), true)$$);
select pg_temp.phase(1, 'ready', 'lot_in', 'alle haben geantwortet');
-- Auch ohne alle Antworten, sobald die Frist vorbei ist
delete from public.meal_date_answers where member_id = pg_temp.mem(1);
select pg_temp.phase(2, 'date_vote', 'lot_in', 'eine Antwort fehlt');
update public.meal_date_answers set answered_at = answered_at - interval '1 hour' where date_id = pg_temp.v('d');
update public.meal_dates set answer_by = now() - interval '1 minute' where id = pg_temp.v('d');
select pg_temp.phase(1, 'ready', 'lot_in', 'Antwortfrist vorbei');

-- Ausgelost: U2. Danach Veto mit Mehrheit, Ersatz, Tisch, der Tag selbst
select pg_temp.draw(2);
select pg_temp.phase(2, 'drawn', 'my_turn', 'ausgelost');
select pg_temp.phase(1, 'drawn', null, 'jemand anderes ist dran');
do $$
declare v jsonb := pg_temp.home(1);
begin
  perform pg_temp.equal(concat_ws('|', v -> 'meal' -> 'host' ->> 'name', v -> 'meal' -> 'place' ->> 'name', v -> 'meal' ->> 'plea', v -> 'meal' ->> 'number'), 'U2|Ort 2|Los|1', 'das ausgeloste Los');
  perform pg_temp.near((v ->> 'due_at')::timestamptz, (pg_temp.m()).reserved_for, 'wann gegessen wird');
  assert v::text !~ 'Ort 3', 'fremdes Los verraten';
end $$;
insert into t values ('veto', pg_temp.act(1, $$report_entry(pg_temp.lot(2), 'veto')$$));
do $$
declare v jsonb := pg_temp.home(3) -> 'vote';
begin
  perform pg_temp.equal(concat_ws('|', v ->> 'id', v ->> 'kind', v -> 'by' ->> 'name', v ->> 'yes', v ->> 'no', v ->> 'needed', v ->> 'my_vote'), pg_temp.s('veto') || '|veto|U1|1|0|3', 'offene Abstimmung');
  perform pg_temp.near((v ->> 'ends_at')::timestamptz, now() + interval '24 hours', 'Ende der Abstimmung');
end $$;
select pg_temp.act(3, $$vote_report(pg_temp.v('veto'), true)$$), pg_temp.act(4, $$vote_report(pg_temp.v('veto'), true)$$);
select pg_temp.phase(2, 'replace', 'my_turn', 'Ersatz nötig');
do $$ begin perform pg_temp.equal(pg_temp.home(3) -> 'vote', 'null'::jsonb, 'Abstimmung vorbei'); end $$;
select pg_temp.act(2, $$replace_entry(pg_temp.lot(2), pg_temp.v('p5'), 'Ersatz')$$);
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'))$$);
select pg_temp.phase(2, 'table', 'my_turn', 'Tisch steht');
select pg_temp.act(1, $$pause_rotation(pg_temp.v('r'))$$);
select pg_temp.phase(3, 'table', null, 'Pause hält ein ausgelostes Festmahl nicht auf');
do $$ begin assert (pg_temp.home(3) -> 'round' ->> 'paused_at') is not null, 'die Pause steht trotzdem da'; end $$;
select pg_temp.act(1, $$resume_rotation(pg_temp.v('r'))$$);
select pg_temp.later((select reserved_for - now() - interval '1 second' from public.meals where id = pg_temp.v('m')));
select pg_temp.phase(3, 'feast_day', null, 'heute');
select pg_temp.phase(2, 'feast_day', 'my_turn', 'heute, ausgelost');

-- Es läuft: Bewerten, Zwischenstand erst nach der eigenen Bewertung
select pg_temp.act(2, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(2), pg_temp.mem(3)], array['Oma'])$$);
select pg_temp.phase(1, 'running', 'rate', 'Festmahl läuft');
select pg_temp.phase(4, 'running', null, 'Festmahl läuft ohne mich');
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'Von U1')$$);
select pg_temp.phase(1, 'running', 'rated', 'bewertet');
do $$
declare
  v jsonb := pg_temp.home(1) -> 'meal';
  w jsonb := pg_temp.home(2) -> 'meal';
begin
  perform pg_temp.equal(v ->> 'score', '4.00', 'Zwischenstand nach der eigenen Bewertung');
  perform pg_temp.equal(w ->> 'score', null::text, 'vorher nicht');
  perform pg_temp.equal((select string_agg(p ->> 'name', ' ' order by p ->> 'name') from jsonb_array_elements(w -> 'people') p where not (p ->> 'rated')::boolean), 'Oma U2 U3', 'wer noch fehlt');
  perform pg_temp.equal((select string_agg(p ->> 'name', ' ') from jsonb_array_elements(w -> 'people') p where (p ->> 'guest')::boolean), 'Oma', 'Gäste');
  w := pg_temp.page(2, $c$meal_page(pg_temp.v('m'))$c$);
  perform pg_temp.equal(concat_ws('|', w ->> 'score', jsonb_array_length(w -> 'reviews'), w ->> 'status'), '0|running', 'Festmahl vor der eigenen Bewertung');
  assert w::text !~ 'Von U1', 'Kommentar verraten';
  w := pg_temp.page(1, $c$meal_page(pg_temp.v('m'))$c$);
  perform pg_temp.equal(concat_ws('|', w ->> 'score', w -> 'my_rating' ->> 'comment'), '4.00|Von U1', 'danach');
end $$;
select pg_temp.act(2, $$rate_meal(pg_temp.v('m'), 5, 5, 5, 5, 'Das Beste')$$), pg_temp.act(3, $$rate_meal(pg_temp.v('m'), 3, 3, 3, 3, 'Na ja')$$);
select pg_temp.act(1, $$finish_meal(pg_temp.v('m'))$$);
select pg_temp.phase(1, 'date_needed', 'lot_in', 'nächstes Festmahl');
do $$
declare v jsonb := pg_temp.home(4);
begin
  perform pg_temp.equal(v -> 'meal', 'null'::jsonb, 'kein offenes Festmahl');
  perform pg_temp.equal(concat_ws('|', v -> 'last_meal' -> 'place' ->> 'name', v -> 'last_meal' ->> 'score', v -> 'last_meal' -> 'host' ->> 'name', v -> 'last_meal' -> 'quote' ->> 'text', v -> 'last_meal' -> 'quote' ->> 'by', v -> 'last_meal' ->> 'round'),
    'Ort 5|4.00|U2|Das Beste|U2|1', 'letztes Festmahl');
  perform pg_temp.equal(v -> 'round' -> 'meals' -> 0 ->> 'meal_id', pg_temp.s('m'), 'schon ausgelost in dieser Runde');
  perform pg_temp.equal(v -> 'round' ->> 'leading', pg_temp.s('m'), 'führt die Runde an');
end $$;

-- Abgesagt: mit Grund, bis das Nächste ausgelost ist. Ohne Termin ist nach dem Topf sofort alles bereit.
update public.groups set scheduling = 'spontaneous' where id = pg_temp.v('g');
select pg_temp.phase(3, 'ready', 'lot_in', 'spontan');
select pg_temp.draw(3);
select pg_temp.phase(3, 'drawn', 'my_turn', 'spontan ausgelost');
select pg_temp.act(3, $$skip_drawn(pg_temp.v('m'))$$);
do $$
declare v jsonb := pg_temp.home(1);
begin
  perform pg_temp.equal(concat_ws('|', v ->> 'phase', v -> 'last_cancel' -> 'host' ->> 'name', v -> 'last_cancel' -> 'by' ->> 'name', v -> 'last_cancel' ->> 'reason', v -> 'last_cancel' -> 'place' ->> 'name'),
    'ready|U3|U3|' || (pg_temp.m()).cancel_reason || '|Ort 3', 'abgesagt');
end $$;
select pg_temp.draw(3);
do $$ begin perform pg_temp.equal(pg_temp.home(1) -> 'last_cancel', 'null'::jsonb, 'neu ausgelost'); end $$;
select pg_temp.act(3, $$confirm_meal(pg_temp.v('m'), now() + interval '1 day')$$);
select pg_temp.act(3, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3)])$$);
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 2, 2, 2, 2, 'Kalt')$$), pg_temp.act(3, $$rate_meal(pg_temp.v('m'), 3, 3, 3, 3, 'Geht')$$);
insert into t values ('m2', pg_temp.s('m'));
select pg_temp.draw(1);
select pg_temp.act(1, $$confirm_meal(pg_temp.v('m'), now() + interval '1 day')$$);
select pg_temp.act(1, $$start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3), pg_temp.mem(4)])$$);
select pg_temp.photo(1, 'm');
select pg_temp.act(4, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'Prima')$$), pg_temp.act(3, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'Gut')$$), pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'Schön')$$);
select pg_temp.phase(1, 'round_done', null, 'Runde durch');

-- awards_match_hand_count: Festmahle 4,00 (U1 4, U2 5, U3 3), 2,50 (U1 2, U3 3) und 4,00 (alle 4). Schnitte: U1 3,33, U2 5, U3 3,33, U4 4.
do $$
declare
  v jsonb := pg_temp.page(4, $c$round_page(pg_temp.v('r'))$c$);
  a jsonb := v -> 'awards';
begin
  perform pg_temp.equal(concat_ws('|', v ->> 'number', v ->> 'status', jsonb_array_length(v -> 'meals'), v ->> 'average'), '1|finished|3|3.50', 'Runde');
  perform pg_temp.equal((select string_agg(m ->> 'number' || ' ' || (m ->> 'score'), ', ' order by o) from jsonb_array_elements(v -> 'meals') with ordinality x (m, o)), '1 4.00, 2 2.50, 3 4.00', 'der Reihe nach');
  perform pg_temp.equal((select string_agg(m ->> 'number', ' ' order by m ->> 'number') from jsonb_array_elements(v -> 'meals') m where a -> 'best' ? (m ->> 'meal_id')), '1 3', 'Bestes Festmahl, Gleichstand');
  perform pg_temp.equal(a -> 'worst', jsonb_build_array(pg_temp.s('m2')), 'Schlusslicht');
  perform pg_temp.equal((select string_agg(p ->> 'name' || ' ' || (p ->> 'average'), ', ' order by p ->> 'name') from jsonb_array_elements(a -> 'strictest') p), 'U1 3.33, U3 3.33', 'Strengste Kritik');
  perform pg_temp.equal((select string_agg(p ->> 'name' || ' ' || (p ->> 'count'), ', ') from jsonb_array_elements(a -> 'photographers') p), 'U1 1', 'Meiste Fotos');
  perform pg_temp.equal(pg_temp.home(4) -> 'awards', a, 'dieselben auf der Startseite');
end $$;
-- Ein einziges Festmahl ist das beste und nicht auch noch das Schlusslicht
do $$ begin
  update public.meals set status = 'cancelled' where id in (pg_temp.v('m2'), pg_temp.v('m'));
  perform pg_temp.equal(pg_temp.page(4, $c$round_page(pg_temp.v('r'))$c$) -> 'awards' -> 'worst', '[]'::jsonb, 'kein Schlusslicht');
  update public.meals set status = 'completed' where id in (pg_temp.v('m2'), pg_temp.v('m'));
end $$;

-- Liste der Runden, Seite eines Festmahls
do $$
declare
  v record;
  w jsonb;
begin
  perform pg_temp.as_user(2); set local role authenticated;
  select * into v from public.rounds(pg_temp.v('g'));
  reset role;
  perform pg_temp.equal(concat_ws('|', v.number, v.status, v.meals, v.average, v.lots, jsonb_array_length(v.hosts), jsonb_array_length(v.best)), '1|finished|3|3.50|0|3|2', 'Liste der Runden');
  w := pg_temp.page(3, $c$meal_page(pg_temp.v('m'))$c$);
  perform pg_temp.equal(concat_ws('|', w ->> 'number', w ->> 'round', w -> 'place' ->> 'name', w -> 'host' ->> 'name', w ->> 'plea', w ->> 'score', w ->> 'was_there', w ->> 'scores'), '3|1|Ort 1|U1|Los|4.00|true|[4.00, 4.00, 4.00, 4.00]', 'Festmahl');
  perform pg_temp.equal((select string_agg(r -> 'person' ->> 'name' || ' ' || (r ->> 'score') || ' ' || (r ->> 'comment'), ', ' order by r -> 'person' ->> 'name') from jsonb_array_elements(w -> 'reviews') r), 'U1 4.00 Schön, U3 4.00 Gut, U4 4.00 Prima', 'Noten je Person');
  perform pg_temp.equal((select string_agg(p -> 'by' ->> 'name' || ' ' || (p ->> 'mine'), ', ') from jsonb_array_elements(w -> 'photos') p), 'U1 false', 'Fotos mit Namen');
  perform pg_temp.equal(w -> 'my_post', 'null'::jsonb, 'nicht geteilt');
  insert into t values ('n3', (w -> 'my_rating' ->> 'id'));
  perform pg_temp.act(3, $c$share_rating(pg_temp.v('n3'), 'rating', 'green')$c$);
  perform pg_temp.equal(pg_temp.page(3, $c$meal_page(pg_temp.v('m'))$c$) -> 'my_post' ->> 'content', 'rating', 'mein Beitrag');
  perform pg_temp.equal(pg_temp.page(1, $c$meal_page(pg_temp.v('m'))$c$) -> 'my_post', 'null'::jsonb, 'nicht der von U3');
  perform pg_temp.equal(pg_temp.page(2, $c$meal_page(pg_temp.v('m'))$c$) ->> 'was_there', 'false', 'war nicht dabei');
end $$;

-- stats_without_guests: Eine Gastnote zählt für das Festmahl, nicht für Rangliste, Strenge und Schlusslicht
do $$
declare
  v jsonb;
  v_meal uuid := (select id from public.meals where group_id = pg_temp.v('g') and number = 1 and status = 'completed');
begin
  insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
  select v_meal, m.id, pg_temp.v('p5'), 1, 1, 1, 1, 'Gast' from public.group_members m where m.group_id = pg_temp.v('g') and m.role = 'guest';
  v := pg_temp.page(1, $c$group_stats(pg_temp.v('g'))$c$);
  perform pg_temp.equal(concat_ws('|', v ->> 'visits', v ->> 'average', v ->> 'my_place', v ->> 'places'), '3|3.25|1|3', 'Gruppe');  -- (3,25 + 2,5 + 4) / 3
  perform pg_temp.equal((select string_agg(concat_ws(' ', p ->> 'place', p ->> 'name', p ->> 'score'), ', ' order by o) from jsonb_array_elements(v -> 'proposers') with ordinality x (p, o)), '1 U1 4.00, 1 U2 4.00, 3 U3 2.50', 'Rangliste');
  perform pg_temp.equal((select string_agg(concat_ws(' ', p ->> 'number', p ->> 'score', p ->> 'member_score'), ', ' order by o) from jsonb_array_elements(v -> 'top') with ordinality x (p, o)), '3 4.00 4.00, 1 3.25 4.00, 2 2.50 2.50', 'die besten drei');
  perform pg_temp.equal((select string_agg(concat_ws(' ', p ->> 'name', p ->> 'average'), ', ' order by o) from jsonb_array_elements(v -> 'critics') with ordinality x (p, o)), 'U1 3.33, U3 3.33, U4 4.00, U2 5.00', 'wer wie streng ist');
  perform pg_temp.equal(pg_temp.page(1, $c$group_stats(pg_temp.v('g'), pg_temp.v('r'))$c$), v, 'nur diese Runde ist hier alles');
  perform pg_temp.equal(pg_temp.page(4, $c$group_stats(pg_temp.v('g'))$c$) ->> 'my_place', null::text, 'U4 wurde nie ausgelost');
end $$;

-- Fotos der Gruppe: ein Album je Festmahl, das neueste zuerst
select pg_temp.photo(4, 'm');
select pg_temp.photo(3, 'm2');
update public.meals set started_at = now() - make_interval(days => 9 - number) where group_id = pg_temp.v('g') and status = 'completed';
set role authenticated;
select pg_temp.as_user(2);
do $$ begin
  assert (select string_agg(number || ' ' || count || ' ' || jsonb_array_length(photos), ', ' order by started_at desc) from public.group_photos(pg_temp.v('g'))) = '3 2 2, 2 1 1', 'Alben';
  assert (select string_agg(number || '', ' ') from public.group_photos(pg_temp.v('g'), p_before => (select max(started_at) from public.meals where group_id = pg_temp.v('g')))) = '2', 'weiterblättern';
end $$;
reset role;

-- Wer geht, behält die eigenen Besuche und die eigene Note in der Profil-Statistik
create function pg_temp.my_stats(i int) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  select concat_ws('|', visits, avg_given) into v from public.my_stats();
  reset role; return v;
end $$;
do $$ begin perform pg_temp.equal(pg_temp.my_stats(2), '1|5.00', 'U2 in der Gruppe'); end $$;
select pg_temp.act(2, $$leave_group(pg_temp.v('g'))$$);
do $$ begin
  perform pg_temp.equal(pg_temp.my_stats(2), '1|5.00', 'U2 nach dem Gehen');
  perform pg_temp.equal(pg_temp.page(1, $c$meal_page((select id from public.meals where group_id = pg_temp.v('g') and number = 1 and status = 'completed'))$c$) -> 'host' ->> 'name', 'Gelöschter User', 'für die anderen ohne Namen');
end $$;
-- Von außen gibt es nichts
do $$ begin
  assert pg_temp.home(2) is null and pg_temp.page(2, $c$meal_page(pg_temp.v('m'))$c$) is null and pg_temp.page(2, $c$round_page(pg_temp.v('r'))$c$) is null
     and pg_temp.page(2, $c$group_stats(pg_temp.v('g'))$c$) is null, 'gegangen';
end $$;

-- every_screen_under_150_ms: 50 Runden, 10 Leute, 500 Festmahle, 5.000 Noten
\ir ../seed/last.sql
analyze;
do $$
declare
  v_call text;
  v_start timestamptz;
  v_ms numeric;
  v_best numeric;
  v_slow text := '';
begin
  perform set_config('request.jwt.claim.sub', (select id::text from auth.users where email = 'last1@test'), true);
  set local role authenticated;
  foreach v_call in array array[
    'select * from public.my_groups()', 'select public.group_home(pg_temp.v(''last''))', 'select * from public.rounds(pg_temp.v(''last''))',
    'select public.round_page(pg_temp.v(''last_r''))', 'select public.meal_page(pg_temp.v(''last_m''))', 'select public.group_stats(pg_temp.v(''last''))',
    'select * from public.group_photos(pg_temp.v(''last''))', 'select * from public.group_place_scores(pg_temp.v(''last''))',
    'select public.place_page(pg_temp.v(''last''), (select place_id from public.meals where id = pg_temp.v(''last_m'')))',
    'select * from public.my_stats()', 'select * from public.feed()'] loop
    v_best := null;
    for i in 1..3 loop
      v_start := clock_timestamp();
      execute v_call;
      v_ms := extract(epoch from clock_timestamp() - v_start) * 1000;
      v_best := least(v_best, v_ms);
    end loop;
    if v_best > 150 then v_slow := v_slow || format(E'\n%s ms: %s', round(v_best), v_call); end if;
    raise notice '% ms  %', round(v_best, 1), v_call;
  end loop;
  reset role;
  assert v_slow = '', 'zu langsam:' || v_slow;
end $$;

select 'ALLE TESTS OK';
