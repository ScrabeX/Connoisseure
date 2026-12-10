-- Ein Foto pro Bewertung.
-- Fotos liegen im privaten Storage-Bucket "rating-photos" unter <meal_id>/<member_id>-<zeit>.jpg.
-- Nur das angemeldete Gruppen-Konto darf sie lesen und hochladen; die App zeigt sie über
-- kurzlebige signierte URLs an. Die Datei wird im Browser verkleinert (ca. 1600 px, JPEG).

ALTER TABLE public.ratings ADD COLUMN IF NOT EXISTS photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('rating-photos', 'rating-photos', false, 3145728, ARRAY['image/jpeg', 'image/webp', 'image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS rating_photos_select ON storage.objects;
CREATE POLICY rating_photos_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'rating-photos' AND private.is_group_account());

DROP POLICY IF EXISTS rating_photos_insert ON storage.objects;
CREATE POLICY rating_photos_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'rating-photos' AND private.is_group_account());

-- Löschen nur für Dateien, die (noch) keiner Bewertung zugeordnet sind,
-- damit die App nach einem fehlgeschlagenen Speichern aufräumen kann.
DROP POLICY IF EXISTS rating_photos_delete_orphans ON storage.objects;
CREATE POLICY rating_photos_delete_orphans ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'rating-photos'
    AND private.is_group_account()
    AND NOT EXISTS (SELECT 1 FROM public.ratings r WHERE r.photo_path = storage.objects.name)
  );

-- Hängt ein bereits hochgeladenes Foto an die eigene Bewertung. Pro Bewertung genau ein Foto.
CREATE OR REPLACE FUNCTION public.set_meal_rating_photo(p_meal_id uuid, p_member_id uuid, p_photo_path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);

  IF p_photo_path IS NULL OR p_photo_path NOT LIKE p_meal_id::text || '/' || p_member_id::text || '-%' THEN
    RAISE EXCEPTION 'Invalid photo path.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects WHERE bucket_id = 'rating-photos' AND name = p_photo_path
  ) THEN
    RAISE EXCEPTION 'Photo was not uploaded.';
  END IF;

  UPDATE public.ratings
    SET photo_path = p_photo_path
    WHERE meal_id = p_meal_id AND member_id = p_member_id AND photo_path IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rating was not found or already has a photo.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_meal_rating_photo(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_meal_rating_photo(uuid, uuid, text) TO authenticated;
