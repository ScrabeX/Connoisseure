-- Push-Benachrichtigungen (Web Push, auch für die iPhone-Home-Bildschirm-App ab iOS 16.4).
--
-- Ablauf: Ein Trigger meldet ein Ereignis per pg_net an die Edge Function "push".
-- Die Funktion lädt mit dem Service-Role-Key, wer benachrichtigt werden soll, und
-- verschickt die Nachrichten mit dem VAPID-Schlüssel.
--
-- Voraussetzungen, bevor diese Datei läuft (siehe README, Abschnitt Push-Benachrichtigungen):
--   * In Vault zwei Secrets anlegen:
--       push_function_url    = https://<projekt>.supabase.co/functions/v1/push
--       push_webhook_secret  = derselbe zufällige Text wie das Function-Secret PUSH_WEBHOOK_SECRET
--   Fehlen sie, laufen alle Aktionen der App normal weiter, es wird nur nichts verschickt.

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  endpoint text PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  events text[] NOT NULL DEFAULT ARRAY['meal_created', 'vote_started', 'rating_needed', 'meal_completed'],
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_member_idx ON public.push_subscriptions (member_id);

-- Kein direkter Zugriff für das Gruppen-Konto: Alle teilen sich einen Login, daher
-- soll niemand die Geräte-Endpunkte der anderen auslesen können. Zugriff nur per RPC.
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION private.valid_push_events(p_events text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(array_agg(DISTINCT e ORDER BY e), ARRAY[]::text[])
    FROM unnest(p_events) AS e
   WHERE e IN ('meal_created', 'vote_started', 'rating_needed', 'meal_completed');
$$;

-- Registriert (oder aktualisiert) das Gerät. p_events = NULL behält die bisherige Auswahl.
CREATE OR REPLACE FUNCTION public.save_push_subscription(
  p_member_id uuid,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_events text[] DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saved_events text[];
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF p_endpoint IS NULL OR p_endpoint !~ '^https://' OR length(p_endpoint) > 1000
     OR coalesce(p_p256dh, '') = '' OR coalesce(p_auth, '') = '' THEN
    RAISE EXCEPTION 'Invalid push subscription.';
  END IF;

  INSERT INTO public.push_subscriptions (endpoint, member_id, p256dh, auth, events, user_agent)
  VALUES (
    p_endpoint, p_member_id, p_p256dh, p_auth,
    coalesce(private.valid_push_events(p_events), ARRAY['meal_created', 'vote_started', 'rating_needed', 'meal_completed']),
    left(p_user_agent, 300)
  )
  ON CONFLICT (endpoint) DO UPDATE
    SET member_id = EXCLUDED.member_id,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        events = CASE WHEN p_events IS NULL THEN public.push_subscriptions.events ELSE EXCLUDED.events END,
        user_agent = coalesce(EXCLUDED.user_agent, public.push_subscriptions.user_agent),
        updated_at = now()
  RETURNING events INTO saved_events;
  RETURN saved_events;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_group_account() THEN
    RAISE EXCEPTION 'Only group members may change notifications.';
  END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = p_endpoint;
END;
$$;

-- Meldet ein Ereignis an die Edge Function. Darf niemals die eigentliche Aktion
-- (Fressung anlegen, Bewertung speichern, ...) scheitern lassen.
CREATE OR REPLACE FUNCTION private.notify_push(p_type text, p_id text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  function_url text;
  webhook_secret text;
BEGIN
  SELECT decrypted_secret INTO function_url FROM vault.decrypted_secrets WHERE name = 'push_function_url';
  SELECT decrypted_secret INTO webhook_secret FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';
  IF function_url IS NULL OR webhook_secret IS NULL THEN
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := function_url,
    body := jsonb_build_object('type', p_type, 'id', p_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', webhook_secret),
    timeout_milliseconds := 10000
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Push notification could not be queued: %', SQLERRM;
END;
$$;
REVOKE ALL ON FUNCTION private.notify_push(text, text) FROM PUBLIC;

-- Testnachricht an genau dieses Gerät (Knopf in der App).
CREATE OR REPLACE FUNCTION public.send_push_test(p_member_id uuid, p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  IF NOT EXISTS (SELECT 1 FROM public.push_subscriptions WHERE endpoint = p_endpoint AND member_id = p_member_id) THEN
    RAISE EXCEPTION 'This device is not registered for notifications.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name IN ('push_function_url', 'push_webhook_secret') HAVING count(*) = 2) THEN
    RAISE EXCEPTION 'Push sending is not configured yet.';
  END IF;
  PERFORM private.notify_push('test', p_endpoint);
END;
$$;

REVOKE ALL ON FUNCTION public.save_push_subscription(uuid, text, text, text, text[], text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_push_subscription(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.send_push_test(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(uuid, text, text, text, text[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_push_test(uuid, text) TO authenticated;

-- Trigger: neue Fressung, gestartete Fressung (= bitte bewerten), abgeschlossene Fressung.
CREATE OR REPLACE FUNCTION private.push_on_meal_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM private.notify_push('meal_created', NEW.id::text);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'running' THEN
      PERFORM private.notify_push('rating_needed', NEW.id::text);
    ELSIF NEW.status = 'completed' THEN
      PERFORM private.notify_push('meal_completed', NEW.id::text);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS push_on_meal_insert ON public.meals;
CREATE TRIGGER push_on_meal_insert
  AFTER INSERT ON public.meals
  FOR EACH ROW EXECUTE FUNCTION private.push_on_meal_change();

DROP TRIGGER IF EXISTS push_on_meal_status ON public.meals;
CREATE TRIGGER push_on_meal_status
  AFTER UPDATE OF status ON public.meals
  FOR EACH ROW EXECUTE FUNCTION private.push_on_meal_change();

CREATE OR REPLACE FUNCTION private.push_on_vote_started()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.notify_push('vote_started', NEW.id::text);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS push_on_vote_started ON public.decision_rounds;
CREATE TRIGGER push_on_vote_started
  AFTER INSERT ON public.decision_rounds
  FOR EACH ROW EXECUTE FUNCTION private.push_on_vote_started();

-- Tägliche Erinnerung (18 Uhr Winterzeit / 19 Uhr Sommerzeit) an alle, die bei einer
-- laufenden Fressung dabei waren und seit mindestens 20 Stunden noch nicht bewertet haben.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('push-rating-reminder', '0 17 * * *', $$SELECT private.notify_push('rating_reminder')$$);
