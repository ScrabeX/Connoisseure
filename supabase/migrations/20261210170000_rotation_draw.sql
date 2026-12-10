-- Fressungs-Rotation statt Restaurant-Abstimmung.
--
-- Umgesetzt wird das Ergebnis der Regel-Umfrage „Fressungs-Rotation: Ausnahmefälle“:
--   * Jede Person gibt pro Rotation einen Vorschlag ab. Die Vorschläge bleiben verdeckt,
--     bis alle abgegeben haben; erst dann startet die Rotation (4b, 5).
--   * Nur Restaurants, die die Gruppe noch nicht kennt (4c). Doppelt vorgeschlagen:
--     wer zuerst eingereicht hat, behält es (4a).
--   * Gezogen wird nur gemeinsam: Jemand öffnet eine Live-Ziehung, die Anwesenden tippen
--     „Bin dabei“, ab 4 Personen wird gezogen und alle sehen dasselbe Ergebnis (7b).
--     Optional legt die Gruppe einen festen Ziehungstermin fest, vorher wird nicht gezogen (7a).
--   * Die gezogene Person organisiert und reserviert; ohne sie keine Fressung (7c, 2c).
--     Gestartet wird nur mit mindestens 4 Teilnehmenden, sonst verschieben (6a, 6b).
--   * Kein Tisch / Ruhetag: zurück in den Topf, neu ziehen (1a). Gibt es nicht mehr: Ersatz
--     nennen, bleibt dran (1b). Ungeeignet: Veto per Mehrheit, neuer Vorschlag, bleibt dran (1c).
--     Melden darf jede Person, die Gruppe bestätigt per Mehrheit (1d).
--   * Kurzfristig verhindert: zurück in den Topf, neu ziehen (2a). Länger weg: wird die Person
--     gezogen, wird neu gezogen, sie bleibt im Topf (2b).
--   * Neue Mitglieder kommen sofort in den aktuellen Topf (3a); wer aussteigt, fällt raus (3b).
--   * Sonder-Fressungen laufen außerhalb der Rotation (6c). Pausen frieren den Topf ein (6d).
--   * Nach der letzten Fressung startet die Gruppe die nächste Rotation per Knopf und legt dabei
--     fest, bis wann alle ihren Vorschlag abgeben sollen (7e). Gleiche Person zweimal
--     hintereinander ist erlaubt (7d).
--   * Rotation 1 läuft schon: Wer bereits eine Fressung ausgerichtet hat, gilt als erledigt.
--
-- Die Tabellen sind für die App nicht direkt lesbar (sonst wären verdeckte Vorschläge sichtbar);
-- gelesen wird nur über get_rotation, geschrieben nur über die RPCs unten.

-- ---------------------------------------------------------------------------
-- 1. Restaurant-Abstimmung entfernen
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS push_on_vote_started ON public.decision_rounds;
DROP FUNCTION IF EXISTS private.push_on_vote_started();
DROP FUNCTION IF EXISTS public.start_decision_vote(uuid);
DROP FUNCTION IF EXISTS public.cast_decision_vote(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.finish_decision_vote(uuid, uuid);
DROP FUNCTION IF EXISTS public.cancel_decision_vote(uuid, uuid);
DROP FUNCTION IF EXISTS public.decide_randomly(uuid);
DROP FUNCTION IF EXISTS public.propose_saved_restaurant(uuid, uuid);
DROP FUNCTION IF EXISTS private.create_meal_from_proposal(uuid);
DROP TABLE IF EXISTS public.decision_votes;
DROP TABLE IF EXISTS public.decision_rounds;
ALTER TABLE public.saved_restaurants DROP COLUMN IF EXISTS proposed_at;

-- ---------------------------------------------------------------------------
-- 2. Tabellen
-- ---------------------------------------------------------------------------
CREATE TABLE public.rotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'collecting' CHECK (status IN ('collecting', 'running', 'finished')),
  paused boolean NOT NULL DEFAULT false,
  next_draw_on date,
  -- Bewerbungsfrist: bis zu diesem Tag sollen alle ihren Vorschlag abgeben (gestartet wird trotzdem erst, wenn alle da sind).
  submit_until date,
  -- Schon verschickte Frist-Erinnerungen ('2d', '1d', '2h'); wird beim Ändern der Frist neu gesetzt.
  deadline_reminders text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);
CREATE UNIQUE INDEX rotations_single_active_idx ON public.rotations ((true)) WHERE status <> 'finished';

CREATE TABLE public.rotation_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rotation_id uuid NOT NULL REFERENCES public.rotations(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  restaurant_name text NOT NULL CHECK (char_length(btrim(restaurant_name)) BETWEEN 1 AND 160),
  place text NOT NULL CHECK (char_length(btrim(place)) BETWEEN 1 AND 200),
  maps_url text,
  note text NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 2000),
  restaurant_key text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  -- pot: im Topf · drawn: gezogen, Fressung steht an · replace: muss Ersatz nennen (1b/1c)
  -- done: Fressung erledigt · dropped: Person ist ausgestiegen (3b)
  state text NOT NULL DEFAULT 'pot' CHECK (state IN ('pot', 'drawn', 'replace', 'done', 'dropped')),
  away boolean NOT NULL DEFAULT false,
  meal_id uuid REFERENCES public.meals(id) ON DELETE SET NULL,
  drawn_at timestamptz,
  -- Goldenes Ticket: Einmal pro Rotation darf man seinen Vorschlag ändern, danach ist er fix, bis man dran ist.
  ticket_used_at timestamptz,
  UNIQUE (rotation_id, member_id)
);
CREATE UNIQUE INDEX rotation_entries_unique_restaurant_idx
  ON public.rotation_entries (rotation_id, restaurant_key) WHERE state <> 'dropped';
