-- „Kein Tisch / Ruhetag“ (1a): Die Person kommt zurück in den Topf, wird aber beim direkt folgenden
-- Neuziehen übersprungen (wie Nachzügler, rotation_entries.late). Ab der Ziehung danach ist sie wieder dabei.
-- Ist sonst niemand mehr im Topf, wird sie trotzdem gezogen.
-- Umgesetzt als gezielter Patch der aktuellen Funktionen (siehe 20261211110000_rotation_deadline_binding.sql).

CREATE OR REPLACE FUNCTION pg_temp.patch(p_fn text, p_pairs text[])
RETURNS void LANGUAGE plpgsql AS $p$
DECLARE d text; i int;
BEGIN
  d := pg_get_functiondef(p_fn::regprocedure);
  FOR i IN 1 .. array_length(p_pairs, 1) BY 2 LOOP
    IF position(p_pairs[i] IN d) = 0 THEN RAISE EXCEPTION 'patch % not found in %', i, p_fn; END IF;
    d := replace(d, p_pairs[i], p_pairs[i + 1]);
  END LOOP;
  EXECUTE d;
END $p$;

SELECT pg_temp.patch('private.resolve_rotation_report(uuid)', ARRAY[
$a$    PERFORM private.release_drawn_entry(report.entry_id, CASE WHEN report.kind = 'no_table' THEN 'pot' ELSE 'replace' END);$a$,
$b$    PERFORM private.release_drawn_entry(report.entry_id, CASE WHEN report.kind = 'no_table' THEN 'pot' ELSE 'replace' END);
    -- 1a: Beim direkt folgenden Neuziehen ist die Person nicht dabei.
    IF report.kind = 'no_table' THEN
      UPDATE public.rotation_entries SET late = true WHERE id = report.entry_id;
    END IF;$b$]);

SELECT pg_temp.patch('public.draw_rotation(uuid)', ARRAY[
$a$  skipped uuid[] := '{}';$a$,
$b$  skipped uuid[] := '{}';
  only_late boolean;$b$,
$a$  IF NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot' AND NOT late) THEN
    RAISE EXCEPTION 'Im Topf ist gerade niemand, der gezogen werden kann.';
  END IF;$a$,
$b$  IF NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot') THEN
    RAISE EXCEPTION 'Der Topf ist leer.';
  END IF;
  -- Wer diesmal aussetzt (Nachzügler, kein Tisch), wird nur gezogen, wenn sonst niemand mehr im Topf ist.
  only_late := NOT EXISTS (SELECT 1 FROM public.rotation_entries WHERE rotation_id = current_rotation.id AND state = 'pot' AND NOT late);$b$,
$a$AND state = 'pot' AND NOT late AND NOT (id = ANY(skipped))$a$,
$b$AND state = 'pot' AND (only_late OR NOT late) AND NOT (id = ANY(skipped))$b$]);
