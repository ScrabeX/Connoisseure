-- Goldenes Ticket nur, solange die Rotation läuft (status = 'running'). Beim Sammeln ('collecting') wurde
-- noch nicht gezogen; dann darf jede Person ihren Vorschlag beliebig oft ändern, ohne das Ticket zu verbrauchen.
-- Basis ist die aktuelle Fassung aus 20261211110000_rotation_deadline_binding.sql (Nachzügler-Regel bleibt).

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
  -- Das goldene Ticket gilt nur, solange die Rotation läuft; beim Sammeln darf man beliebig oft ändern.
  IF own.state = 'pot' AND rotation_status = 'running' THEN
    IF own.ticket_used_at IS NOT NULL THEN
      RAISE EXCEPTION 'Dein goldenes Ticket ist schon eingelöst. Dein Vorschlag bleibt fix, bis du dran bist.';
    END IF;
  END IF;
  -- Während einer offenen Ziehung bleibt Ändern gesperrt.
  IF own.state = 'pot' THEN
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
          ticket_used_at = CASE WHEN state = 'pot' AND rotation_status = 'running' THEN now() ELSE ticket_used_at END
      WHERE id = own.id;
    IF own.state = 'replace' THEN
      PERFORM private.create_rotation_meal(own.id);
    END IF;
  END IF;
  PERFORM private.sync_rotation();
END;
$$;

-- Tickets zurückgeben, die beim Sammeln schon verbraucht wurden.
UPDATE public.rotation_entries SET ticket_used_at = NULL
  WHERE rotation_id IN (SELECT id FROM public.rotations WHERE status = 'collecting');
