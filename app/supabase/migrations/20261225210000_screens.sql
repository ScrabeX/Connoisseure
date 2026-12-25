-- Schritt 25: Ein Aufruf pro Bildschirm. Startseite, Gruppenliste, Runden, Festmahl, Statistik und Fotos kommen je in einem Stück.
-- group_home und meal_page laufen mit den Rechten der Person: Was die Regeln verdecken (fremde Lose, Noten vor der eigenen
-- Bewertung), fehlt dort von selbst. Alles über viele Festmahle prüft einmal die Mitgliedschaft und nimmt nur fertige Festmahle.

-- 1. Bausteine. person, place_card und photo_cards prüfen nichts: Sie bekommen nur ids aus Zeilen, die die Person schon sehen darf,
--    und sind von außen nicht aufrufbar.
create function private.person(p_member uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'name', coalesce(m.display_name, p.display_name, 'Jemand'), 'avatar_path', p.avatar_path)
    from public.group_members m left join public.profiles p on p.id = m.user_id where m.id = p_member
$$;

create function private.place_card(p_place uuid, p_contact boolean default false) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'district', district, 'city', city)
      || case when p_contact then jsonb_build_object('address', address, 'country', country, 'lat', lat, 'lng', lng,
                'phone', phone, 'website', website, 'opening_hours', opening_hours) else '{}' end
    from private.places where id = p_place
$$;

create function private.photo_cards(p_meal uuid, p_limit integer default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.path, 'thumb_path', x.thumb_path, 'course', x.course,
                                               'by', private.person(x.member_id), 'mine', x.user_id is not distinct from auth.uid()) order by x.created_at, x.id), '[]')
    from (select * from public.photos where meal_id = p_meal order by created_at, id limit p_limit) x
$$;

-- Fertige Festmahle einer Gruppe, dazu das Kärtchen, das jede Liste zeigt. score mit Gästen, member_score ohne (für Ranglisten).
create function private.done_meals(p_group uuid, p_rotation uuid default null, p_meal uuid default null)
returns table (meal_id uuid, rotation_id uuid, number integer, started_at timestamptz, day date, host_member_id uuid, score numeric, member_score numeric, card jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.rotation_id, m.number, m.started_at, d.day, m.host_member_id, n.score, n.member_score,
         jsonb_build_object('meal_id', m.id, 'number', m.number, 'round', r.number, 'day', d.day, 'score', n.score, 'member_score', n.member_score,
           'place', jsonb_build_object('id', p.id, 'name', p.name, 'district', p.district, 'city', p.city),
           'host', case when h.id is not null then jsonb_build_object('id', h.id, 'name', coalesce(h.display_name, hp.display_name, 'Jemand'), 'avatar_path', hp.avatar_path) end)
    from public.meals m
    join public.groups g on g.id = m.group_id
    join private.places p on p.id = m.place_id
    left join public.rotations r on r.id = m.rotation_id
    left join public.group_members h on h.id = m.host_member_id
    left join public.profiles hp on hp.id = h.user_id
    left join lateral (
      select round(avg(x.s), 2) as score, round(avg(x.s) filter (where x.role <> 'guest'), 2) as member_score
        from (select private.score(y.food, y.service, y.ambience, y.value, m.weights) as s, gm.role
                from public.ratings y join public.group_members gm on gm.id = y.member_id where y.meal_id = m.id
               offset 0) x) n on true  -- offset 0: Jede Note wird einmal gerechnet statt für jeden Schnitt neu
    cross join lateral (select (m.started_at at time zone g.timezone)::date as day) d
   where m.group_id = p_group and m.status = 'completed' and (p_rotation is null or m.rotation_id = p_rotation) and (p_meal is null or m.id = p_meal)
     and (select private.is_member(p_group))
$$;

-- Auszeichnungen einer Runde, ohne Gäste, bei Gleichstand alle. Das Schlusslicht gibt es nur, wenn etwas besser war.
create function private.awards(p_rotation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with r as (select * from public.rotations where id = p_rotation and private.is_member(group_id)),
  d as (select d.*, max(d.member_score) over () as top, min(d.member_score) over () as low from r, private.done_meals(r.group_id, r.id) d),
  s as (select s.*, min(s.avg_given) over () as low from r, public.group_member_stats(r.group_id, r.id) s join public.group_members m on m.id = s.member_id
         where s.avg_given is not null and m.status <> 'left'),
  f as (select p.member_id, count(*) as n, max(count(*)) over () as top from d join public.photos p on p.meal_id = d.meal_id
          join public.group_members m on m.id = p.member_id where m.status <> 'left' group by p.member_id)
  select jsonb_build_object(
    'best', (select coalesce(jsonb_agg(meal_id order by number), '[]') from d where member_score = top),
    'worst', (select coalesce(jsonb_agg(meal_id order by number), '[]') from d where member_score = low and low < top),
    'strictest', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('average', avg_given) order by name, member_id), '[]') from s where avg_given = low),
    'photographers', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('count', n) order by member_id), '[]') from f where n = top))
    from r
