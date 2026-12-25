-- Testdaten: eine "Testgruppe" mit 7 Leuten ohne Konto, 10 Restaurants in Hannover (ausgedacht),
-- Rotation 1 komplett gegessen und bewertet, Rotation 2 läuft (3 gegessen, 1 Tisch steht, Rest im Topf).
-- Wer die App testet, meldet sich an und übernimmt eine Person samt Verlauf per Einladungscode. Die Codes sind jedes Mal neu und
-- stehen nur in der Antwort: Dieses Repo ist öffentlich.
-- Erneut ausführen setzt die Testgruppe komplett zurück (auch übernommene Konten verlassen sie dann).
-- Ausführen als Datenbank-Besitzer (SQL-Editor oder MCP execute_sql), nicht über die App.
do $$
declare
  g constant uuid := '7e570000-0000-4000-8000-000000000001';
  names text[] := array['Ada', 'Bruno', 'Clara', 'David', 'Ella', 'Finn', 'Greta'];  -- erfunden
  spots text[][] := array[
    ['Trattoria Sole', 'Lister Meile 12'], ['Sushi Kaito', 'Limmerstraße 40'], ['Zum Krug', 'Kramerstraße 5'],
    ['Pho Saigon', 'Engelbosteler Damm 21'], ['Burgerei 30', 'Goseriede 3'], ['Taverna Kreta', 'Podbielskistraße 88'],
    ['Curry Garden', 'Vahrenwalder Straße 17'], ['Pizzeria da Gino', 'Bödekerstraße 9'],
    ['Smokehouse Linden', 'Fössestraße 60'], ['Café Nordstadt', 'Kopernikusstraße 2']];
  notes text[] := array['Beste Pasta der Stadt, versprochen', 'Omakase probieren!', 'Schnitzel so groß wie der Teller',
    'Die Pho am Sonntag ist legendär', 'Smash Burger und Trüffelpommes', 'Gyros Teller und Ouzo aufs Haus',
    'Butter Chicken, scharf bestellen', 'Holzofen, Teig 48 Stunden', 'Pulled Pork und Brisket', 'Frühstück bis 15 Uhr'];
  comments text[] := array['Richtig gut, gerne wieder!', 'Essen top, Service etwas langsam.', 'Solide, aber nichts Besonderes.',
    'Preis-Leistung unschlagbar.', 'Ambiente traumhaft, Portion klein.', 'Hat sich gelohnt 😋', 'Zu laut, Essen aber lecker.'];
  m uuid[] := '{}';
  p uuid[] := '{}';
  r1 uuid; r2 uuid; e uuid; meal uuid; v uuid;
  i int; j int; k int; t timestamptz;
