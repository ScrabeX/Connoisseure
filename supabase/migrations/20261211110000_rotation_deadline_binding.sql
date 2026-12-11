-- Frist ist verbindlich: Mit Ablauf der Frist startet die Rotation auch ohne die, die noch nichts
-- abgegeben haben (Absprache 11.12.: Lucas). Wer danach noch abgibt, löst damit sein goldenes Ticket ein
-- (Vorschlag danach fix) und ist erst ab der übernächsten Ziehung im Topf, also bei der nächsten nicht dabei.

ALTER TABLE public.rotation_entries ADD COLUMN IF NOT EXISTS late boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.sync_rotation()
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
    -- 5: Die Rotation startet, wenn alle aktiven Mitglieder abgegeben haben, spätestens aber mit Ablauf der Frist.
    -- Wer bis zur Frist nichts abgegeben hat, ist bei der nächsten Ziehung nicht dabei (siehe submit_rotation_entry).
    IF (current_rotation.submit_until IS NOT NULL AND now() >= current_rotation.submit_until
        AND EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot'))
       OR (EXISTS (SELECT 1 FROM public.members WHERE is_active)
       AND NOT EXISTS (
         SELECT 1 FROM public.members AS member
         WHERE member.is_active AND NOT EXISTS (
           SELECT 1 FROM public.rotation_entries
           WHERE rotation_id = current_rotation.id AND member_id = member.id AND state <> 'dropped')))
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

CREATE OR REPLACE FUNCTION public.submit_rotation_entry(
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
  is_late boolean;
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
    -- Nach Ablauf der Frist: Der Vorschlag zählt als goldenes Ticket (danach fix) und kommt erst
    -- nach der nächsten Ziehung in den Topf.
    SELECT submit_until IS NOT NULL AND now() >= submit_until INTO is_late FROM public.rotations WHERE id = v_rotation_id;
    INSERT INTO public.rotation_entries (rotation_id, member_id, restaurant_name, place, maps_url, note, restaurant_key, late, ticket_used_at)
      VALUES (v_rotation_id, p_member_id, btrim(p_restaurant_name), btrim(p_place), nullif(btrim(p_maps_url), ''), btrim(p_note), new_key,
              coalesce(is_late, false), CASE WHEN is_late THEN now() END);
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

CREATE OR REPLACE FUNCTION public.draw_rotation(p_member_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_rotation public.rotations%ROWTYPE;
  v_draw_id uuid;
  picked public.rotation_entries%ROWTYPE;
  skipped uuid[] := '{}';
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF NOT EXISTS (SELECT 1 FROM public.members WHERE id = p_member_id AND can_draw) THEN
    RAISE EXCEPTION 'Ziehen darf nur %.', coalesce(
      (SELECT string_agg(display_name, ' oder ' ORDER BY display_name) FROM public.members WHERE can_draw AND is_active),
      'die ziehende Person');
  END IF;
  SELECT * INTO current_rotation FROM public.rotations WHERE id = private.require_rotation() FOR UPDATE;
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
  IF NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot' AND NOT late) THEN
    RAISE EXCEPTION 'Im Topf ist gerade niemand, der gezogen werden kann.';
  END IF;

  -- 2b: Wer länger weg ist, bleibt im Topf; wird die Person gezogen, wird neu gezogen.
  LOOP
    SELECT * INTO picked FROM public.rotation_entries
      WHERE rotation_id = current_rotation.id AND state = 'pot' AND NOT late AND NOT (id = ANY(skipped))
      ORDER BY random() LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Alle im Topf sind gerade länger weg. Es kann niemand gezogen werden.';
    END IF;
    EXIT WHEN NOT picked.away;
    skipped := skipped || picked.id;
  END LOOP;

  PERFORM private.create_rotation_meal(picked.id);
  INSERT INTO public.rotation_draws (rotation_id, status, opened_by_member_id, drawn_by_member_id, drawn_entry_id, skipped_entry_ids, closed_at)
    VALUES (current_rotation.id, 'done', p_member_id, p_member_id, picked.id, skipped, now())
    RETURNING id INTO v_draw_id;
  -- Nachzügler sind ab der nächsten Ziehung dabei.
  UPDATE public.rotation_entries SET late = false WHERE rotation_id = current_rotation.id AND late;
  PERFORM private.notify_push('rotation_drawn', v_draw_id::text);
  RETURN picked.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_rotation(p_member_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_rotation public.rotations%ROWTYPE;
  hidden boolean;
  drawers jsonb;
  result jsonb;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.sync_rotation();
  drawers := coalesce((SELECT jsonb_agg(id ORDER BY display_name) FROM public.members WHERE can_draw AND is_active), '[]'::jsonb);
  SELECT * INTO current_rotation FROM public.rotations ORDER BY (status <> 'finished') DESC, number DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('rotation', NULL, 'min_attendance', private.rotation_min_attendance(), 'drawers', drawers,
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
    'drawers', drawers,
    'entries', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', entry.id, 'member_id', entry.member_id, 'state', entry.state, 'away', entry.away,
        'submitted_at', entry.submitted_at, 'drawn_at', entry.drawn_at, 'meal_id', entry.meal_id,
        'ticket_used', entry.ticket_used_at IS NOT NULL,
        'late', entry.late,
        'restaurant_name', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.restaurant_name END,
        'place', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.place END,
        'maps_url', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.maps_url END,
        'note', CASE WHEN hidden AND entry.member_id <> p_member_id AND entry.state <> 'done' THEN NULL ELSE entry.note END
      ) ORDER BY entry.submitted_at)
      FROM public.rotation_entries AS entry
      WHERE entry.rotation_id = current_rotation.id AND entry.state <> 'dropped'), '[]'::jsonb),
    -- Letzte Ziehung der letzten 24 Stunden (für die Auflösung bei allen).
    'draw', (
      SELECT jsonb_build_object(
        'id', draw.id, 'status', draw.status, 'opened_by', draw.opened_by_member_id, 'opened_at', draw.opened_at,
        'drawn_by', draw.drawn_by_member_id, 'drawn_entry_id', draw.drawn_entry_id,
        'skipped_entry_ids', to_jsonb(draw.skipped_entry_ids), 'closed_at', draw.closed_at, 'present', '[]'::jsonb)
      FROM public.rotation_draws AS draw
      WHERE draw.rotation_id = current_rotation.id AND draw.status = 'done' AND draw.closed_at > now() - interval '24 hours'
      ORDER BY draw.closed_at DESC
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
