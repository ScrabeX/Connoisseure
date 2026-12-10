-- Gastkritiker: Personen, die einmalig bei einer Fressung dabei sind und mitbewerten,
-- ohne festes Mitglied zu werden.
--
-- Ein Gast ist eine Zeile in public.members mit is_guest = true. Dadurch funktionieren
-- Bewertung, Foto und Teilnehmerliste ohne Änderungen an den bestehenden Funktionen.
-- Die App blendet Gäste in der Mitgliederauswahl, im Leaderboard und in den
-- Mitgliederstatistiken aus und markiert ihre Bewertungen mit "Gast".
-- Kommt derselbe Gast (gleicher Name) wieder, wird sein Eintrag wiederverwendet.

ALTER TABLE public.members ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT false;

-- Fügt einer laufenden Fressung einen Gast hinzu und gibt seine member_id zurück.
CREATE OR REPLACE FUNCTION public.add_meal_guest(
  p_meal_id uuid,
  p_actor_member_id uuid,
  p_display_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  guest_name text := btrim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));
  guest_id uuid;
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

  SELECT id INTO guest_id
    FROM public.members
    WHERE is_guest AND lower(btrim(display_name)) = lower(guest_name)
    ORDER BY created_at
    LIMIT 1;

  IF guest_id IS NULL THEN
    INSERT INTO public.members (display_name, is_active, is_guest)
    VALUES (guest_name, true, true)
    RETURNING id INTO guest_id;
  ELSE
    -- Gäste bleiben aktiv, damit sie bewerten und ein Foto anhängen dürfen.
    UPDATE public.members SET is_active = true WHERE id = guest_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.meal_participants WHERE meal_id = p_meal_id AND member_id = guest_id) THEN
    RAISE EXCEPTION 'This guest is already part of the meal.';
  END IF;

  INSERT INTO public.meal_participants (meal_id, member_id, selected_at)
  VALUES (p_meal_id, guest_id, now());

  RETURN guest_id;
END;
$$;

REVOKE ALL ON FUNCTION public.add_meal_guest(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_meal_guest(uuid, uuid, text) TO authenticated;