begin
  perform setseed(0.42);
  delete from public.groups where id = g;
  insert into public.groups (id, name) values (g, 'Testgruppe');
  for i in 1..7 loop
    insert into public.group_members (group_id, display_name, role, joined_at)
    values (g, names[i], case when i = 1 then 'admin' else 'member' end, now() - interval '200 days')
    returning id into v;
    m := m || v;
    insert into public.group_invites (group_id, claims_member_id, expires_at, max_uses) values (g, v, now() + interval '1 year', 1);
  end loop;
  for i in 1..10 loop
    select id into v from private.places where name = spots[i][1] and city = 'Hannover';
    if v is null then
      insert into private.places (name, address, city, provider) values (spots[i][1], spots[i][2], 'Hannover', 'manual')
      returning id into v;
    end if;
    p := p || v;
  end loop;

  -- Rotation 1: fertig, alle 7 Vorschläge gegessen
  insert into public.rotations (group_id, number, status, submit_until, created_by, created_at, started_at, finished_at)
  values (g, 1, 'finished', now() - interval '180 days', m[1], now() - interval '190 days', now() - interval '180 days',
          now() - interval '40 days') returning id into r1;
  for i in 1..7 loop
    t := now() - interval '175 days' + (i - 1) * interval '20 days';
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, state, submitted_at)
    values (r1, m[i], p[i], notes[i], 'done', now() - interval '185 days') returning id into e;
    insert into public.draws (rotation_id, drawn_by, drawn_entry_id, drawn_at) values (r1, m[1], e, t - interval '7 days');
    insert into public.meals (group_id, rotation_id, number, place_id, entry_id, host_member_id, status, reserved_for, created_at, confirmed_at,
                              started_at, completed_at, weights)
    values (g, r1, i, p[i], e, m[i], 'completed', t, t - interval '7 days', t - interval '6 days', t, t + interval '1 day', '{3,1,1,1}')
    returning id into meal;
    for j in 1..7 loop
      continue when random() < 0.2 and j <> i;  -- manchmal fehlt jemand
      insert into public.meal_participants values (meal, m[j]);
      insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment, rated_at)
      values (meal, m[j], p[i], round((2.5 + random() * 2.5)::numeric * 2) / 2, round((2 + random() * 3)::numeric * 2) / 2,
              round((2 + random() * 3)::numeric * 2) / 2, round((2 + random() * 3)::numeric * 2) / 2,
              comments[1 + floor(random() * 7)::int], t + interval '3 hours');
    end loop;
  end loop;

  -- Rotation 2: läuft. Greta hat zu spät abgegeben (Ticket weg, setzt nächste Runde aus).
  insert into public.rotations (group_id, number, status, submit_until, created_by, created_at, started_at)
  values (g, 2, 'running', now() - interval '30 days', m[1], now() - interval '38 days', now() - interval '30 days')
  returning id into r2;
  for i in 1..7 loop
    k := case i when 1 then 8 when 2 then 9 when 3 then 10 else i end;  -- neue Orte und Wiederholungen
    insert into public.rotation_entries (rotation_id, member_id, place_id, note, state, sits_out_next, submitted_at)
    values (r2, m[i], p[k], notes[k], case when i <= 3 then 'done' when i = 4 then 'drawn' else 'pot' end, i = 7,
            now() - interval '32 days') returning id into e;
    if i = 7 then
      insert into public.ticket_uses (rotation_id, member_id, reason, new_place_id) values (r2, m[7], 'late', p[k]);
    end if;
    if i <= 4 then
      t := case when i <= 3 then now() - interval '25 days' + (i - 1) * interval '8 days' else now() + interval '4 days' end;
      insert into public.draws (rotation_id, drawn_by, drawn_entry_id, drawn_at) values (r2, m[1], e, t - interval '6 days');
      insert into public.meals (group_id, rotation_id, number, place_id, entry_id, host_member_id, status, reserved_for, created_at, confirmed_at,
                                started_at, completed_at, weights)
      values (g, r2, i, p[k], e, m[i], case when i <= 3 then 'completed' else 'confirmed' end, t, t - interval '6 days',
              t - interval '5 days', case when i <= 3 then t end, case when i <= 3 then t + interval '1 day' end,
              case when i <= 3 then '{3,1,1,1}'::int2[] end)
      returning id into meal;
      if i <= 3 then
        for j in 1..7 loop
          continue when random() < 0.25 and j <> i;
          insert into public.meal_participants values (meal, m[j]);
          insert into public.ratings (meal_id, member_id, place_id, food, service, ambience, value, comment, rated_at)
          values (meal, m[j], p[k], round((2.5 + random() * 2.5)::numeric * 2) / 2, round((2 + random() * 3)::numeric * 2) / 2,
                  round((2 + random() * 3)::numeric * 2) / 2, round((2 + random() * 3)::numeric * 2) / 2,
                  comments[1 + floor(random() * 7)::int], t + interval '3 hours');
        end loop;
      end if;
    end if;
  end loop;
end;
$$;
select m.display_name as name, m.role, i.code from public.group_invites i join public.group_members m on m.id = i.claims_member_id
 where i.group_id = '7e570000-0000-4000-8000-000000000001' order by m.display_name;
