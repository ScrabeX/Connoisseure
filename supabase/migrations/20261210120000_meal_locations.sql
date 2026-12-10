-- Standorte der Fressungen für die Karte.
-- 1. Spalten latitude/longitude an public.meals (beide leer oder beide gültig).
-- 2. Trigger: Neue Fressungen übernehmen die Koordinaten automatisch aus dem OSM-Kartenlink
--    (?mlat=..&mlon=..), den die Restaurantsuche der App erzeugt. Das gilt auch für Fressungen,
--    die per Abstimmung/Zufall aus der Merkliste entstehen.
-- 3. Einmaliges Nachtragen für alle vorhandenen Fressungen mit solchem Link.
-- 4. RPC set_meal_location: Die App trägt Standorte nach, die sie aus anderen Kartenlinks
--    gelesen oder über OpenStreetMap gesucht hat. Sie füllt nur leere Felder, überschreibt also nichts.

ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS longitude double precision;

ALTER TABLE public.meals DROP CONSTRAINT IF EXISTS meals_location_valid;
ALTER TABLE public.meals ADD CONSTRAINT meals_location_valid CHECK (
  (latitude IS NULL AND longitude IS NULL)
  OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);

CREATE OR REPLACE FUNCTION private.meal_location_from_maps_url()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  lat double precision;
  lon double precision;
BEGIN
  IF NEW.latitude IS NULL AND NEW.longitude IS NULL AND NEW.maps_url IS NOT NULL THEN
    lat := substring(NEW.maps_url FROM '[?&]mlat=(-?[0-9]{1,2}(?:\.[0-9]+)?)')::double precision;
    lon := substring(NEW.maps_url FROM '[?&]mlon=(-?[0-9]{1,3}(?:\.[0-9]+)?)')::double precision;
    IF lat BETWEEN -90 AND 90 AND lon BETWEEN -180 AND 180 THEN
      NEW.latitude := lat;
      NEW.longitude := lon;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS meals_location_from_maps_url ON public.meals;
CREATE TRIGGER meals_location_from_maps_url
  BEFORE INSERT OR UPDATE OF maps_url ON public.meals
  FOR EACH ROW EXECUTE FUNCTION private.meal_location_from_maps_url();

-- Vorhandene Fressungen mit OSM-Link nachtragen.
UPDATE public.meals
  SET latitude = substring(maps_url FROM '[?&]mlat=(-?[0-9]{1,2}(?:\.[0-9]+)?)')::double precision,
      longitude = substring(maps_url FROM '[?&]mlon=(-?[0-9]{1,3}(?:\.[0-9]+)?)')::double precision
  WHERE latitude IS NULL
    AND maps_url ~ '[?&]mlat=-?[0-9]{1,2}(\.[0-9]+)?'
    AND maps_url ~ '[?&]mlon=-?[0-9]{1,3}(\.[0-9]+)?'
    AND substring(maps_url FROM '[?&]mlat=(-?[0-9]{1,2}(?:\.[0-9]+)?)')::double precision BETWEEN -90 AND 90
    AND substring(maps_url FROM '[?&]mlon=(-?[0-9]{1,3}(?:\.[0-9]+)?)')::double precision BETWEEN -180 AND 180;

CREATE OR REPLACE FUNCTION public.set_meal_location(
  p_meal_id uuid,
  p_member_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);

  IF p_latitude IS NULL OR p_longitude IS NULL
    OR p_latitude NOT BETWEEN -90 AND 90 OR p_longitude NOT BETWEEN -180 AND 180 THEN
    RAISE EXCEPTION 'Invalid location.';
  END IF;

  -- Nur leere Standorte füllen: ein einmal gesetzter Standort bleibt.
  UPDATE public.meals
    SET latitude = p_latitude, longitude = p_longitude
    WHERE id = p_meal_id AND latitude IS NULL AND longitude IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.set_meal_location(uuid, uuid, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_meal_location(uuid, uuid, double precision, double precision) TO authenticated;
