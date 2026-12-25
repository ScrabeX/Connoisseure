-- Schritt 20: Der Gast-Link ist ein Code aus acht Zeichen, gilt einmal, und die Webseite erfährt immer, woran es liegt.
-- Zustände: ok, used (schon bewertet), closed (Festmahl vorbei), expired (nach 12 Uhr am Tag danach), unknown.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

-- 1. Code statt langem Token. Ob er benutzt ist, sagt die Bewertung selbst.
drop function public.guest_meal(text), public.submit_guest_rating(text, numeric, numeric, numeric, numeric, text), private.guest_link(text);
alter table public.guest_links set schema private;
alter table private.guest_links rename column token to code;
alter table private.guest_links alter column code set default private.random_code(), drop column used_at;
update private.guest_links set code = private.random_code();
alter table private.guest_links add check (code ~ '^[A-Z2-9]{8}$');
alter table private.guest_links rename constraint guest_links_token_key to guest_links_code_key;

create function private.guest_state(p_link private.guest_links) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_link.id is null then 'unknown'
    when exists (select 1 from public.ratings where meal_id = p_link.meal_id and member_id = p_link.guest_member_id) then 'used'
    when (select status from public.meals where id = p_link.meal_id) <> 'running' then 'closed'
    when p_link.expires_at <= now() then 'expired'
    else 'ok' end
$$;
revoke all on function private.guest_state(private.guest_links) from public, anon, authenticated;

-- 2. Was die Webseite zeigt. Ohne Anmeldung, wer den Code hat, darf das sehen.
create function public.guest_meal(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_link private.guest_links;
  v_state text;
  v_details jsonb;
begin
  select * into v_link from private.guest_links where code = private.clean_code(p_code);
  v_state := private.guest_state(v_link);
  select jsonb_build_object('guest', private.member_name(v_link.guest_member_id), 'place', p.name,
           'invited_by', (select private.member_name(id) from public.group_members where id = v_link.created_by and status <> 'left'))
         || case when v_state = 'ok' then jsonb_build_object('group', g.name, 'city', p.city, 'time', coalesce(m.reserved_for, m.started_at),
              'timezone', g.timezone, 'valid_until', v_link.expires_at,
              'weights', array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value]) else '{}' end
    into v_details
    from public.meals m join public.groups g on g.id = m.group_id join private.places p on p.id = m.place_id
   where m.id = v_link.meal_id;
  return jsonb_build_object('state', v_state) || coalesce(v_details, '{}');
end;
$$;
revoke all on function public.guest_meal(text) from public;
grant execute on function public.guest_meal(text) to anon, authenticated, service_role;

create function public.submit_guest_rating(p_code text, p_food numeric, p_service numeric, p_ambience numeric, p_value numeric, p_comment text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_link private.guest_links;
  v_place uuid;
  v_state text;
begin
  select * into v_link from private.guest_links where code = private.clean_code(p_code);
  if v_link.id is null then
    return 'unknown';
  end if;
  v_place := (private.lock_meal(v_link.meal_id)).place_id;
  v_state := private.guest_state(v_link);
  if v_state = 'ok' then
    insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment)
    values (v_link.meal_id, v_link.guest_member_id, v_place, p_food, p_service, p_ambience, p_value, btrim(p_comment));
    perform private.complete_meal_if_all_rated(v_link.meal_id);
  elsif v_state = 'used' and exists (  -- dasselbe nochmal: Die Antwort kam nicht an
    select 1 from public.ratings where meal_id = v_link.meal_id and member_id = v_link.guest_member_id
       and (food, service, ambience, value, comment) = (p_food, p_service, p_ambience, p_value, btrim(p_comment))) then
    v_state := 'ok';
  end if;
  return v_state;
end;
$$;
revoke all on function public.submit_guest_rating(text, numeric, numeric, numeric, numeric, text) from public;
grant execute on function public.submit_guest_rating(text, numeric, numeric, numeric, numeric, text) to anon, authenticated, service_role;

-- 3. In der App: Wer ist zu Gast, und wie weit sind sie? Den Code sehen ausgeloste Person, Admins und wer eingeladen hat.
create function public.meal_guests(p_meal uuid) returns table (member_id uuid, name text, state text, code text)
language sql stable security definer set search_path = '' as $$
  select l.guest_member_id, private.member_name(l.guest_member_id), s.state,
         case when s.state = 'ok' and (private.is_admin(m.group_id) or private.member_id(m.group_id) in (m.host_member_id, l.created_by)) then l.code end
    from public.meals m join private.guest_links l on l.meal_id = m.id, lateral private.guest_state(l) s (state)
   where m.id = p_meal and private.is_member(m.group_id)
   order by l.created_at, l.id
$$;
revoke all on function public.meal_guests(uuid) from public, anon;
grant execute on function public.meal_guests(uuid) to authenticated, service_role;

-- Ist der Code abgelaufen, bevor der Gast bewertet hat, bekommt derselbe Gast beim erneuten Hinzufügen einen neuen.
drop function private.new_guest(public.meals, text, uuid);
create function private.new_guest(p_meal public.meals, p_name text, p_by uuid) returns private.guest_links
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_name);
  v_until timestamptz := private.local_time(p_meal.group_id, private.local_day(p_meal.group_id) + 1, '12:00');
  v_guest uuid;
  v_link private.guest_links;
begin
  if (char_length(v_name) between 1 and 20) is not true then
    perform private.fail('guest_name_invalid', 'Gib dem Gast einen Namen mit höchstens {max} Zeichen.', '{"max": 20}');
  end if;
  select l.* into v_link from private.guest_links l join public.group_members m on m.id = l.guest_member_id
   where l.meal_id = p_meal.id and lower(m.display_name) = lower(v_name);
  if v_link.id is not null then
    if private.guest_state(v_link) <> 'expired' then
      perform private.fail('guest_name_taken', 'Es ist schon ein Gast namens {name} dabei.', jsonb_build_object('name', v_name));
    end if;
    update private.guest_links set code = private.random_code(), created_by = p_by, expires_at = v_until where id = v_link.id returning * into v_link;
    return v_link;
  end if;
  insert into public.group_members (group_id, display_name, role) values (p_meal.group_id, v_name, 'guest') returning id into v_guest;
  insert into public.meal_participants (meal_id, member_id) values (p_meal.id, v_guest);
  insert into private.guest_links (meal_id, guest_member_id, created_by, expires_at) values (p_meal.id, v_guest, p_by, v_until) returning * into v_link;
  return v_link;
end;
$$;
revoke all on function private.new_guest(public.meals, text, uuid) from public, anon, authenticated;
select pg_temp.patch('public.add_meal_guest(uuid, text)', '.token', '.code');
select pg_temp.patch('public.start_meal(uuid, uuid[], text[])', 'v_link public.guest_links', 'v_link private.guest_links');
select pg_temp.patch('public.start_meal(uuid, uuid[], text[])', 'v_link.token', 'v_link.code');
