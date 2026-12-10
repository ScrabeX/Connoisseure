-- Frist für Vorschläge mit Uhrzeit: submit_until wird vom Datum (bisher fest 20 Uhr Berlin)
-- zu einem Zeitpunkt. Die App schlägt 20:00 vor, man kann aber jede Uhrzeit wählen.

ALTER TABLE public.rotations
  ALTER COLUMN submit_until TYPE timestamptz USING private.rotation_deadline(submit_until);

DROP FUNCTION public.start_rotation(uuid, date);
DROP FUNCTION public.set_rotation_submit_until(uuid, date);
DROP FUNCTION private.rotation_due_reminders(date);
DROP FUNCTION private.rotation_deadline(date);

-- Welche Erinnerungen (2 Tage, 1 Tag, 2 Stunden vorher) sind schon fällig?
CREATE FUNCTION private.rotation_due_reminders(p_deadline timestamptz)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(stage.name), '{}')
  FROM (VALUES ('2d', interval '2 days'), ('1d', interval '1 day'), ('2h', interval '2 hours')) AS stage(name, lead_time)
  WHERE p_deadline IS NOT NULL AND now() >= p_deadline - stage.lead_time;
$$;

-- Läuft alle 15 Minuten per pg_cron. Pro Lauf höchstens eine Erinnerung (die knappste fällige).
CREATE OR REPLACE FUNCTION private.send_rotation_deadline_reminders()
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
  IF NOT FOUND OR now() >= current_rotation.submit_until THEN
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

CREATE FUNCTION public.start_rotation(p_member_id uuid, p_submit_until timestamptz)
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
  IF p_submit_until IS NULL OR p_submit_until <= now() THEN
    RAISE EXCEPTION 'Die Frist muss in der Zukunft liegen.';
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
CREATE FUNCTION public.set_rotation_submit_until(p_member_id uuid, p_submit_until timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF p_submit_until <= now() THEN
    RAISE EXCEPTION 'Die Frist muss in der Zukunft liegen.';
  END IF;
  UPDATE public.rotations SET submit_until = p_submit_until, deadline_reminders = private.rotation_due_reminders(p_submit_until)
    WHERE id = private.require_rotation() AND status = 'collecting';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Die Frist lässt sich nur ändern, solange Vorschläge gesammelt werden.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.send_rotation_deadline_reminders() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.start_rotation(uuid, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_rotation_submit_until(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_rotation(uuid, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rotation_submit_until(uuid, timestamptz) TO authenticated;
