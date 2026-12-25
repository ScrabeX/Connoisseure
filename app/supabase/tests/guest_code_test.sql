-- Schritt 20: Ein Gast bewertet mit einem Code aus acht Zeichen, ohne Konto, genau einmal und bis 12 Uhr am Tag danach.
\ir round_helpers.sql

-- Was die Webseite tut: ohne Anmeldung einen Code ansehen und bewerten
create function pg_temp.look(p_code text) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '', true); set local role anon; v := public.guest_meal(p_code); reset role; return v;
end $$;
create function pg_temp.guest_rates(p_code text, p_food numeric, p_comment text default 'Lecker') returns text language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claim.sub', '', true); set local role anon;
  v := public.submit_guest_rating(p_code, p_food, 4, 4, 4, p_comment); reset role; return v;
end $$;
-- Was U<i> von den Gästen sieht: „Jana ok mit Code“
create function pg_temp.guests(i int) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(i); set local role authenticated;
  select string_agg(concat_ws(' ', name, state, 'mit ' || nullif(code, '')), ', ' order by name) into v from public.meal_guests(pg_temp.v('m'));
  reset role; return regexp_replace(v, 'mit [A-Z2-9]{8}', 'mit Code', 'g');
end $$;

-- 1. U2 ist ausgelost und bringt Jana mit, U3 später noch Ben
select pg_temp.new_round(4); select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.act(2, $$confirm_meal(pg_temp.v('m'), now() + interval '1 hour')$$);
select pg_temp.as_user(2); set role authenticated;
insert into t select name, code from public.start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3)], array['Jana']);
reset role;
insert into t values ('Ben', pg_temp.act(3, $$add_meal_guest(pg_temp.v('m'), 'Ben')$$));
do $$ declare v jsonb := pg_temp.look(pg_temp.s('Jana')); begin
  assert pg_temp.s('Jana') ~ '^[A-Z2-9]{8}$', 'acht Zeichen';
  perform pg_temp.equal(v - 'time' - 'valid_until', '{"state": "ok", "guest": "Jana", "invited_by": "U2", "place": "Ort 2", "group": "Hängt nie", "city": null, "timezone": "Europe/Berlin", "weights": [3, 1, 1, 1]}'::jsonb, 'was die Seite zeigt');
  perform pg_temp.near((v ->> 'time')::timestamptz, (pg_temp.m()).reserved_for, 'Uhrzeit');
  -- expires_next_day_noon_local
  perform pg_temp.equal((v ->> 'valid_until')::timestamptz at time zone 'Europe/Berlin', (now() at time zone 'Europe/Berlin')::date + 1 + time '12:00', 'gilt bis');
  perform pg_temp.equal(pg_temp.look(format(' %s-%s ', lower(left(pg_temp.s('Jana'), 4)), right(pg_temp.s('Jana'), 4))) ->> 'state', 'ok', 'abgetippt mit Strich');
  perform pg_temp.equal(pg_temp.look('AAAA2222'), '{"state": "unknown"}'::jsonb, 'unbekannt');
  perform pg_temp.equal(pg_temp.look(null), '{"state": "unknown"}'::jsonb, 'leer');
  perform pg_temp.equal(pg_temp.guest_rates('AAAA2222', 5), 'unknown', 'unbekannt bewertet nicht');
  -- Codes sehen nur ausgeloste Person, Admins und wer eingeladen hat
  perform pg_temp.equal(pg_temp.guests(1), 'Ben ok mit Code, Jana ok mit Code', 'Admin');
  perform pg_temp.equal(pg_temp.guests(2), 'Ben ok mit Code, Jana ok mit Code', 'ausgelost');
  perform pg_temp.equal(pg_temp.guests(3), 'Ben ok mit Code, Jana ok', 'U3 hat Ben eingeladen');
  perform pg_temp.equal(pg_temp.guests(4), 'Ben ok, Jana ok', 'der Rest');
  perform pg_temp.equal(pg_temp.guests(5), null, 'Fremde');
end $$;

-- code_works_once, retry_same_values_ok
do $$ begin
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Jana'), 4.5, ' Lecker '), 'ok', 'bewertet');
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Jana'), 4.5), 'ok', 'nochmal gesendet, weil die Antwort nicht ankam');
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Jana'), 1), 'used', 'keine zweite Bewertung');
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Jana')), '{"state": "used", "guest": "Jana", "invited_by": "U2", "place": "Ort 2"}'::jsonb, 'benutzt');
  perform pg_temp.equal((select string_agg(food || ' ' || comment, ', ') from public.ratings), '4.5 Lecker', 'eine Note, die erste');
  perform pg_temp.equal(pg_temp.guests(3), 'Ben ok mit Code, Jana used', 'kein Code mehr nötig');
