-- Die gezogene Person bestätigt ihre Fressung, sobald der Tisch reserviert ist; alle anderen bekommen Bescheid.
-- Erst danach zeigt die App „Fressung beginnen“. Wird die Fressung freigegeben (Kein Tisch, Ersatz, Veto),
-- löscht release_drawn_entry die Zeile, die Bestätigung verfällt also mit.

ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;

CREATE OR REPLACE FUNCTION public.confirm_rotation_meal(p_member_id uuid, p_meal_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.rotation_entries AS entry JOIN public.meals AS meal ON meal.id = entry.meal_id
    WHERE meal.id = p_meal_id AND entry.member_id = p_member_id AND entry.state = 'drawn' AND meal.status = 'waiting') THEN
    RAISE EXCEPTION 'Bestätigen kann nur, wer dran ist, solange die Fressung noch nicht läuft.';
  END IF;
  UPDATE public.meals SET confirmed_at = now() WHERE id = p_meal_id AND confirmed_at IS NULL;
  IF FOUND THEN
    PERFORM private.notify_push('meal_confirmed', p_meal_id::text);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_rotation_meal(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_rotation_meal(uuid, uuid) TO authenticated;
