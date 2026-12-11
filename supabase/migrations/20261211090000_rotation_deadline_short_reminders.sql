-- Zusätzliche Frist-Erinnerungen 1 Stunde und 30 Minuten vorher (bisher 2 Tage, 1 Tag, 2 Stunden).
-- Der pg_cron-Job läuft weiter alle 15 Minuten; pro Lauf geht höchstens die knappste fällige Erinnerung raus.

CREATE OR REPLACE FUNCTION private.rotation_due_reminders(p_deadline timestamptz)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(stage.name), '{}')
  FROM (VALUES ('2d', interval '2 days'), ('1d', interval '1 day'), ('2h', interval '2 hours'),
               ('1h', interval '1 hour'), ('30m', interval '30 minutes')) AS stage(name, lead_time)
  WHERE p_deadline IS NOT NULL AND now() >= p_deadline - stage.lead_time;
$$;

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
  stage := (SELECT name FROM unnest(ARRAY['30m', '1h', '2h', '1d', '2d']) AS name
            WHERE name = ANY(due) AND NOT name = ANY(current_rotation.deadline_reminders) LIMIT 1);
  IF stage IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.rotations SET deadline_reminders = due WHERE id = current_rotation.id;
  PERFORM private.notify_push('rotation_deadline', current_rotation.id::text || ':' || stage);
END;
$$;
REVOKE ALL ON FUNCTION private.send_rotation_deadline_reminders() FROM PUBLIC;
