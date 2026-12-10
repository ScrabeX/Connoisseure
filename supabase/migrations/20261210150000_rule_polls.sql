-- Regel-Abstimmungen: Die Gruppe stimmt in der App über Regeln ab (z. B. wie die
-- Fressungs-Rotation mit Ausnahmefällen umgeht), statt das per WhatsApp zu sammeln.
-- Eine Abstimmung hat Fragen, jede Frage feste Optionen (A, B, C …). Jede Person
-- hat pro Frage höchstens eine Stimme, die sie ändern oder zurücknehmen kann, und
-- kann Anmerkungen schreiben. Geschrieben wird nur über die RPCs unten.

CREATE TABLE public.rule_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by_member_id uuid REFERENCES public.members(id) ON DELETE SET NULL
);

CREATE TABLE public.rule_poll_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.rule_polls(id) ON DELETE CASCADE,
  position integer NOT NULL,
  section text NOT NULL,
  code text NOT NULL,
  title text NOT NULL,
  description text,
  UNIQUE (poll_id, position)
);

CREATE TABLE public.rule_poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.rule_poll_questions(id) ON DELETE CASCADE,
  position integer NOT NULL,
  label text NOT NULL,
  body text NOT NULL,
  UNIQUE (question_id, position)
);

CREATE TABLE public.rule_poll_votes (
  question_id uuid NOT NULL REFERENCES public.rule_poll_questions(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.rule_poll_options(id) ON DELETE CASCADE,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, member_id)
);