$$;

-- 2. In welcher Lage eine Gruppe ist und was die Person gerade zu tun hat. Einmal für Startseite und Gruppenliste.
create function private.group_state(p_group uuid, out phase text, out due_at timestamptz, out my_part text, out rotation_id uuid, out date_id uuid, out meal_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mode text := (select scheduling from public.groups where id = p_group and private.is_member(p_group));
  v_me uuid := private.member_id(p_group);
  v_r public.rotations;
  v_m public.meals;
  v_d public.meal_dates;
  v_lot text;
begin
  if v_mode is null then
    return;
  end if;
  select * into v_r from public.rotations r where r.group_id = p_group order by r.number desc limit 1;
  rotation_id := v_r.id;
  if v_r.id is null or v_r.status = 'finished' then
    phase := case when v_r.id is null then 'new' else 'round_done' end;
    return;
  end if;

  -- Ein ausgelostes Festmahl geht vor, auch in einer Pause: Der Tisch und die Bewertung warten nicht
  select * into v_m from public.meals m where m.rotation_id = v_r.id and m.status in ('planned', 'confirmed', 'running');
  if v_m.id is not null then
    meal_id := v_m.id;
    select d.id into date_id from public.meal_dates d where d.meal_id = v_m.id and d.status = 'drawn';
    if v_m.status = 'running' then
      phase := 'running';
      my_part := case when exists (select 1 from public.ratings x where x.meal_id = v_m.id and x.member_id = v_me) then 'rated'
                      when exists (select 1 from public.meal_participants x where x.meal_id = v_m.id and x.member_id = v_me) then 'rate' end;
      return;
    end if;
    due_at := v_m.reserved_for;
    phase := case when exists (select 1 from public.rotation_entries e where e.id = v_m.entry_id and e.state = 'replace') then 'replace'
                  when v_m.status = 'planned' then 'drawn'
                  when private.local_day(p_group, v_m.reserved_for) <= private.local_day(p_group) then 'feast_day'
                  else 'table' end;
    my_part := case when v_m.host_member_id = v_me then 'my_turn' end;
    return;
  end if;

  -- Ist die Frist um und die Uhr hat noch nicht getickt, gilt schon, was sie gleich tut
  if v_r.paused_at is not null or v_r.status = 'collecting' and v_r.submit_until <= now()
     and not exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.state = 'pot') then
    phase := 'paused';
    due_at := v_r.paused_until;
    return;
  end if;
  my_part := case when exists (select 1 from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = v_me and e.state <> 'dropped')
                  then 'lot_in' else 'lot_missing' end;
  select * into v_d from public.meal_dates d where d.rotation_id = v_r.id and d.status = 'open' and d.starts_at > now();
  date_id := v_d.id;
  if v_r.status = 'collecting' and v_r.submit_until > now() then
    phase := 'collecting';
    due_at := v_r.submit_until;
  elsif v_mode = 'spontaneous' then
    phase := 'ready';
  elsif v_d.answer_by > now() and exists (
    select 1 from public.group_members m where m.group_id = p_group and m.status = 'active' and m.role <> 'guest' and m.user_id is not null
       and not exists (select 1 from public.meal_date_answers a where a.date_id = v_d.id and a.member_id = m.id)) then
    phase := 'date_vote';
    due_at := v_d.answer_by;
    if not exists (select 1 from public.meal_date_answers a where a.date_id = v_d.id and a.member_id = v_me) then
      my_part := 'answer_date';
    end if;
  elsif exists (
    select 1 from public.rotation_entries e join public.group_members m on m.id = e.member_id and m.status = 'active'
      join public.meal_date_answers a on a.member_id = m.id and a.date_id = v_d.id and a.available and a.answered_at <= v_d.answer_by
     where e.rotation_id = v_r.id and e.state = 'pot') then
    phase := 'ready';
  else
    phase := 'date_needed';  -- kein Termin, oder niemand mit Los kann an dem Tag
  end if;
