-- Gastkritiker: Personen, die einmalig bei einer Fressung dabei sind und mitbewerten,
-- ohne festes Mitglied zu werden.
--
-- Ein Gast ist eine Zeile in public.members mit is_guest = true und is_active = false.
-- Als inaktives Mitglied zählt er nirgends mit (Rotation, Mindestbesetzung, Abstimmungen)
-- und kann keine Mitglieder-Aktionen auslösen; Teilnehmerliste, Bewertungsanzeige und
-- Abschluss funktionieren trotzdem wie bei Mitgliedern. Die App blendet
-- Gäste in der Mitgliederauswahl, im Leaderboard und in den Mitgliederstatistiken aus und
-- markiert ihre Bewertungen mit "Gast". Kommt derselbe Gast (gleicher Name) wieder, wird
-- sein Eintrag wiederverwendet.
--
-- Gäste bewerten auf ihrem eigenen Handy über einen Gastlink (…/#gast/<token>), ohne
-- Gruppen-PIN. Der Link gilt nur für diese eine Fressung, nur solange sie läuft und nur bis
-- der Gast bewertet hat. Die beiden Gast-RPCs sind deshalb auch für "anon" freigegeben und
-- prüfen ausschließlich den (nicht erratbaren) Token.

ALTER TABLE public.members ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT false;
-- Falls eine frühere Fassung dieser Migration Gäste aktiv angelegt hat.
UPDATE public.members SET is_active = false WHERE is_guest AND is_active;

CREATE TABLE IF NOT EXISTS public.meal_guest_links (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_id uuid NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meal_id, member_id)
);

-- Kein direkter Zugriff: Tokens gibt es nur über die RPCs unten.
ALTER TABLE public.meal_guest_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.meal_guest_links FROM anon, authenticated;

-- Gibt den Gastlink-Token für einen Gast einer laufenden Fressung zurück (legt ihn bei Bedarf an).
CREATE OR REPLACE FUNCTION public.meal_guest_link(
  p_meal_id uuid,
  p_guest_id uuid,
  p_actor_member_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  link_token uuid;
BEGIN
  IF NOT private.is_group_account() THEN
    RAISE EXCEPTION 'Only group members may share a guest link.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.members WHERE id = p_actor_member_id AND is_active AND NOT is_guest) THEN
    RAISE EXCEPTION 'The selected member is not active.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.meal_participants AS p
    JOIN public.members AS m ON m.id = p.member_id
    JOIN public.meals AS meal ON meal.id = p.meal_id
    WHERE p.meal_id = p_meal_id AND p.member_id = p_guest_id AND m.is_guest AND meal.status::text = 'running'
  ) THEN
    RAISE EXCEPTION 'Guest is not part of this running meal.';
  END IF;

  INSERT INTO public.meal_guest_links (meal_id, member_id)
  VALUES (p_meal_id, p_guest_id)
  ON CONFLICT (meal_id, member_id) DO NOTHING;

  SELECT token INTO link_token FROM public.meal_guest_links WHERE meal_id = p_meal_id AND member_id = p_guest_id;
  RETURN link_token;
END;
$$;

REVOKE ALL ON FUNCTION public.meal_guest_link(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.meal_guest_link(uuid, uuid, uuid) TO authenticated;

-- Fügt einer laufenden Fressung einen Gast hinzu. Gibt die member_id des Gasts und den Token
-- für seinen Gastlink zurück.
DROP FUNCTION IF EXISTS public.add_meal_guest(uuid, uuid, text);
CREATE FUNCTION public.add_meal_guest(
  p_meal_id uuid,
  p_actor_member_id uuid,
  p_display_name text
)
RETURNS TABLE (guest_id uuid, link_token uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  guest_name text := btrim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));
  new_guest_id uuid;
  meal_status text;