CREATE TABLE public.rule_poll_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.rule_poll_questions(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX rule_poll_questions_poll_idx ON public.rule_poll_questions (poll_id, position);
CREATE INDEX rule_poll_options_question_idx ON public.rule_poll_options (question_id, position);
CREATE INDEX rule_poll_comments_question_idx ON public.rule_poll_comments (question_id, created_at);

ALTER TABLE public.rule_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_poll_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_poll_comments ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.rule_polls, public.rule_poll_questions, public.rule_poll_options,
  public.rule_poll_votes, public.rule_poll_comments TO authenticated;

CREATE POLICY rule_polls_group_read ON public.rule_polls
  FOR SELECT TO authenticated USING (private.is_group_account());
CREATE POLICY rule_poll_questions_group_read ON public.rule_poll_questions
  FOR SELECT TO authenticated USING (private.is_group_account());
CREATE POLICY rule_poll_options_group_read ON public.rule_poll_options
  FOR SELECT TO authenticated USING (private.is_group_account());
CREATE POLICY rule_poll_votes_group_read ON public.rule_poll_votes
  FOR SELECT TO authenticated USING (private.is_group_account());
CREATE POLICY rule_poll_comments_group_read ON public.rule_poll_comments
  FOR SELECT TO authenticated USING (private.is_group_account());

-- Gibt die Abstimmung einer Frage zurück und bricht ab, wenn sie geschlossen ist.
CREATE FUNCTION private.assert_rule_question_open(p_question_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.rule_poll_questions AS question
    JOIN public.rule_polls AS poll ON poll.id = question.poll_id
    WHERE question.id = p_question_id AND poll.status = 'open'
  ) THEN
    RAISE EXCEPTION 'This poll is closed or the question was not found.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.assert_rule_question_open(uuid) FROM PUBLIC;

CREATE FUNCTION public.cast_rule_poll_vote(p_question_id uuid, p_member_id uuid, p_option_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.assert_rule_question_open(p_question_id);
  IF NOT EXISTS (SELECT 1 FROM public.rule_poll_options WHERE id = p_option_id AND question_id = p_question_id) THEN
    RAISE EXCEPTION 'This option does not belong to the question.';
  END IF;
  INSERT INTO public.rule_poll_votes (question_id, member_id, option_id)
  VALUES (p_question_id, p_member_id, p_option_id)
  ON CONFLICT (question_id, member_id)
  DO UPDATE SET option_id = EXCLUDED.option_id, voted_at = now();
END;
$$;

CREATE FUNCTION public.clear_rule_poll_vote(p_question_id uuid, p_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.assert_rule_question_open(p_question_id);
  DELETE FROM public.rule_poll_votes WHERE question_id = p_question_id AND member_id = p_member_id;
END;
$$;

CREATE FUNCTION public.add_rule_poll_comment(p_question_id uuid, p_member_id uuid, p_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  created_id uuid;
  cleaned text := btrim(coalesce(p_body, ''));
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.assert_rule_question_open(p_question_id);
  IF char_length(cleaned) = 0 OR char_length(cleaned) > 1000 THEN
    RAISE EXCEPTION 'A comment needs between 1 and 1000 characters.';
  END IF;
  INSERT INTO public.rule_poll_comments (question_id, member_id, body)
  VALUES (p_question_id, p_member_id, cleaned)
  RETURNING id INTO created_id;
  RETURN created_id;
END;
$$;

-- Nur eigene Anmerkungen lassen sich löschen.
CREATE FUNCTION public.delete_rule_poll_comment(p_comment_id uuid, p_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  DELETE FROM public.rule_poll_comments WHERE id = p_comment_id AND member_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only your own comments can be deleted.';
  END IF;
END;
$$;

-- Jedes aktive Mitglied darf eine Abstimmung schließen oder wieder öffnen.
CREATE FUNCTION public.set_rule_poll_status(p_poll_id uuid, p_member_id uuid, p_open boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  UPDATE public.rule_polls
    SET status = CASE WHEN p_open THEN 'open' ELSE 'closed' END,
        closed_at = CASE WHEN p_open THEN NULL ELSE now() END,
        closed_by_member_id = CASE WHEN p_open THEN NULL ELSE p_member_id END
    WHERE id = p_poll_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Poll was not found.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.cast_rule_poll_vote(uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clear_rule_poll_vote(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_rule_poll_comment(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_rule_poll_comment(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_rule_poll_status(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cast_rule_poll_vote(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_rule_poll_vote(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_rule_poll_comment(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_rule_poll_comment(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rule_poll_status(uuid, uuid, boolean) TO authenticated;

-- ---- Erste Abstimmung: Ausnahmefälle der Fressungs-Rotation ----

CREATE FUNCTION pg_temp.add_rule_question(
  p_poll_id uuid, p_position integer, p_section text, p_code text,
  p_title text, p_description text, p_options text[]
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_question_id uuid;
  i integer;
BEGIN
  INSERT INTO public.rule_poll_questions (poll_id, position, section, code, title, description)
  VALUES (p_poll_id, p_position, p_section, p_code, p_title, p_description)
  RETURNING id INTO v_question_id;
  FOR i IN 1 .. array_length(p_options, 1) LOOP
    INSERT INTO public.rule_poll_options (question_id, position, label, body)
    VALUES (v_question_id, i, chr(64 + i), p_options[i]);
  END LOOP;
END;
$$;

DO $$
DECLARE
  poll uuid;
  s1 constant text := '1. Vorschlag ist nicht machbar';
  s2 constant text := '2. Gezogene Person kann nicht';
  s3 constant text := '3. Jemand kommt neu dazu oder steigt aus';
  s4 constant text := '4. Doppelte oder wiederholte Vorschläge';
  s5 constant text := '5. Kein Vorschlag abgegeben';
  s6 constant text := '6. Fressung fällt aus oder findet mit wenigen statt';
  s7 constant text := '7. Ablauf und Timing';
BEGIN
  INSERT INTO public.rule_polls (title, description)
  VALUES (
    'Fressungs-Rotation: Ausnahmefälle',
    'Grundregel: Alle geben in der Bewerbungsphase einen festen Vorschlag ab. Dann wird per Zufall gezogen, wer dran ist; wer dran war, ist bis zum Ende der Rotation raus. Bleibt nur noch eine Person, ist sie automatisch dran, danach beginnt eine neue Rotation. Stimmt hier ab, wie wir mit den Ausnahmefällen umgehen.'
  )
  RETURNING id INTO poll;

  PERFORM pg_temp.add_rule_question(poll, 1, s1, '1a', 'Kein Tisch frei oder Ruhetag am Wunschtermin',
    'Ein vorübergehendes Problem: Das Restaurant gibt es, es klappt nur gerade nicht.', ARRAY[
    'Der Termin wird verschoben. Die Person bleibt dran und behält ihren Vorschlag.',
    'Die Person kommt zurück in den Topf und behält ihren Vorschlag. Es wird neu gezogen.',
    'Die Person bleibt dran, darf aber ein Ersatzrestaurant nennen.']);
  PERFORM pg_temp.add_rule_question(poll, 2, s1, '1b', 'Restaurant gibt es nicht mehr oder ist dauerhaft geschlossen',
    NULL, ARRAY[
    'Die Person nennt sofort einen Ersatz und bleibt dran.',
    'Die Person nennt einen Ersatz, kommt aber zurück in den Topf. Es wird neu gezogen.']);
  PERFORM pg_temp.add_rule_question(poll, 3, s1, '1c', 'Gruppe hält den Vorschlag für ungeeignet',
    'Zum Beispiel: zu weit weg, zu teuer, für die Gruppe zu klein oder ungeeignet für jemanden mit Unverträglichkeit.', ARRAY[
    'Veto per Mehrheit. Bei Veto darf die Person einen neuen Vorschlag machen und bleibt dran.',
    'Feste Kriterien vorab (z. B. maximale Anfahrt, Preisrahmen). Vorschläge werden schon in der Bewerbungsphase geprüft.',
    'Ein Veto ist nur bis zum Ende der Bewerbungsphase möglich. Danach gilt jeder Vorschlag.']);
  PERFORM pg_temp.add_rule_question(poll, 4, s1, '1d', 'Wer stellt fest, dass etwas nicht machbar ist?',
    NULL, ARRAY[
    'Die gezogene Person selbst, mit Nachweis (z. B. Screenshot der Absage).',
    'Jedes Mitglied darf es melden. Die Gruppe bestätigt per Mehrheit.']);

  PERFORM pg_temp.add_rule_question(poll, 5, s2, '2a', 'Kurzfristig verhindert, z. B. krank',
    NULL, ARRAY[
    'Die Fressung wird verschoben. Die Person bleibt dran.',
    'Die Fressung findet ohne sie statt. Sie gilt trotzdem als erledigt.',
    'Die Person kommt zurück in den Topf. Es wird neu gezogen.']);
  PERFORM pg_temp.add_rule_question(poll, 6, s2, '2b', 'Länger weg, z. B. Urlaub oder Elternzeit',
    NULL, ARRAY[
    'Die Person wird für diese Zeit pausiert und kann nicht gezogen werden.',
    'Wird sie gezogen, wird einfach neu gezogen. Sie bleibt im Topf.']);
  PERFORM pg_temp.add_rule_question(poll, 7, s2, '2c', 'Muss die vorschlagende Person überhaupt dabei sein?',
    NULL, ARRAY[
    'Ja, ohne sie keine Fressung.',
    'Nein, ihr Vorschlag zählt auch ohne sie.']);

  PERFORM pg_temp.add_rule_question(poll, 8, s3, '3a', 'Neues Mitglied mitten in der Rotation',
    NULL, ARRAY[
    'Steigt erst mit der nächsten Rotation ein.',
    'Gibt sofort einen Vorschlag ab und kommt in den aktuellen Topf.']);
  PERFORM pg_temp.add_rule_question(poll, 9, s3, '3b', 'Mitglied steigt mitten in der Rotation aus',
    NULL, ARRAY[
    'Sein Vorschlag fällt ersatzlos weg. Die Rotation wird eine Fressung kürzer.',
    'Sein Vorschlag bleibt im Topf und wird als „Gastvorschlag“ trotzdem besucht.']);

  PERFORM pg_temp.add_rule_question(poll, 10, s4, '4a', 'Zwei schlagen dasselbe Restaurant vor',
    NULL, ARRAY[
    'Wer zuerst eingereicht hat, behält es. Der andere muss etwas anderes wählen.',
    'Beides ist erlaubt. Das Restaurant wird dann eventuell zweimal besucht.',
    'Das Los entscheidet, wer es behalten darf.']);
  PERFORM pg_temp.add_rule_question(poll, 11, s4, '4b', 'Sieht man die Vorschläge der anderen während der Bewerbungsphase?',
    NULL, ARRAY[
    'Ja, alles offen. Das vermeidet Doppelungen.',
    'Nein, verdeckt bis alle abgegeben haben. Niemand orientiert sich an den anderen.']);
  PERFORM pg_temp.add_rule_question(poll, 12, s4, '4c', 'Restaurant wurde schon einmal besucht',
    NULL, ARRAY[
    'Erlaubt.',
    'Gesperrt für eine bestimmte Anzahl Rotationen.',
    'Nur neue Restaurants, die die Gruppe noch nicht kennt.']);

  PERFORM pg_temp.add_rule_question(poll, 13, s5, '5', 'Jemand verpasst die Frist der Bewerbungsphase',
    'Die Dauer der Bewerbungsphase (z. B. 7 Tage) legen wir vorher fest.', ARRAY[
    'Wer die Frist verpasst, ist in dieser Rotation raus.',
    'Nachreichen ist erlaubt, solange die Person noch nicht gezogen wäre. Nachteil: Sie kennt dann schon die anderen Vorschläge.',
    'Die Rotation startet erst, wenn alle abgegeben haben.',
    'Wer nichts abgibt, kommt trotzdem in den Topf. Wird die Person gezogen, muss sie sofort etwas vorschlagen.']);

  PERFORM pg_temp.add_rule_question(poll, 14, s6, '6a', 'Fressung wird abgesagt, z. B. zu wenige Zusagen',
    NULL, ARRAY[
    'Die Person bleibt dran. Es wird ein neuer Termin gesucht.',
    'Die Fressung gilt als erledigt. Die Person ist raus.']);
  PERFORM pg_temp.add_rule_question(poll, 15, s6, '6b', 'Nur wenige kommen',
    NULL, ARRAY[
    'Es gilt eine Mindestanzahl, z. B. 4 von 7. Kommen weniger, wird verschoben.',
    'Die Fressung zählt immer, egal wie viele kommen.']);
  PERFORM pg_temp.add_rule_question(poll, 16, s6, '6c', 'Sonder-Fressungen, z. B. Geburtstag oder Weihnachtsessen',
    NULL, ARRAY[
    'Sie laufen außerhalb der Rotation und zählen nicht.',
    'Sie ersetzen den nächsten Rotationstermin.']);
  PERFORM pg_temp.add_rule_question(poll, 17, s6, '6d', 'Längere Pause, z. B. Sommer oder Feiertage',
    NULL, ARRAY[
    'Der Topf bleibt eingefroren. Danach geht es weiter, wo man aufgehört hat.',
    'Nach einer langen Pause beginnt eine neue Rotation.']);

  PERFORM pg_temp.add_rule_question(poll, 18, s7, '7a', 'Wann wird gezogen?',
    NULL, ARRAY[
    'Direkt nach der letzten Fressung.',
    'Zu einem festen Zeitpunkt, z. B. 2 Wochen vor dem nächsten Termin.']);
  PERFORM pg_temp.add_rule_question(poll, 19, s7, '7b', 'Wer darf ziehen, und darf man neu ziehen?',
    NULL, ARRAY[
    'Jedes Mitglied darf ziehen. Das Ergebnis gilt sofort und wird nicht wiederholt.',
    'Gezogen wird nur gemeinsam, z. B. live beim Treffen.']);
  PERFORM pg_temp.add_rule_question(poll, 20, s7, '7c', 'Wer organisiert und reserviert?',
    NULL, ARRAY[
    'Immer die gezogene Person.',
    'Eine feste Person für alle Fressungen.']);
  PERFORM pg_temp.add_rule_question(poll, 21, s7, '7d', 'Übergang zwischen zwei Rotationen',
    'Die letzte Person einer Rotation könnte als erste der neuen Rotation gezogen werden und wäre dann zweimal hintereinander dran.', ARRAY[
    'Erlaubt, Zufall ist Zufall.',
    'Bei der ersten Ziehung der neuen Rotation ist sie gesperrt.']);
  PERFORM pg_temp.add_rule_question(poll, 22, s7, '7e', 'Wann startet die neue Bewerbungsphase?',
    NULL, ARRAY[
    'Nach der letzten Fressung der Rotation.',
    'Schon wenn die letzte Person feststeht, damit keine Lücke entsteht.']);
END;
$$;