end $$;
select pg_temp.expect_error(format('select pg_temp.guest_rates(%L, 0)', pg_temp.s('Ben')), 'check');

-- Abgelaufen: „Frag U3 nach einem neuen“. Den gibt es, wenn man Ben nochmal hinzufügt.
update private.guest_links set expires_at = now() where code = pg_temp.s('Ben');
do $$ begin
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Ben')), '{"state": "expired", "guest": "Ben", "invited_by": "U3", "place": "Ort 2"}'::jsonb, 'abgelaufen');
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Ben'), 5), 'expired', 'bewertet nicht mehr');
  perform pg_temp.equal(pg_temp.guests(1), 'Ben expired, Jana used', 'abgelaufen');
end $$;
select pg_temp.refused(1, $$add_meal_guest(pg_temp.v('m'), 'Jana')$$, 'guest_name_taken');
insert into t values ('Ben neu', pg_temp.act(1, $$add_meal_guest(pg_temp.v('m'), 'ben')$$));
do $$ begin
  assert pg_temp.s('Ben neu') <> pg_temp.s('Ben'), 'neuer Code';
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Ben')) ->> 'state', 'unknown', 'der alte ist weg');
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Ben neu')) - 'time' - 'valid_until' - 'weights' - 'group' - 'city' - 'timezone', '{"state": "ok", "guest": "Ben", "invited_by": "U1", "place": "Ort 2"}'::jsonb, 'derselbe Gast');
  perform pg_temp.equal(pg_temp.guests(4), 'Ben ok, Jana used', 'kein doppelter Ben');
end $$;

-- Bens Bewertung ist die letzte: Damit ist das Festmahl fertig, und nochmal senden bleibt trotzdem „ok“
select pg_temp.act(i, 'rate_meal(pg_temp.v(''m''), 4, 4, 4, 4, ''gut'')') from generate_series(1, 3) i;
do $$ begin
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Ben neu'), 5), 'ok', 'Ben');
  perform pg_temp.equal((pg_temp.m()).status, 'completed', 'fertig');
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Ben neu'), 5), 'ok', 'nochmal gesendet');
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Ben neu')) ->> 'state', 'used', 'benutzt');
end $$;

-- 2. closed_after_finish, auch wenn das Festmahl ausfällt
delete from t where k in ('r', 'Jana'); insert into t values ('r', pg_temp.act(1, $$start_rotation(pg_temp.v('g'))$$));
select pg_temp.lots(2); select pg_temp.act(1, $$close_pot(pg_temp.v('r'))$$); select pg_temp.draw(2);
select pg_temp.as_user(2); set role authenticated;
insert into t select name, code from public.start_meal(pg_temp.v('m'), array[pg_temp.mem(1), pg_temp.mem(3)], array['Jana', 'Kim']);
reset role;
select pg_temp.act(1, $$rate_meal(pg_temp.v('m'), 4, 4, 4, 4, 'gut')$$); select pg_temp.act(1, $$finish_meal(pg_temp.v('m'))$$);
update private.guest_links set expires_at = now() where code = pg_temp.s('Kim');
do $$ begin
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Jana')), '{"state": "closed", "guest": "Jana", "invited_by": "U2", "place": "Ort 2"}'::jsonb, 'abgeschlossen');
  perform pg_temp.equal(pg_temp.guest_rates(pg_temp.s('Jana'), 5), 'closed', 'zu spät');
  perform pg_temp.equal(pg_temp.look(pg_temp.s('Kim')) ->> 'state', 'closed', 'ein neuer Link würde nicht helfen');
end $$;
-- Wer eingeladen hat, ist inzwischen weg: kein Name
select pg_temp.act(2, $$leave_group(pg_temp.v('g'))$$);
do $$ begin perform pg_temp.equal(pg_temp.look(pg_temp.s('Jana')) -> 'invited_by', 'null'::jsonb, 'kein „Gelöschter User“'); end $$;

-- 3. anon_reads_nothing_else: Ohne Anmeldung ist keine Tabelle und keine Sicht lesbar
do $$ declare v text; begin
  select string_agg(c.oid::regclass::text, ', ') into v from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind in ('r', 'v') and has_any_column_privilege('anon', c.oid, 'select');
  assert v is null, 'ohne Anmeldung lesbar: ' || v;
end $$;

\echo 'ALLE TESTS OK'
