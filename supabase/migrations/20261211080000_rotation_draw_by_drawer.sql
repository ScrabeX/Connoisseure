-- Ziehung ohne Live-Treffen: Nur bestimmte Mitglieder (Ziehende, members.can_draw) ziehen,
-- jederzeit und ohne dass andere dabei sein müssen. Danach bekommen alle anderen eine Push-Nachricht,
-- wer gezogen wurde (Ereignis 'rotation_drawn', Edge Function "push").
--
-- Ersetzt die Live-Ziehung aus 20261210170000_rotation_draw.sql (7b): Keine Lobby, kein „Bin dabei“,
-- keine Mindestanzahl mehr für die Ziehung. Die Mindestanzahl für den Start einer Fressung (6b) bleibt.
--
-- Hinweis: Die App nutzt ein gemeinsames Login, das Mitglied wird im Browser gewählt. „Nur Cerell“
-- prüft also das gewählte Mitglied, nicht ein eigenes Konto.

ALTER TABLE public.members ADD COLUMN IF NOT EXISTS can_draw boolean NOT NULL DEFAULT false;
UPDATE public.members SET can_draw = true WHERE display_name = 'Cerell';
-- Die App legt Mitglieder nur mit Name und Status an; can_draw lässt sich darüber nicht setzen.
REVOKE INSERT ON public.members FROM authenticated;
GRANT INSERT (display_name, is_active) ON public.members TO authenticated;

-- Offene Live-Ziehungen gibt es nicht mehr.
UPDATE public.rotation_draws SET status = 'cancelled', closed_at = now() WHERE status = 'open';

DROP FUNCTION IF EXISTS public.open_rotation_draw(uuid);
DROP FUNCTION IF EXISTS public.join_rotation_draw(uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.cancel_rotation_draw(uuid, uuid);
DROP FUNCTION IF EXISTS public.perform_rotation_draw(uuid, uuid);

CREATE FUNCTION public.draw_rotation(p_member_id uuid)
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
  IF NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot') THEN
    RAISE EXCEPTION 'Der Topf ist leer.';
  END IF;

  -- 2b: Wer länger weg ist, bleibt im Topf; wird die Person gezogen, wird neu gezogen.
  LOOP
    SELECT * INTO picked FROM public.rotation_entries
      WHERE rotation_id = current_rotation.id AND state = 'pot' AND NOT (id = ANY(skipped))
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
  PERFORM private.notify_push('rotation_drawn', v_draw_id::text);
  RETURN picked.id;
END;
$$;
REVOKE ALL ON FUNCTION public.draw_rotation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.draw_rotation(uuid) TO authenticated;

-- get_rotation liefert zusätzlich, wer ziehen darf ('drawers').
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