end $$;

-- 3. Startseite und Gruppenliste
create function public.my_groups()
returns table (group_id uuid, name text, avatar_path text, role text, members integer, round integer, phase text, due_at timestamptz, my_part text, host_name text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.avatar_path, me.role,
         (select count(*)::integer from public.group_members x where x.group_id = g.id and x.status = 'active' and x.role <> 'guest'),
         r.number, s.phase, s.due_at, s.my_part, private.member_name(m.host_member_id)
    from public.group_members me
    join public.groups g on g.id = me.group_id
    cross join lateral private.group_state(g.id) s
    left join public.rotations r on r.id = s.rotation_id
    left join public.meals m on m.id = s.meal_id
   where me.user_id = auth.uid() and me.status <> 'left'
   order by me.joined_at, g.id
$$;

create function public.group_home(p_group uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  v_s record;
  v_g public.groups;
  v_r public.rotations;
  v_m public.meals;
  v_me uuid := private.member_id(p_group);
  v_home jsonb;
  v_last uuid;
begin
  select * into v_g from public.groups where id = p_group;
  if v_g.id is null then
    return null;
  end if;
  select * into v_s from private.group_state(p_group);
  select * into v_r from public.rotations where id = v_s.rotation_id;
  select * into v_m from public.meals where id = v_s.meal_id;

  v_home := jsonb_build_object(
    'id', v_g.id, 'name', v_g.name, 'avatar_path', v_g.avatar_path, 'scheduling', v_g.scheduling, 'timezone', v_g.timezone,
    'min_participants', v_g.min_participants, 'tickets_per_rotation', v_g.tickets_per_rotation,
    'me', jsonb_build_object('member_id', v_me, 'role', (select role from public.group_members where id = v_me)),
    'phase', v_s.phase, 'due_at', v_s.due_at, 'my_part', v_s.my_part,
    'unread', (select count(*) from public.notifications where user_id = (select auth.uid()) and read_at is null),
    -- lot ist nur der Stand des Loses (null: fehlt), nie was darauf steht
    'members', (select jsonb_agg(private.person(m.id) || jsonb_build_object('user_id', m.user_id, 'role', m.role, 'lot', s.state, 'sits_out', coalesce(s.sits_out, false),
                                   'answer', a.available, 'can_come', s.can_come) order by m.joined_at, m.id)
                  from public.group_members m
                  left join public.pot_status(v_r.id) s on s.member_id = m.id
                  left join public.meal_date_answers a on a.date_id = v_s.date_id and a.member_id = m.id
                 where m.group_id = p_group and m.status = 'active' and m.role <> 'guest'));

  v_home := v_home || jsonb_build_object('round', case when v_r.id is not null then (
    with done as (select * from private.done_meals(p_group, v_r.id))
    select jsonb_build_object('id', v_r.id, 'number', v_r.number, 'status', v_r.status, 'submit_until', v_r.submit_until, 'started_at', v_r.started_at,
      'paused_at', v_r.paused_at, 'paused_until', v_r.paused_until, 'pause_reason', v_r.pause_reason,
      'tickets_left', (select tickets_left from public.pot_status(v_r.id) where member_id = v_me),
      'my_lot', (select jsonb_build_object('id', e.id, 'state', e.state, 'note', e.note, 'sits_out', e.sits_out_next, 'place', private.place_card(e.place_id))
                   from public.rotation_entries e where e.rotation_id = v_r.id and e.member_id = v_me and e.state <> 'dropped'),
      'meals', (select coalesce(jsonb_agg(card order by number), '[]') from done),
      'leading', (select meal_id from done order by member_score desc nulls last, score desc, number limit 1))) end);

  v_home := v_home || jsonb_build_object('date', (
    select jsonb_build_object('id', d.id, 'starts_at', d.starts_at, 'answer_by', d.answer_by, 'set_by', private.person(d.created_by),
             -- verschoben heißt: Der Termin davor lag noch in der Zukunft, als dieser kam
             'moved_from', (select case when x.status = 'cancelled' and x.meal_id is null and x.starts_at > d.created_at then x.starts_at end
                              from public.meal_dates x where x.rotation_id = d.rotation_id and x.created_at < d.created_at order by x.created_at desc limit 1))
      from public.meal_dates d where d.id = v_s.date_id));

  v_home := v_home || jsonb_build_object(
    'meal', case when v_m.id is not null then jsonb_build_object('id', v_m.id, 'number', v_m.number, 'status', v_m.status, 'entry_id', v_m.entry_id,
      'host', private.person(v_m.host_member_id), 'place', private.place_card(v_m.place_id, true),
      'plea', (select note from public.rotation_entries where id = v_m.entry_id),
      'reserved_for', v_m.reserved_for, 'confirmed_at', v_m.confirmed_at, 'started_at', v_m.started_at,
      'people', (select coalesce(jsonb_agg(private.person(x.member_id) || jsonb_build_object('guest', gm.role = 'guest', 'rated', x.rated_at is not null)
                                 order by gm.role = 'guest', gm.joined_at, gm.id), '[]') from public.meal_raters(v_m.id) x join public.group_members gm on gm.id = x.member_id),
      'photos', private.photo_cards(v_m.id),
      'score', (select score from public.meal_scores where meal_id = v_m.id)) end,
    'vote', (select jsonb_build_object('id', x.id, 'kind', x.kind, 'by', private.person(x.reported_by), 'created_at', x.created_at, 'ends_at', x.created_at + interval '24 hours',
                'yes', count(v.member_id) filter (where v.approve), 'no', count(v.member_id) filter (where not v.approve),
                'needed', (select count(*) / 2 + 1 from public.group_members gm where gm.group_id = p_group and gm.status = 'active' and gm.role <> 'guest' and gm.user_id is not null),
                'my_vote', bool_or(v.approve) filter (where v.member_id = v_me))
               from public.entry_reports x left join public.entry_report_votes v on v.report_id = x.id
              where x.entry_id = v_m.entry_id and x.status = 'open' and x.created_at > now() - interval '24 hours' group by x.id),
    -- Fällt weg, sobald wieder jemand ausgelost ist
    'last_cancel', case when v_m.id is null and v_r.status = 'running' then (
      select case when c.status = 'cancelled' then jsonb_build_object('meal_id', c.id, 'number', c.number, 'place', private.place_card(c.place_id), 'host', private.person(c.host_member_id),
                'reason', c.cancel_reason, 'by', private.person(c.cancelled_by), 'at', c.cancelled_at) end
        from public.meals c where c.rotation_id = v_r.id order by c.created_at desc limit 1) end,
    'awards', case when v_s.phase = 'round_done' then private.awards(v_r.id) end);

  select id into v_last from public.meals where group_id = p_group and status = 'completed' order by started_at desc, id limit 1;
  return v_home || jsonb_build_object('last_meal', (
    select d.card || jsonb_build_object('photo', private.photo_cards(v_last, 1) -> 0,
             'quote', (select jsonb_build_object('text', x.comment, 'by', private.member_name(x.member_id)) from public.ratings x
                        where x.meal_id = v_last order by private.score(x.food, x.service, x.ambience, x.value, m.weights) desc, x.rated_at, x.id limit 1))
      from private.done_meals(p_group, p_meal => v_last) d join public.meals m on m.id = d.meal_id where v_last is not null));
end $$;

-- 4. Runden und eine Runde
create function public.rounds(p_group uuid)
returns table (rotation_id uuid, number integer, status text, paused boolean, first_day date, last_day date, meals integer, average numeric, lots integer, hosts jsonb, best jsonb)
language sql stable security definer set search_path = '' as $$
  with d as (select d.*, max(d.member_score) over (partition by d.rotation_id) as top from private.done_meals(p_group) d),
  per as (select d.rotation_id, min(d.day) as first_day, max(d.day) as last_day, count(*)::integer as meals, round(avg(d.score), 2) as average,
                 jsonb_agg(d.card -> 'host' order by d.number) as hosts, jsonb_agg(d.card order by d.number) filter (where d.member_score = d.top) as best
            from d group by d.rotation_id)
  select r.id, r.number, r.status, r.paused_at is not null, per.first_day, per.last_day, coalesce(per.meals, 0), per.average,
         (select count(*)::integer from public.rotation_entries e where e.rotation_id = r.id and e.state = 'pot'), coalesce(per.hosts, '[]'), coalesce(per.best, '[]')
    from public.rotations r left join per on per.rotation_id = r.id
   where r.group_id = p_group and private.is_member(p_group)
   order by r.number desc
$$;

create function public.round_page(p_rotation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'group_id', r.group_id, 'number', r.number, 'status', r.status, 'paused', r.paused_at is not null, 'started_at', r.started_at,
           'lots', (select count(*) from public.rotation_entries e where e.rotation_id = r.id and e.state = 'pot'))
      || (select jsonb_build_object('first_day', min(d.day), 'last_day', max(d.day), 'average', round(avg(d.score), 2), 'meals', coalesce(jsonb_agg(d.card order by d.number), '[]'))
            from private.done_meals(r.group_id, r.id) d)
      || jsonb_build_object('awards', private.awards(r.id))
    from public.rotations r where r.id = p_rotation and private.is_member(r.group_id)
$$;

-- 5. Ein Festmahl: Solange es läuft und man selbst nicht bewertet hat, fehlen die Noten der anderen
create function public.meal_page(p_meal uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'group_id', m.group_id, 'number', m.number, 'round', r.number, 'round_id', r.id, 'status', m.status,
      'day', (coalesce(m.started_at, m.reserved_for) at time zone g.timezone)::date, 'reserved_for', m.reserved_for, 'started_at', m.started_at, 'completed_at', m.completed_at,
      'place', private.place_card(m.place_id, true), 'host', private.person(m.host_member_id), 'plea', (select note from public.rotation_entries where id = m.entry_id),
      'weights', w.weights, 'was_there', exists (select 1 from public.meal_participants x where x.meal_id = m.id and x.member_id = private.member_id(m.group_id)),
      'people', (select coalesce(jsonb_agg(private.person(x.member_id) || jsonb_build_object('guest', gm.role = 'guest', 'rated', x.rated_at is not null)
                                 order by gm.role = 'guest', gm.joined_at, gm.id), '[]') from public.meal_raters(m.id) x join public.group_members gm on gm.id = x.member_id),
      'photos', private.photo_cards(m.id), 'score', n.score, 'member_score', n.member_score, 'scores', n.scores, 'reviews', n.reviews, 'my_rating', n.mine,
      'my_post', (select jsonb_build_object('id', p.id, 'content', p.content, 'look', p.look, 'photo_id', p.photo_id, 'only_me', p.only_me, 'shared_at', p.shared_at)
                    from public.posts p join public.ratings x on x.id = p.rating_id where x.meal_id = m.id and p.author_id = (select auth.uid())))
    from public.meals m
    join public.groups g on g.id = m.group_id
    left join public.rotations r on r.id = m.rotation_id
    cross join lateral (select coalesce(m.weights, array[g.weight_food, g.weight_service, g.weight_ambience, g.weight_value]) as weights) w
    cross join lateral (
      select round(avg(s.score), 2) as score, round(avg(s.score) filter (where gm.role <> 'guest'), 2) as member_score,
             case when count(*) > 0 then jsonb_build_array(round(avg(x.food), 2), round(avg(x.service), 2), round(avg(x.ambience), 2), round(avg(x.value), 2)) end as scores,
             coalesce(jsonb_agg(jsonb_build_object('person', private.person(x.member_id), 'guest', gm.role = 'guest', 'score', round(s.score, 2),
               'scores', jsonb_build_array(x.food, x.service, x.ambience, x.value), 'comment', x.comment, 'rated_at', x.rated_at) order by x.rated_at, x.id), '[]') as reviews,
             (jsonb_agg(jsonb_build_object('id', x.id, 'food', x.food, 'service', x.service, 'ambience', x.ambience, 'value', x.value, 'comment', x.comment, 'score', round(s.score, 2)))
               filter (where x.member_id = private.member_id(m.group_id))) -> 0 as mine
        from public.ratings x join public.group_members gm on gm.id = x.member_id
        cross join lateral (select private.score(x.food, x.service, x.ambience, x.value, w.weights) as score) s
       where x.meal_id = m.id) n
   where m.id = p_meal
$$;

-- 6. Statistik und Fotos der Gruppe
create function public.group_stats(p_group uuid, p_rotation uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with d as (select * from private.done_meals(p_group, p_rotation)),
  s as (select s.*, case when s.pick_score is not null then rank() over (order by s.pick_score desc nulls last) end as place from public.group_member_stats(p_group, p_rotation) s)
  select jsonb_build_object('visits', (select count(*) from d), 'average', (select round(avg(score), 2) from d),
    'my_place', (select place from s where member_id = private.member_id(p_group)), 'places', (select count(place) from s),
    'proposers', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('place', place, 'score', pick_score, 'picks', picks) order by place, name, member_id), '[]') from s where place is not null),
    'top', (select coalesce(jsonb_agg(card order by member_score desc nulls last, score desc, started_at desc), '[]')
              from (select * from d order by member_score desc nulls last, score desc, started_at desc limit 3) x),
    'critics', (select coalesce(jsonb_agg(private.person(member_id) || jsonb_build_object('average', avg_given, 'strictness', strictness, 'ratings', ratings) order by avg_given, name, member_id), '[]')
                  from s where avg_given is not null))
   where private.is_member(p_group)
