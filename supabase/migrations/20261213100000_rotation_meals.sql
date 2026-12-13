-- Statistik: Welche Fressungen gehören zu welcher Rotation? Liefert alle Rotationen (neueste zuerst)
-- mit den IDs ihrer Fressungen, damit die App auch frühere Rotationen auswerten kann.
CREATE OR REPLACE FUNCTION public.get_rotation_meals(p_member_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('number', r.number, 'meal_ids', r.meal_ids) ORDER BY r.number DESC)
      FROM (SELECT rotation.number, coalesce(jsonb_agg(entry.meal_id) FILTER (WHERE entry.meal_id IS NOT NULL), '[]'::jsonb) AS meal_ids
              FROM public.rotations AS rotation
              LEFT JOIN public.rotation_entries AS entry ON entry.rotation_id = rotation.id
             GROUP BY rotation.number) AS r
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_rotation_meals(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_rotation_meals(uuid) TO authenticated;
