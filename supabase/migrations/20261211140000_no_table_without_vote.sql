-- „Kein Tisch / Ruhetag“ und „Gibt es nicht mehr“ brauchen keine Mehrheit mehr: Meldet die gezogene Person
-- (oder wer ziehen darf, members.can_draw) das, gilt es sofort. Kein Tisch: zurück in den Topf, beim direkt
-- folgenden Neuziehen ausgeschlossen. Gibt es nicht mehr: Ersatz nennen, bleibt dran.
-- Andere können nur noch ein Veto melden; darüber stimmt die Gruppe weiter per Mehrheit ab.

CREATE OR REPLACE FUNCTION public.report_rotation_entry(p_member_id uuid, p_entry_id uuid, p_kind text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  report_id uuid;
  entry public.rotation_entries%ROWTYPE;
BEGIN
  PERFORM private.assert_active_group_member(p_member_id);
  PERFORM private.sync_rotation();
  IF NOT EXISTS (
    SELECT 1 FROM public.rotation_entries AS e JOIN public.meals AS meal ON meal.id = e.meal_id
    WHERE e.id = p_entry_id AND e.state = 'drawn' AND meal.status = 'waiting') THEN
    RAISE EXCEPTION 'Melden geht nur, solange die gezogene Fressung noch nicht gestartet ist.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rotation_reports WHERE entry_id = p_entry_id AND status = 'open') THEN
    RAISE EXCEPTION 'Dazu läuft schon eine Meldung.';
  END IF;
  SELECT * INTO entry FROM public.rotation_entries WHERE id = p_entry_id;

  IF p_kind IN ('no_table', 'closed') THEN
    IF p_member_id <> entry.member_id AND NOT EXISTS (SELECT 1 FROM public.members WHERE id = p_member_id AND can_draw) THEN
      RAISE EXCEPTION 'Kein Tisch oder „gibt es nicht mehr“ meldet die Person, die dran ist. Du kannst ein Veto einlegen.';
    END IF;
    INSERT INTO public.rotation_reports (entry_id, kind, reported_by_member_id, status, resolved_at)
      VALUES (p_entry_id, p_kind, p_member_id, 'accepted', now()) RETURNING id INTO report_id;
    PERFORM private.release_drawn_entry(p_entry_id, CASE WHEN p_kind = 'no_table' THEN 'pot' ELSE 'replace' END);
    IF p_kind = 'no_table' THEN
      UPDATE public.rotation_entries SET late = true WHERE id = p_entry_id;
    END IF;
    RETURN report_id;
  END IF;

  INSERT INTO public.rotation_reports (entry_id, kind, reported_by_member_id)
    VALUES (p_entry_id, p_kind, p_member_id) RETURNING id INTO report_id;
  INSERT INTO public.rotation_report_votes (report_id, member_id, agree) VALUES (report_id, p_member_id, true);
  IF private.resolve_rotation_report(report_id) = 'open' THEN
    PERFORM private.notify_push('rotation_report', report_id::text);
  END IF;
  RETURN report_id;
END;
$$;