BEGIN
  IF NOT private.is_group_account() THEN
    RAISE EXCEPTION 'Only group members may add a guest.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.members
    WHERE id = p_actor_member_id AND is_active AND NOT is_guest
  ) THEN
    RAISE EXCEPTION 'The selected member is not active.';
  END IF;

  IF char_length(guest_name) = 0 OR char_length(guest_name) > 60 THEN
    RAISE EXCEPTION 'Guest name must be 1 to 60 characters.';
  END IF;

  SELECT status::text INTO meal_status FROM public.meals WHERE id = p_meal_id FOR UPDATE;
  IF NOT FOUND OR meal_status <> 'running' THEN
    RAISE EXCEPTION 'Guests can only be added to a running meal.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.members
    WHERE NOT is_guest AND lower(btrim(display_name)) = lower(guest_name)
  ) THEN
    RAISE EXCEPTION 'A member with this name already exists.';
  END IF;

  SELECT id INTO new_guest_id
    FROM public.members
    WHERE is_guest AND lower(btrim(display_name)) = lower(guest_name)
    ORDER BY created_at
    LIMIT 1;

  IF new_guest_id IS NULL THEN
    INSERT INTO public.members (display_name, is_active, is_guest)
    VALUES (guest_name, false, true)
    RETURNING id INTO new_guest_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.meal_participants WHERE meal_id = p_meal_id AND member_id = new_guest_id) THEN
    RAISE EXCEPTION 'This guest is already part of the meal.';
  END IF;

  INSERT INTO public.meal_participants (meal_id, member_id, selected_at)
  VALUES (p_meal_id, new_guest_id, now());

  guest_id := new_guest_id;
  link_token := public.meal_guest_link(p_meal_id, new_guest_id, p_actor_member_id);
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.add_meal_guest(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_meal_guest(uuid, uuid, text) TO authenticated;

-- Gastseite: was der Gast über seinen Link sehen darf.
CREATE OR REPLACE FUNCTION public.guest_meal(p_token uuid)
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT json_build_object(
    'guest_name', m.display_name,
    'restaurant_name', meal.restaurant_name,
    'place', meal.place,
    'status', meal.status::text,
    'has_rated', EXISTS (SELECT 1 FROM public.ratings r WHERE r.meal_id = l.meal_id AND r.member_id = l.member_id)
  )
  FROM public.meal_guest_links AS l
  JOIN public.members AS m ON m.id = l.member_id
  JOIN public.meals AS meal ON meal.id = l.meal_id
  WHERE l.token = p_token;
$$;

REVOKE ALL ON FUNCTION public.guest_meal(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_meal(uuid) TO anon, authenticated;

-- Bewertung über den Gastlink. Schließt die Fressung ab, wenn danach alle bewertet haben.
CREATE OR REPLACE FUNCTION public.submit_guest_rating(
  p_token uuid,
  p_food numeric,
  p_service numeric,
  p_ambience numeric,
  p_value_for_money numeric,
  p_comment text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  link public.meal_guest_links%ROWTYPE;
  meal_status text;
  clean_comment text := btrim(coalesce(p_comment, ''));
BEGIN
  SELECT * INTO link FROM public.meal_guest_links WHERE token = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Guest link is not valid.';
  END IF;

  SELECT status::text INTO meal_status FROM public.meals WHERE id = link.meal_id FOR UPDATE;
  IF meal_status IS DISTINCT FROM 'running' THEN
    RAISE EXCEPTION 'Meal is not running anymore.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.ratings WHERE meal_id = link.meal_id AND member_id = link.member_id) THEN
    RAISE EXCEPTION 'Already rated.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY[p_food, p_service, p_ambience, p_value_for_money]) AS v(value)
    WHERE value IS NULL OR value < 0 OR value > 5 OR value * 2 <> floor(value * 2)
  ) THEN
    RAISE EXCEPTION 'Ratings must be between 0 and 5 in steps of 0.5.';
  END IF;

  IF char_length(clean_comment) = 0 OR char_length(clean_comment) > 2000 THEN
    RAISE EXCEPTION 'A comment is required.';
  END IF;

  INSERT INTO public.ratings (meal_id, member_id, food, service, ambience, value_for_money, comment, rated_at)
  VALUES (link.meal_id, link.member_id, p_food, p_service, p_ambience, p_value_for_money, clean_comment, now());

  UPDATE public.meals
     SET status = 'completed', completed_at = now()
   WHERE id = link.meal_id
     AND NOT EXISTS (
       SELECT 1 FROM public.meal_participants AS p
       WHERE p.meal_id = link.meal_id
         AND NOT EXISTS (SELECT 1 FROM public.ratings r WHERE r.meal_id = p.meal_id AND r.member_id = p.member_id)
     );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_guest_rating(uuid, numeric, numeric, numeric, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_guest_rating(uuid, numeric, numeric, numeric, numeric, text) TO anon, authenticated;
