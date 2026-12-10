-- Kontaktdaten der Restaurants (Telefon, Website, Öffnungszeiten) für „Jetzt anrufen“.
-- Gespeichert pro Restaurant, nicht pro Fressung: Schlüssel ist „Name|Ort“ (klein geschrieben,
-- Leerzeichen zusammengefasst), den die App bildet. So teilen sich Vorschläge, Merkliste-Einträge
-- und alle Fressungen im selben Restaurant dieselben Daten, ohne dass etwas kopiert werden muss.
-- 1. Tabelle restaurant_contacts, lesbar für das Gruppenkonto.
-- 2. RPC set_restaurant_contact: einziger Schreibweg.
--    source = 'osm': Ergebnis der automatischen OpenStreetMap-Suche (auch „nichts gefunden“,
--      damit die App nicht bei jedem Öffnen neu sucht). Überschreibt nie manuell eingetragene Daten.
--    source = 'manual': von Hand eingetragen oder korrigiert, gewinnt immer.

CREATE TABLE IF NOT EXISTS public.restaurant_contacts (
  place_key text PRIMARY KEY CHECK (char_length(place_key) BETWEEN 1 AND 500),
  phone text CHECK (phone IS NULL OR char_length(phone) BETWEEN 3 AND 40),
  website text CHECK (website IS NULL OR (char_length(website) <= 500 AND website ~* '^https?://')),
  opening_hours text CHECK (opening_hours IS NULL OR char_length(opening_hours) <= 500),
  source text NOT NULL CHECK (source IN ('osm', 'manual')),
  osm_ref text CHECK (osm_ref IS NULL OR osm_ref ~ '^(node|way|relation)/[0-9]+$'),
  updated_by_member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurant_contacts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.restaurant_contacts TO authenticated;

DROP POLICY IF EXISTS restaurant_contacts_group_read ON public.restaurant_contacts;
CREATE POLICY restaurant_contacts_group_read ON public.restaurant_contacts
  FOR SELECT TO authenticated USING (private.is_group_account());

CREATE OR REPLACE FUNCTION public.set_restaurant_contact(
  p_member_id uuid,
  p_place_key text,
  p_phone text,
  p_website text,
  p_opening_hours text,
  p_source text,
  p_osm_ref text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);

  IF p_source NOT IN ('osm', 'manual') THEN
    RAISE EXCEPTION 'Invalid source.';
  END IF;

  INSERT INTO public.restaurant_contacts AS contact
      (place_key, phone, website, opening_hours, source, osm_ref, updated_by_member_id, updated_at)
    VALUES (
      p_place_key,
      NULLIF(btrim(p_phone), ''),
      NULLIF(btrim(p_website), ''),
      NULLIF(btrim(p_opening_hours), ''),
      p_source,
      NULLIF(btrim(p_osm_ref), ''),
      p_member_id,
      now()
    )
    ON CONFLICT (place_key) DO UPDATE
      SET phone = EXCLUDED.phone,
          website = EXCLUDED.website,
          opening_hours = EXCLUDED.opening_hours,
          source = EXCLUDED.source,
          osm_ref = COALESCE(EXCLUDED.osm_ref, contact.osm_ref),
          updated_by_member_id = EXCLUDED.updated_by_member_id,
          updated_at = now()
      -- Automatische Suche überschreibt keine Handeingaben.
      WHERE EXCLUDED.source = 'manual' OR contact.source = 'osm';
END;
$$;

REVOKE ALL ON FUNCTION public.set_restaurant_contact(uuid, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_restaurant_contact(uuid, text, text, text, text, text, text) TO authenticated;