CREATE INDEX rotation_entries_meal_idx ON public.rotation_entries (meal_id);

CREATE TABLE public.rotation_draws (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rotation_id uuid NOT NULL REFERENCES public.rotations(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'cancelled')),
  opened_by_member_id uuid NOT NULL REFERENCES public.members(id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  drawn_by_member_id uuid REFERENCES public.members(id),
  drawn_entry_id uuid REFERENCES public.rotation_entries(id) ON DELETE SET NULL,
  skipped_entry_ids uuid[] NOT NULL DEFAULT '{}',
  closed_at timestamptz
);
CREATE UNIQUE INDEX rotation_draws_single_open_idx ON public.rotation_draws ((true)) WHERE status = 'open';

CREATE TABLE public.rotation_draw_presence (
  draw_id uuid NOT NULL REFERENCES public.rotation_draws(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draw_id, member_id)
);

CREATE TABLE public.rotation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.rotation_entries(id) ON DELETE CASCADE,
  -- no_table: kein Tisch / Ruhetag (1a) · closed: gibt es nicht mehr (1b) · veto: ungeeignet (1c)
  kind text NOT NULL CHECK (kind IN ('no_table', 'closed', 'veto')),
  reported_by_member_id uuid NOT NULL REFERENCES public.members(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX rotation_reports_single_open_idx ON public.rotation_reports (entry_id) WHERE status = 'open';

CREATE TABLE public.rotation_report_votes (
  report_id uuid NOT NULL REFERENCES public.rotation_reports(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  agree boolean NOT NULL,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, member_id)
);

-- Kein direkter Zugriff: RLS an, keine Policies, keine Grants.
ALTER TABLE public.rotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotation_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotation_draws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotation_draw_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotation_report_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rotations, public.rotation_entries, public.rotation_draws,
  public.rotation_draw_presence, public.rotation_reports, public.rotation_report_votes FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Hilfsfunktionen
-- ---------------------------------------------------------------------------

-- Mindestanzahl für Ziehung und Start (6b: 4 von 7; bei kleiner Gruppe alle).
CREATE FUNCTION private.rotation_min_attendance()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT LEAST(4, GREATEST(1, (SELECT count(*)::integer FROM public.members WHERE is_active)));
$$;

CREATE FUNCTION private.restaurant_key(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'));
$$;

-- Hält die aktuelle Rotation konsistent und liefert ihre id (NULL, wenn gerade keine läuft):
-- startet sie, wenn alle abgegeben haben, hakt erledigte Fressungen ab und beendet sie
-- nach der letzten Fressung. Die nächste Rotation startet die Gruppe selbst (start_rotation).
CREATE FUNCTION private.sync_rotation()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_rotation public.rotations%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('connoisseure.rotation'));

  SELECT * INTO current_rotation FROM public.rotations WHERE status <> 'finished' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- 3b: Wer nicht mehr aktiv ist, fällt aus dem Topf.
  UPDATE public.rotation_entries AS entry SET state = 'dropped'
    WHERE entry.rotation_id = current_rotation.id AND entry.state IN ('pot', 'replace')
      AND NOT EXISTS (SELECT 1 FROM public.members WHERE id = entry.member_id AND is_active);

  -- Erledigte Fressungen abhaken; gelöschte Fressung ohne Meldung: zurück in den Topf.
  UPDATE public.rotation_entries AS entry SET state = 'done'
    FROM public.meals AS meal
    WHERE entry.rotation_id = current_rotation.id AND entry.state = 'drawn'
      AND meal.id = entry.meal_id AND meal.status = 'completed';
  UPDATE public.rotation_entries SET state = 'pot', drawn_at = NULL
    WHERE rotation_id = current_rotation.id AND state = 'drawn' AND meal_id IS NULL;

  IF current_rotation.status = 'collecting' THEN
    -- 5: Die Rotation startet erst, wenn alle aktiven Mitglieder abgegeben haben.
    IF EXISTS (SELECT 1 FROM public.members WHERE is_active)
       AND NOT EXISTS (
         SELECT 1 FROM public.members AS member
         WHERE member.is_active AND NOT EXISTS (
           SELECT 1 FROM public.rotation_entries
           WHERE rotation_id = current_rotation.id AND member_id = member.id AND state <> 'dropped'))
    THEN
      UPDATE public.rotations SET status = 'running', started_at = now() WHERE id = current_rotation.id;
      PERFORM private.notify_push('rotation_started', current_rotation.id::text);
    END IF;
  ELSIF current_rotation.status = 'running'
    AND NOT EXISTS (SELECT 1 FROM public.rotation_entries
                    WHERE rotation_id = current_rotation.id AND state IN ('pot', 'drawn', 'replace')) THEN
    -- Alle waren dran: Rotation beenden. Die nächste startet die Gruppe per Knopf (7e).
    UPDATE public.rotations SET status = 'finished', finished_at = now() WHERE id = current_rotation.id;
    UPDATE public.rotation_draws SET status = 'cancelled', closed_at = now()
      WHERE rotation_id = current_rotation.id AND status = 'open';
    RETURN NULL;
  END IF;

  RETURN current_rotation.id;
END;
$$;

-- Wie sync_rotation, bricht aber ab, wenn gerade keine Rotation läuft.
CREATE FUNCTION private.require_rotation()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  rotation_id uuid := private.sync_rotation();
BEGIN
  IF rotation_id IS NULL THEN
    RAISE EXCEPTION 'Gerade läuft keine Rotation. Startet zuerst eine neue.';
  END IF;
  RETURN rotation_id;
END;
$$;

CREATE FUNCTION private.create_rotation_meal(p_entry_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  entry public.rotation_entries%ROWTYPE;
  created_meal_id uuid;
BEGIN
  SELECT * INTO entry FROM public.rotation_entries WHERE id = p_entry_id FOR UPDATE;
  INSERT INTO public.meals (restaurant_name, place, maps_url, note, creator_member_id, is_neutral, status)
    VALUES (entry.restaurant_name, entry.place, entry.maps_url, entry.note, entry.member_id, false, 'waiting')
    RETURNING id INTO created_meal_id;
  UPDATE public.rotation_entries
    SET state = 'drawn', meal_id = created_meal_id, drawn_at = coalesce(drawn_at, now())
    WHERE id = p_entry_id;
  RETURN created_meal_id;
END;
$$;

-- Gibt die gezogene Fressung frei: Fressung löschen, Eintrag in den neuen Zustand.
CREATE FUNCTION private.release_drawn_entry(p_entry_id uuid, p_state text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  entry public.rotation_entries%ROWTYPE;
BEGIN
  SELECT * INTO entry FROM public.rotation_entries WHERE id = p_entry_id FOR UPDATE;
  IF entry.meal_id IS NOT NULL THEN
    DELETE FROM public.meals WHERE id = entry.meal_id AND status = 'waiting';
  END IF;
  UPDATE public.rotation_entries
    SET state = p_state, meal_id = NULL, drawn_at = CASE WHEN p_state = 'pot' THEN NULL ELSE drawn_at END
    WHERE id = p_entry_id;
  UPDATE public.rotation_reports SET status = 'withdrawn', resolved_at = now()
    WHERE entry_id = p_entry_id AND status = 'open';
END;
$$;

-- Prüft, ob über eine Meldung entschieden ist (Mehrheit aller aktiven Mitglieder).
CREATE FUNCTION private.resolve_rotation_report(p_report_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  report public.rotation_reports%ROWTYPE;
  active_count integer;
  needed integer;
  yes_count integer;
  no_count integer;
BEGIN
  SELECT * INTO report FROM public.rotation_reports WHERE id = p_report_id AND status = 'open' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT count(*) INTO active_count FROM public.members WHERE is_active;
  needed := active_count / 2 + 1;
  SELECT count(*) FILTER (WHERE vote.agree), count(*) FILTER (WHERE NOT vote.agree)
    INTO yes_count, no_count
    FROM public.rotation_report_votes AS vote
    JOIN public.members AS member ON member.id = vote.member_id AND member.is_active
    WHERE vote.report_id = p_report_id;

  IF yes_count >= needed THEN
    UPDATE public.rotation_reports SET status = 'accepted', resolved_at = now() WHERE id = p_report_id;
    PERFORM private.release_drawn_entry(report.entry_id, CASE WHEN report.kind = 'no_table' THEN 'pot' ELSE 'replace' END);
    RETURN 'accepted';
  ELSIF no_count > active_count - needed THEN
    UPDATE public.rotation_reports SET status = 'rejected', resolved_at = now() WHERE id = p_report_id;
    RETURN 'rejected';
  END IF;
  RETURN 'open';
END;
$$;

REVOKE ALL ON FUNCTION private.rotation_min_attendance() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.sync_rotation() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.require_rotation() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.create_rotation_meal(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.release_drawn_entry(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.resolve_rotation_report(uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4. Lesen
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.get_rotation(p_member_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rotation_id uuid;
  current_rotation public.rotations%ROWTYPE;
  hidden boolean;
  result jsonb;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.sync_rotation();
  -- Aktuelle Rotation, sonst die zuletzt beendete (dann zeigt die App „Neue Rotation starten“).
  SELECT * INTO current_rotation FROM public.rotations ORDER BY (status <> 'finished') DESC, number DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('rotation', NULL, 'min_attendance', private.rotation_min_attendance(),
      'entries', '[]'::jsonb, 'draw', NULL, 'reports', '[]'::jsonb);
  END IF;
  hidden := current_rotation.status = 'collecting';

  SELECT jsonb_build_object(
    'rotation', jsonb_build_object(
      'id', current_rotation.id, 'number', current_rotation.number, 'status', current_rotation.status,
      'paused', current_rotation.paused, 'next_draw_on', current_rotation.next_draw_on,
      'submit_until', current_rotation.submit_until, 'finished_at', current_rotation.finished_at,
      'started_at', current_rotation.started_at, 'created_at', current_rotation.created_at),
    'min_attendance', private.rotation_min_attendance(),
    -- 4b: Während der Bewerbungsphase sieht man nur, DASS jemand abgegeben hat.
    'entries', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', entry.id, 'member_id', entry.member_id, 'state', entry.state, 'away', entry.away,
        'submitted_at', entry.submitted_at, 'drawn_at', entry.drawn_at, 'meal_id', entry.meal_id,
        'ticket_used', entry.ticket_used_at IS NOT NULL,
        'restaurant_name', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.restaurant_name END,
        'place', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.place END,
        'maps_url', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.maps_url END,
        'note', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.note END
      ) ORDER BY entry.submitted_at)
      FROM public.rotation_entries AS entry
      WHERE entry.rotation_id = current_rotation.id AND entry.state <> 'dropped'), '[]'::jsonb),
    -- Offene Ziehung oder die letzte Ziehung der letzten 24 Stunden (für die Auflösung bei allen).
    'draw', (
      SELECT jsonb_build_object(
        'id', draw.id, 'status', draw.status, 'opened_by', draw.opened_by_member_id, 'opened_at', draw.opened_at,
        'drawn_by', draw.drawn_by_member_id, 'drawn_entry_id', draw.drawn_entry_id,
        'skipped_entry_ids', to_jsonb(draw.skipped_entry_ids), 'closed_at', draw.closed_at,
        'present', coalesce((SELECT jsonb_agg(presence.member_id ORDER BY presence.joined_at)
                             FROM public.rotation_draw_presence AS presence WHERE presence.draw_id = draw.id), '[]'::jsonb))
      FROM public.rotation_draws AS draw
      WHERE draw.rotation_id = current_rotation.id
        AND (draw.status = 'open' OR (draw.status = 'done' AND draw.closed_at > now() - interval '24 hours'))
      ORDER BY (draw.status = 'open') DESC, draw.opened_at DESC
      LIMIT 1),
    'reports', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', report.id, 'entry_id', report.entry_id, 'kind', report.kind,
        'reported_by', report.reported_by_member_id, 'created_at', report.created_at,
        'votes', coalesce((SELECT jsonb_agg(jsonb_build_object('member_id', vote.member_id, 'agree', vote.agree))
                           FROM public.rotation_report_votes AS vote WHERE vote.report_id = report.id), '[]'::jsonb)
      ) ORDER BY report.created_at)
      FROM public.rotation_reports AS report
      JOIN public.rotation_entries AS entry ON entry.id = report.entry_id
      WHERE entry.rotation_id = current_rotation.id AND report.status = 'open'), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Vorschlag abgeben, ändern, Ersatz nennen
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.submit_rotation_entry(
  p_member_id uuid,
  p_restaurant_name text,
  p_place text,
  p_maps_url text,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rotation_id uuid;
  rotation_status text;
  own public.rotation_entries%ROWTYPE;
  new_key text := private.restaurant_key(p_restaurant_name);
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  v_rotation_id := private.require_rotation();
  SELECT status INTO rotation_status FROM public.rotations WHERE id = v_rotation_id;
  SELECT * INTO own FROM public.rotation_entries WHERE rotation_id = v_rotation_id AND member_id = p_member_id FOR UPDATE;

  IF new_key = '' OR btrim(coalesce(p_place, '')) = '' OR btrim(coalesce(p_note, '')) = '' THEN
    RAISE EXCEPTION 'Restaurant, Ort und Notiz sind nötig.';
  END IF;
  -- 3a: Wer neu ist, kommt sofort in den laufenden Topf. Ersatz (1b/1c) ist immer frei.
  -- Sonst gilt das goldene Ticket: einmal pro Rotation ändern, danach fix, bis man dran ist.
  IF own.state = 'done' THEN
    RAISE EXCEPTION 'Du warst in dieser Rotation schon dran.';
  END IF;
  IF own.state = 'drawn' THEN
    RAISE EXCEPTION 'Du bist schon gezogen. Dein Vorschlag steht bei den ausstehenden Fressungen.';
  END IF;
  IF own.state = 'pot' THEN
    IF own.ticket_used_at IS NOT NULL THEN
      RAISE EXCEPTION 'Dein goldenes Ticket ist schon eingelöst. Dein Vorschlag bleibt fix, bis du dran bist.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.rotation_draws WHERE rotation_draws.rotation_id = v_rotation_id AND status = 'open') THEN
      RAISE EXCEPTION 'Gerade wird gezogen. Ändern geht erst danach wieder.';
    END IF;
  END IF;
  -- 4c: Nur Restaurants, die die Gruppe noch nicht kennt.
  IF EXISTS (SELECT 1 FROM public.meals WHERE private.restaurant_key(restaurant_name) = new_key) THEN
    RAISE EXCEPTION 'Dort wart ihr schon. In die Rotation kommen nur Restaurants, die die Gruppe noch nicht kennt.';
  END IF;
  -- 4a: Wer zuerst eingereicht hat, behält es.
  IF EXISTS (SELECT 1 FROM public.rotation_entries
             WHERE rotation_entries.rotation_id = v_rotation_id AND restaurant_key = new_key
               AND state <> 'dropped' AND member_id <> p_member_id) THEN
    RAISE EXCEPTION 'Dieses Restaurant hat schon jemand vorgeschlagen. Such dir bitte ein anderes aus.';
  END IF;

  IF own.id IS NULL THEN
    INSERT INTO public.rotation_entries (rotation_id, member_id, restaurant_name, place, maps_url, note, restaurant_key)
      VALUES (v_rotation_id, p_member_id, btrim(p_restaurant_name), btrim(p_place), nullif(btrim(p_maps_url), ''), btrim(p_note), new_key);
  ELSE
    UPDATE public.rotation_entries
      SET restaurant_name = btrim(p_restaurant_name), place = btrim(p_place), maps_url = nullif(btrim(p_maps_url), ''),
          note = btrim(p_note), restaurant_key = new_key, submitted_at = CASE WHEN state = 'replace' THEN submitted_at ELSE now() END,
          state = CASE WHEN state = 'dropped' THEN 'pot' ELSE state END,
          ticket_used_at = CASE WHEN state = 'pot' THEN now() ELSE ticket_used_at END
      WHERE id = own.id;
    IF own.state = 'replace' THEN
      PERFORM private.create_rotation_meal(own.id);
    END IF;
  END IF;
  PERFORM private.sync_rotation();
END;
$$;

-- 2b: „Ich bin länger weg“ – bleibt im Topf, wird beim Ziehen aber übersprungen.
CREATE FUNCTION public.set_rotation_away(p_member_id uuid, p_away boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rotation_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  v_rotation_id := private.require_rotation();
  UPDATE public.rotation_entries SET away = coalesce(p_away, false)
    WHERE rotation_entries.rotation_id = v_rotation_id AND member_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Du hast in dieser Rotation noch keinen Vorschlag.';
  END IF;
END;
$$;

-- 6d: Pause, der Topf bleibt eingefroren.
CREATE FUNCTION public.set_rotation_paused(p_member_id uuid, p_paused boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rotation_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  v_rotation_id := private.require_rotation();
  UPDATE public.rotations SET paused = coalesce(p_paused, false) WHERE id = v_rotation_id;
  IF p_paused THEN
    UPDATE public.rotation_draws SET status = 'cancelled', closed_at = now()
      WHERE rotation_draws.rotation_id = v_rotation_id AND status = 'open';
  END IF;
END;
$$;

-- 7a: Fester Ziehungstermin (NULL = jederzeit gemeinsam).
CREATE FUNCTION public.set_rotation_draw_date(p_member_id uuid, p_date date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rotation_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  v_rotation_id := private.require_rotation();
  UPDATE public.rotations SET next_draw_on = p_date WHERE id = v_rotation_id;
END;
$$;

-- Frist-Erinnerungen: Die Frist endet am gewählten Tag um 20 Uhr (Berlin).
-- Erinnert wird 2 Tage, 1 Tag und 2 Stunden vorher, nur wer noch keinen Vorschlag hat.
CREATE FUNCTION private.rotation_deadline(p_submit_until date)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT (p_submit_until + time '20:00') AT TIME ZONE 'Europe/Berlin';
$$;

CREATE FUNCTION private.rotation_due_reminders(p_submit_until date)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(stage.name), '{}')
  FROM (VALUES ('2d', interval '2 days'), ('1d', interval '1 day'), ('2h', interval '2 hours')) AS stage(name, lead_time)
  WHERE p_submit_until IS NOT NULL AND now() >= private.rotation_deadline(p_submit_until) - stage.lead_time;
$$;

-- Läuft alle 15 Minuten per pg_cron. Pro Lauf höchstens eine Erinnerung (die knappste fällige).
CREATE FUNCTION private.send_rotation_deadline_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_rotation public.rotations%ROWTYPE;
  due text[];
  stage text;
BEGIN
  SELECT * INTO current_rotation FROM public.rotations WHERE status = 'collecting' AND submit_until IS NOT NULL FOR UPDATE;
  IF NOT FOUND OR now() >= private.rotation_deadline(current_rotation.submit_until) THEN
    RETURN;
  END IF;
  due := private.rotation_due_reminders(current_rotation.submit_until);
  stage := (SELECT name FROM unnest(ARRAY['2h', '1d', '2d']) AS name
            WHERE name = ANY(due) AND NOT name = ANY(current_rotation.deadline_reminders) LIMIT 1);
  IF stage IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.rotations SET deadline_reminders = due WHERE id = current_rotation.id;
  PERFORM private.notify_push('rotation_deadline', current_rotation.id::text || ':' || stage);
END;
$$;
REVOKE ALL ON FUNCTION private.send_rotation_deadline_reminders() FROM PUBLIC;

-- 7e: Nächste Rotation starten, mit Bewerbungsfrist.
CREATE FUNCTION public.start_rotation(p_member_id uuid, p_submit_until date)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_rotation_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF private.sync_rotation() IS NOT NULL THEN
    RAISE EXCEPTION 'Es läuft schon eine Rotation.';
  END IF;
  IF p_submit_until IS NULL OR p_submit_until < (now() AT TIME ZONE 'Europe/Berlin')::date THEN
    RAISE EXCEPTION 'Die Frist muss heute oder später sein.';
  END IF;
  -- Was beim Start schon fällig wäre, wird nicht nachgeholt; die Start-Benachrichtigung reicht.
  INSERT INTO public.rotations (number, submit_until, deadline_reminders)
    VALUES ((SELECT coalesce(max(number), 0) + 1 FROM public.rotations), p_submit_until, private.rotation_due_reminders(p_submit_until))
    RETURNING id INTO new_rotation_id;
  PERFORM private.notify_push('rotation_collecting', new_rotation_id::text);
  RETURN new_rotation_id;
END;
$$;

-- Frist ändern, solange Vorschläge gesammelt werden (NULL = keine Frist).
CREATE FUNCTION public.set_rotation_submit_until(p_member_id uuid, p_submit_until date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF p_submit_until < (now() AT TIME ZONE 'Europe/Berlin')::date THEN
    RAISE EXCEPTION 'Die Frist muss heute oder später sein.';
  END IF;
  UPDATE public.rotations SET submit_until = p_submit_until, deadline_reminders = private.rotation_due_reminders(p_submit_until)
    WHERE id = private.require_rotation() AND status = 'collecting';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Die Frist lässt sich nur ändern, solange Vorschläge gesammelt werden.';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Live-Ziehung (7b)
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.open_rotation_draw(p_member_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_rotation public.rotations%ROWTYPE;
  draw_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  SELECT * INTO current_rotation FROM public.rotations WHERE id = private.require_rotation();
  IF current_rotation.status <> 'running' THEN
    RAISE EXCEPTION 'Gezogen wird erst, wenn alle ihren Vorschlag abgegeben haben.';
  END IF;
  IF current_rotation.paused THEN
    RAISE EXCEPTION 'Der Topf ist gerade eingefroren.';
  END IF;
  IF current_rotation.next_draw_on IS NOT NULL AND current_rotation.next_draw_on > (now() AT TIME ZONE 'Europe/Berlin')::date THEN
    RAISE EXCEPTION 'Die Ziehung ist erst am %.', to_char(current_rotation.next_draw_on, 'DD.MM.YYYY');
  END IF;
  IF EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state IN ('drawn', 'replace')) THEN
    RAISE EXCEPTION 'Die aktuelle Fressung steht noch aus. Gezogen wird danach.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot') THEN
    RAISE EXCEPTION 'Der Topf ist leer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members AS member WHERE member.is_active AND NOT EXISTS (
       SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND member_id = member.id AND state <> 'dropped')) THEN
    RAISE EXCEPTION 'Erst müssen alle einen Vorschlag im Topf haben.';
  END IF;
  SELECT id INTO draw_id FROM public.rotation_draws WHERE status = 'open';
  IF draw_id IS NULL THEN
    INSERT INTO public.rotation_draws (rotation_id, opened_by_member_id) VALUES (current_rotation.id, p_member_id)
      RETURNING id INTO draw_id;
    PERFORM private.notify_push('rotation_draw_open', draw_id::text);
  END IF;
  INSERT INTO public.rotation_draw_presence (draw_id, member_id) VALUES (draw_id, p_member_id) ON CONFLICT DO NOTHING;
  RETURN draw_id;
END;
$$;

CREATE FUNCTION public.join_rotation_draw(p_member_id uuid, p_draw_id uuid, p_present boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF NOT EXISTS (SELECT 1 FROM public.rotation_draws WHERE id = p_draw_id AND status = 'open') THEN
    RAISE EXCEPTION 'Diese Ziehung ist schon vorbei.';
  END IF;
  IF coalesce(p_present, true) THEN
    INSERT INTO public.rotation_draw_presence (draw_id, member_id) VALUES (p_draw_id, p_member_id) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.rotation_draw_presence WHERE draw_id = p_draw_id AND member_id = p_member_id;
  END IF;
END;
$$;

CREATE FUNCTION public.cancel_rotation_draw(p_member_id uuid, p_draw_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  UPDATE public.rotation_draws SET status = 'cancelled', closed_at = now() WHERE id = p_draw_id AND status = 'open';
END;
$$;

CREATE FUNCTION public.perform_rotation_draw(p_member_id uuid, p_draw_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  draw public.rotation_draws%ROWTYPE;
  present_count integer;
  picked public.rotation_entries%ROWTYPE;
  skipped uuid[] := '{}';
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.sync_rotation();
  SELECT * INTO draw FROM public.rotation_draws WHERE id = p_draw_id AND status = 'open' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Diese Ziehung ist schon vorbei.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rotation_draw_presence WHERE draw_id = p_draw_id AND member_id = p_member_id) THEN
    RAISE EXCEPTION 'Ziehen darf nur, wer bei der Ziehung dabei ist.';
  END IF;
  SELECT count(*) INTO present_count
    FROM public.rotation_draw_presence AS presence
    JOIN public.members AS member ON member.id = presence.member_id AND member.is_active
    WHERE presence.draw_id = p_draw_id;
  IF present_count < private.rotation_min_attendance() THEN
    RAISE EXCEPTION 'Für die Ziehung müssen mindestens % dabei sein.', private.rotation_min_attendance();
  END IF;

  -- 2b: Wer länger weg ist, bleibt im Topf; wird die Person gezogen, wird neu gezogen.
  LOOP
    SELECT * INTO picked FROM public.rotation_entries
      WHERE rotation_id = draw.rotation_id AND state = 'pot' AND NOT (id = ANY(skipped))
      ORDER BY random() LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Alle im Topf sind gerade länger weg. Es kann niemand gezogen werden.';
    END IF;
    EXIT WHEN NOT picked.away;
    skipped := skipped || picked.id;
  END LOOP;

  PERFORM private.create_rotation_meal(picked.id);
  UPDATE public.rotation_draws
    SET status = 'done', closed_at = now(), drawn_by_member_id = p_member_id,
        drawn_entry_id = picked.id, skipped_entry_ids = skipped
    WHERE id = p_draw_id;
  PERFORM private.notify_push('rotation_drawn', p_draw_id::text);
  RETURN picked.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Ausnahmen bei der gezogenen Fressung
-- ---------------------------------------------------------------------------

-- 1d: Jede Person darf melden; die meldende Person stimmt automatisch zu.
CREATE FUNCTION public.report_rotation_entry(p_member_id uuid, p_entry_id uuid, p_kind text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  report_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.sync_rotation();
  IF NOT EXISTS (
    SELECT 1 FROM public.rotation_entries AS entry JOIN public.meals AS meal ON meal.id = entry.meal_id
    WHERE entry.id = p_entry_id AND entry.state = 'drawn' AND meal.status = 'waiting') THEN
    RAISE EXCEPTION 'Melden geht nur, solange die gezogene Fressung noch nicht gestartet ist.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rotation_reports WHERE entry_id = p_entry_id AND status = 'open') THEN
    RAISE EXCEPTION 'Dazu läuft schon eine Meldung.';
  END IF;
  INSERT INTO public.rotation_reports (entry_id, kind, reported_by_member_id)
    VALUES (p_entry_id, p_kind, p_member_id) RETURNING id INTO report_id;
  INSERT INTO public.rotation_report_votes (report_id, member_id, agree) VALUES (report_id, p_member_id, true);
  IF private.resolve_rotation_report(report_id) = 'open' THEN
    PERFORM private.notify_push('rotation_report', report_id::text);
  END IF;
  RETURN report_id;
END;
$$;

CREATE FUNCTION public.vote_rotation_report(p_member_id uuid, p_report_id uuid, p_agree boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF NOT EXISTS (SELECT 1 FROM public.rotation_reports WHERE id = p_report_id AND status = 'open') THEN
    RAISE EXCEPTION 'Über diese Meldung ist schon entschieden.';
  END IF;
  INSERT INTO public.rotation_report_votes (report_id, member_id, agree)
    VALUES (p_report_id, p_member_id, coalesce(p_agree, false))
    ON CONFLICT (report_id, member_id) DO UPDATE SET agree = EXCLUDED.agree, voted_at = now();
  RETURN private.resolve_rotation_report(p_report_id);
END;
$$;

CREATE FUNCTION public.withdraw_rotation_report(p_member_id uuid, p_report_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  UPDATE public.rotation_reports SET status = 'withdrawn', resolved_at = now()
    WHERE id = p_report_id AND status = 'open' AND reported_by_member_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nur wer gemeldet hat, kann die Meldung zurückziehen.';
  END IF;
END;
$$;

-- 2a: Die gezogene Person ist kurzfristig verhindert: zurück in den Topf, neu ziehen.
CREATE FUNCTION public.skip_rotation_turn(p_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  entry_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  SELECT entry.id INTO entry_id
    FROM public.rotation_entries AS entry
    JOIN public.meals AS meal ON meal.id = entry.meal_id
    WHERE entry.rotation_id = private.require_rotation() AND entry.member_id = p_member_id
      AND entry.state = 'drawn' AND meal.status = 'waiting';
  IF entry_id IS NULL THEN
    RAISE EXCEPTION 'Du bist gerade nicht dran, oder die Fressung läuft schon.';
  END IF;
  PERFORM private.release_drawn_entry(entry_id, 'pot');
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Bestehende Abläufe anpassen
-- ---------------------------------------------------------------------------

-- Rotations-Fressungen werden nicht abgebrochen, sondern über die Ausnahmen oben behandelt
-- (6a: Absage = neuer Termin, die Person bleibt dran).
CREATE OR REPLACE FUNCTION public.cancel_waiting_meal(p_meal_id uuid, p_actor_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  meal public.meals%ROWTYPE;
  target_id uuid;
BEGIN
  PERFORM private.assert_active_group_member(p_actor_member_id);

  SELECT * INTO meal FROM public.meals WHERE id = p_meal_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Meal was not found.';
  END IF;
  IF meal.status <> 'waiting' THEN
    RAISE EXCEPTION 'Only a waiting meal may be cancelled.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rotation_entries WHERE meal_id = p_meal_id) THEN
    RAISE EXCEPTION 'Diese Fressung kommt aus der Rotation. Nutz dort „Geht nicht“ oder „Ich kann nicht“.';
  END IF;
  IF NOT meal.is_neutral AND meal.creator_member_id <> p_actor_member_id THEN
    RAISE EXCEPTION 'Only the creator may cancel this meal.';
  END IF;

  IF NOT meal.is_neutral THEN
    SELECT id INTO target_id
      FROM public.saved_restaurants
      WHERE member_id = meal.creator_member_id
        AND restaurant_name = meal.restaurant_name
        AND place = meal.place
      ORDER BY created_at DESC
      LIMIT 1;

    IF target_id IS NULL THEN
      INSERT INTO public.saved_restaurants (member_id, restaurant_name, place, maps_url, note)
      VALUES (meal.creator_member_id, meal.restaurant_name, meal.place, meal.maps_url, meal.note);
    ELSE
      UPDATE public.saved_restaurants SET shared_at = NULL WHERE id = target_id;
    END IF;
  END IF;

  DELETE FROM public.meals WHERE id = p_meal_id;
END;
$$;

-- 2c + 6b: Eine Rotations-Fressung startet nur mit der gezogenen Person und mindestens
-- der Mindestanzahl Teilnehmender (start_meal trägt die Teilnehmenden vorher ein).
CREATE FUNCTION private.check_rotation_meal_start()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  participant_count integer;
BEGIN
  IF NEW.status = 'running' AND OLD.status = 'waiting'
     AND EXISTS (SELECT 1 FROM public.rotation_entries WHERE meal_id = NEW.id) THEN
    IF NOT EXISTS (SELECT 1 FROM public.meal_participants WHERE meal_id = NEW.id AND member_id = NEW.creator_member_id) THEN
      RAISE EXCEPTION 'Ohne die gezogene Person gibt es keine Fressung.';
    END IF;
    SELECT count(*) INTO participant_count FROM public.meal_participants WHERE meal_id = NEW.id;
    IF participant_count < private.rotation_min_attendance() THEN
      RAISE EXCEPTION 'Mindestens % müssen dabei sein. Sonst verschiebt die Fressung.', private.rotation_min_attendance();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.check_rotation_meal_start() FROM PUBLIC;
CREATE TRIGGER check_rotation_meal_start
  BEFORE UPDATE OF status ON public.meals
  FOR EACH ROW EXECUTE FUNCTION private.check_rotation_meal_start();

-- Push: „Abstimmung gestartet“ wird zu „Rotation & Ziehung“.
CREATE OR REPLACE FUNCTION private.valid_push_events(p_events text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(DISTINCT e), ARRAY[]::text[])
    FROM unnest(p_events) AS e
   WHERE e IN ('meal_created', 'rotation', 'rating_needed', 'meal_completed');
$$;
ALTER TABLE public.push_subscriptions
  ALTER COLUMN events SET DEFAULT ARRAY['meal_created', 'rotation', 'rating_needed', 'meal_completed'];
UPDATE public.push_subscriptions
  SET events = array_replace(events, 'vote_started', 'rotation')
  WHERE 'vote_started' = ANY(events);

-- ---------------------------------------------------------------------------
-- 9. Rechte
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.get_rotation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_rotation_entry(uuid, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_rotation_away(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_rotation_paused(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_rotation_draw_date(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.open_rotation_draw(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_rotation_draw(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_rotation_draw(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.perform_rotation_draw(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_rotation_entry(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vote_rotation_report(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_rotation_report(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.skip_rotation_turn(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_rotation(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_rotation_submit_until(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_rotation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_rotation_entry(uuid, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rotation_away(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rotation_paused(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rotation_draw_date(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_rotation_draw(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_rotation_draw(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_rotation_draw(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.perform_rotation_draw(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_rotation_entry(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vote_rotation_report(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_rotation_report(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.skip_rotation_turn(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_rotation(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rotation_submit_until(uuid, date) TO authenticated;

-- Rotation 1 läuft schon: Wer bereits eine (nicht neutrale) Fressung ausgerichtet hat, war dran.
-- Die übrigen tragen ihren Vorschlag nach; sobald alle drin sind, kann gezogen werden.
INSERT INTO public.rotations (number) VALUES (1);
INSERT INTO public.rotation_entries (rotation_id, member_id, restaurant_name, place, maps_url, note, restaurant_key, submitted_at, state, meal_id, drawn_at)
SELECT DISTINCT ON (meal.creator_member_id)
  (SELECT id FROM public.rotations WHERE number = 1), meal.creator_member_id, meal.restaurant_name,
  coalesce(nullif(btrim(meal.place), ''), '–'), meal.maps_url, coalesce(nullif(btrim(meal.note), ''), '–'),
  private.restaurant_key(meal.restaurant_name), meal.created_at,
  CASE WHEN meal.status = 'completed' THEN 'done' ELSE 'drawn' END, meal.id, meal.created_at
FROM public.meals AS meal
JOIN public.members AS member ON member.id = meal.creator_member_id AND member.is_active
WHERE NOT meal.is_neutral AND meal.creator_member_id IS NOT NULL
ORDER BY meal.creator_member_id, meal.created_at DESC;

-- Frist-Erinnerungen alle 15 Minuten prüfen.
SELECT cron.schedule('push-rotation-deadline', '*/15 * * * *', $$SELECT private.send_rotation_deadline_reminders()$$);