$$;

-- Ein Album je Festmahl mit den ersten sechs Fotos, das neueste zuerst. p_before ist started_at des letzten Albums. Alle Fotos: meal_page.
create function public.group_photos(p_group uuid, p_rotation uuid default null, p_before timestamptz default null, p_limit integer default 10)
returns table (meal_id uuid, started_at timestamptz, day date, round integer, number integer, place_name text, count integer, photos jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.started_at, private.local_day(m.group_id, m.started_at), r.number, m.number, p.name,
         (select count(*)::integer from public.photos x where x.meal_id = m.id), private.photo_cards(m.id, 6)
    from public.meals m join private.places p on p.id = m.place_id left join public.rotations r on r.id = m.rotation_id
   where m.group_id = p_group and (select private.is_member(p_group)) and m.status in ('running', 'completed')
     and (p_rotation is null or m.rotation_id = p_rotation) and (p_before is null or m.started_at < p_before)
     and exists (select 1 from public.photos x where x.meal_id = m.id)
   order by m.started_at desc, m.id limit least(greatest(p_limit, 1), 50)
$$;

-- 7. Wer eine Gruppe verlässt, behält die eigenen Besuche: Sie zählen auch über die eigenen Noten, nicht nur über die Mitgliedschaft
create or replace function public.my_stats() returns table (visits integer, avg_given numeric, picks_drawn integer, solo integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.meals m where m.status = 'completed' and m.id in (
       select p.meal_id from public.meal_participants p join public.group_members gm on gm.id = p.member_id and gm.user_id = auth.uid()
       union select x.meal_id from public.ratings x where x.user_id = auth.uid())),
    (select round(avg(private.score(x.food, x.service, x.ambience, x.value, m.weights)), 2)
       from public.ratings x join public.meals m on m.id = x.meal_id and m.status = 'completed' where x.user_id = auth.uid()),
    (select count(*)::integer from public.meals m
       join public.group_members gm on gm.id = m.host_member_id and gm.user_id = auth.uid()
      where m.status = 'completed'),
    (select count(*)::integer from public.ratings where user_id = auth.uid() and meal_id is null)
$$;

-- 8. Rechte
revoke all on function private.person(uuid), private.place_card(uuid, boolean), private.photo_cards(uuid, integer), private.done_meals(uuid, uuid, uuid),
  private.awards(uuid), private.group_state(uuid) from public, anon;
grant execute on function private.person(uuid), private.place_card(uuid, boolean), private.photo_cards(uuid, integer), private.done_meals(uuid, uuid, uuid),
  private.awards(uuid), private.group_state(uuid), private.member_name(uuid) to authenticated;  -- group_home und meal_page rufen sie mit den Rechten der Person auf
revoke all on function public.my_groups(), public.group_home(uuid), public.rounds(uuid), public.round_page(uuid), public.meal_page(uuid),
  public.group_stats(uuid, uuid), public.group_photos(uuid, uuid, timestamptz, integer) from public, anon;
grant execute on function public.my_groups(), public.group_home(uuid), public.rounds(uuid), public.round_page(uuid), public.meal_page(uuid),
  public.group_stats(uuid, uuid), public.group_photos(uuid, uuid, timestamptz, integer) to authenticated, service_role;
