-- Schritt 26: Live-Signale über Realtime Broadcast. Ein Signal sagt nur: „Hier hat sich etwas getan.“ Was, holt die App mit dem Aufruf
-- des Bildschirms (Schritt 25), und dort gelten die Rechte. So bleibt ein Los zu, und wer gerade aus der Gruppe geflogen ist,
-- erfährt bis zum Ablauf der Anmeldung (höchstens eine Stunde) nur noch, dass sich etwas getan hat.
--   group:<id>   changed, oder bei einer Auslosung drawn mit meal_id
--   user:<id>    changed: Postfach, Freundschaften, Mitgliedschaften

-- 1. Wer einen Kanal hören darf. Senden darf niemand: Ohne Regel für insert gibt es keine falschen Auslosungen.
create function private.may_listen(p_topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_topic = 'user:' || auth.uid() then true
              when p_topic ~ '^group:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then private.is_member(substr(p_topic, 7)::uuid)
              else false end
$$;
revoke all on function private.may_listen(text) from public, anon;
grant execute on function private.may_listen(text) to authenticated;
create policy hear_own_channels on realtime.messages for select to authenticated using (private.may_listen((select realtime.topic())));

-- 2. Ein Signal je Kanal und Transaktion: Die App lädt danach ohnehin alles neu. Klappt Realtime nicht, warnt send nur.
create function private.signal(p_topic text, p_meal uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_sent text := coalesce(current_setting('app.signals', true), '');
begin
  if p_topic is null or position(p_topic in v_sent) > 0 then
    return;
  end if;
  perform set_config('app.signals', v_sent || ' ' || p_topic, true);
  perform realtime.send(case when p_meal is null then '{}' else jsonb_build_object('meal_id', p_meal) end, case when p_meal is null then 'changed' else 'drawn' end, p_topic, true);
end $$;

-- 3. Wann. Die Angaben am Trigger sind Spalten, deren Änderung niemand sieht: was sich die Uhr merkt, und wer sein Los tauscht.
create function private.on_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_group uuid;
begin
  if v_new - tg_argv = v_old - tg_argv then
    return null;
  end if;
  if tg_table_name in ('notifications', 'friendships', 'group_members') then
    perform private.signal('user:' || u) from (select distinct x.r ->> k as u from (values (v_new), (v_old)) x (r), unnest(array['user_id', 'user_a', 'user_b']) k) y where u is not null;
  end if;
  v_group := case tg_table_name
    when 'groups' then v_row ->> 'id'
    when 'group_members' then v_row ->> 'group_id'
    when 'rotations' then v_row ->> 'group_id'
    when 'meals' then v_row ->> 'group_id'
    when 'rotation_entries' then private.rotation_group((v_row ->> 'rotation_id')::uuid)::text
    when 'meal_dates' then private.rotation_group((v_row ->> 'rotation_id')::uuid)::text
    when 'meal_date_answers' then private.rotation_group((select rotation_id from public.meal_dates where id = (v_row ->> 'date_id')::uuid))::text
    when 'entry_reports' then private.entry_group((v_row ->> 'entry_id')::uuid)::text
    when 'entry_report_votes' then private.entry_group((select entry_id from public.entry_reports where id = (v_row ->> 'report_id')::uuid))::text
    when 'ratings' then private.meal_group((v_row ->> 'meal_id')::uuid)::text
    when 'photos' then private.meal_group((v_row ->> 'meal_id')::uuid)::text
  end;
  -- Ein neues Festmahl ist eine Auslosung. Das Los, das dabei aufgeht, kommt kurz davor und hat kein eigenes Signal.
  if v_group is not null and not (tg_table_name = 'rotation_entries' and v_row ->> 'state' = 'drawn') then
    perform private.signal('group:' || v_group, case when tg_table_name = 'meals' and tg_op = 'INSERT' then (v_row ->> 'id')::uuid end);
  end if;
  return null;
end $$;
revoke all on function private.signal(text, uuid), private.on_change() from public, anon, authenticated;

create trigger live after insert or update on public.groups for each row execute function private.on_change();
create trigger live after insert or update on public.group_members for each row execute function private.on_change();
create trigger live after insert or update on public.rotations for each row execute function private.on_change('reminders_sent');
create trigger live after insert or update on public.rotation_entries for each row execute function private.on_change('place_id', 'note', 'updated_at', 'submitted_at', 'sits_out_next');
create trigger live after insert or update on public.meal_dates for each row execute function private.on_change();
create trigger live after insert or update on public.meal_date_answers for each row execute function private.on_change();
create trigger live after insert or update on public.entry_reports for each row execute function private.on_change();
create trigger live after insert or update on public.entry_report_votes for each row execute function private.on_change('voted_at');
create trigger live after insert or update on public.meals for each row execute function private.on_change('day_reminder_sent', 'rating_reminder_sent', 'overdue_reminder_sent', 'open_reminder_sent');
create trigger live after insert or update on public.ratings for each row execute function private.on_change();
create trigger live after insert or delete on public.photos for each row execute function private.on_change();
create trigger live after insert or update on public.notifications for each row execute function private.on_change();
create trigger live after insert or update or delete on public.friendships for each row execute function private.on_change();
