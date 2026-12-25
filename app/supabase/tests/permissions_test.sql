-- Grundregeln für alles in der Datenbank, am Katalog geprüft. Neue Tabellen und Funktionen sind damit automatisch dabei.
-- Basis: stub_supabase.sql + alle Migrationen. Jede Meldung nennt die Fundstellen.
\set ON_ERROR_STOP 1

-- Jede Tabelle, an die Angemeldete herankommen, hat RLS: alle in public und die lesbaren in private
do $$
declare
  v text := (select string_agg(oid::regclass::text, ', ') from pg_class
              where relkind in ('r', 'p') and not relrowsecurity
                and (relnamespace = 'public'::regnamespace
                     or relnamespace = 'private'::regnamespace and has_any_column_privilege('authenticated', oid, 'select, insert, update')));
begin
  assert v is null, 'RLS fehlt: ' || v;
end $$;

-- Angemeldete lesen nur benannte Spalten. Mit dem Recht an der ganzen Tabelle kämen die Systemspalten mit, und an xmax einer
-- Zeile sieht man, dass gerade etwas Neues auf sie zeigt. Neue Tabellen und Spalten gibt private.let_app_read frei.
do $$
declare
  v text := (select string_agg(oid::regclass::text, ', ') from pg_class
              where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind in ('r', 'p', 'm')
                and has_table_privilege('authenticated', oid, 'select'));
begin
  assert v is null, 'mit Systemspalten lesbar: ' || v;
  v := (select string_agg(format('%s.%s', c.oid::regclass, a.attname), ', ')
          from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
         where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and c.relkind in ('r', 'p')
           and has_any_column_privilege('authenticated', c.oid, 'select') and not has_column_privilege('authenticated', c.oid, a.attnum, 'select'));
  assert v is null, 'für die App unsichtbar: ' || v;
end $$;

-- Die App lädt Restaurants zusammen mit Merkliste, Festmahlen und Bewertungen. Ein Array in der Policy wird dabei für jede Zeile
-- ganz durchsucht, bei 2.000 gemerkten Restaurants sind das 400 statt 15 Millisekunden. in (select …) schlägt nur nach.
do $$
declare
  v text := (select string_agg(format('%s (%s)', tablename, policyname), ', ') from pg_policies where concat(qual, with_check) like '%ANY (ARRAY( SELECT%');
begin
  assert v is null, 'Policy durchsucht ein Array: ' || v;
end $$;

-- Was gezählt wird, muss auch gespeichert werden: Probeläufe (Prefer: tx=rollback) sind aus
do $$ begin
  assert exists (select 1 from pg_roles where rolname = 'authenticator' and 'pgrst.db_tx_end=commit' = any (rolconfig)), 'Probeläufe sind möglich';
end $$;

-- Jede Funktion hat einen festen search_path, sonst lässt sich ihr eine fremde Tabelle unterschieben
do $$
declare
  v text := (select string_agg(oid::regprocedure::text, ', ') from pg_proc
              where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
                and not coalesce(proconfig, '{}') && array['search_path=""', 'search_path=pg_catalog']);
begin
  assert v is null, 'search_path fehlt: ' || v;
end $$;

-- Ohne Anmeldung gehen genau diese Funktionen und keine Tabelle. Wer hier etwas ergänzt, öffnet es für jeden.
do $$
declare
  v text := (select string_agg(proname, ', ' order by proname) from pg_proc
              where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
                and has_function_privilege('anon', oid, 'execute'));
begin
  assert v = 'app_config, guest_meal, health, submit_guest_rating', 'ohne Anmeldung ausführbar: ' || v;
  v := (select string_agg(oid::regclass::text, ', ') from pg_class
         where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind in ('r', 'p', 'v', 'm')
           and (has_any_column_privilege('anon', oid, 'select, insert, update') or has_table_privilege('anon', oid, 'delete, truncate')));
  assert v is null, 'ohne Anmeldung erreichbar: ' || v;
end $$;

-- Kein Fremdschlüssel ohne Index, sonst liest jedes Löschen die ganze Tabelle. Ein Teil-Index zählt nur,
-- wenn er bloß die leeren Werte auslässt.
do $$
declare
  v text := (select string_agg(format('%s (%s)', c.conrelid::regclass, c.conname), ', ' order by c.conrelid::regclass::text, c.conname)
               from pg_constraint c
              where c.contype = 'f' and c.connamespace in ('public'::regnamespace, 'private'::regnamespace)
                and not exists (
                  select 1 from pg_index i
                    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
                   where i.indrelid = c.conrelid and i.indisvalid
                     and (i.indkey::smallint[])[0:cardinality(c.conkey) - 1] = c.conkey
                     and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) = format('(%I IS NOT NULL)', a.attname))));
begin
  assert v is null, 'Index fehlt: ' || v;
end $$;

-- Fehler gehen nur über private.fail, sonst fehlt der App der Schlüssel. Keine alten Wörter, keine feste Zeitzone:
-- Die Zeitzone kommt aus groups.timezone, nur deren Standardwert nennt eine. Und public.places ist die sortierte Sicht für die
-- App: Wer sie in einer Funktion mit etwas verbindet, sortiert jedes Mal alle Restaurants. Funktionen nehmen private.places.
do $$
declare
  v text;
begin
  select string_agg(format('%s (%s)', p.oid::regprocedure, m.found[1]), ', ') into v
    from pg_proc p, regexp_matches(p.prosrc, 'raise exception ''|Rotation|[Ff]ressung|[Gg]ezogen|Europe/Berlin|public\.places') as m (found)
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace);
  assert v is null, 'gehört nicht in Funktionen: ' || v;
  select string_agg(format('%s.%s', d.adrelid::regclass, a.attname), ', ') into v
    from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
   where pg_get_expr(d.adbin, d.adrelid) like '%Europe/Berlin%';
  assert v = 'groups.timezone', 'feste Zeitzone: ' || v;
end $$;

-- random() lässt sich vorhersagen. Für die Auslosung reicht das, für Codes und Links nicht.
do $$
declare
  v text := (select string_agg(name, ', ') from (
    select proname::text as name from pg_proc
     where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosrc ~ '\mrandom\(' and proname <> 'draw_rotation'
    union all select format('%s.%s', d.adrelid::regclass, a.attname)
      from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
     where pg_get_expr(d.adbin, d.adrelid) ~ '\mrandom\(') x);
begin
  assert v is null, 'vorhersagbar: ' || v;
  -- Die Auslosung antwortet nur mit einer Nummer. Stünde dort, wer ausgelost ist, könnte ein Admin die Anfrage so bauen, dass sie
  -- bei der falschen Person scheitert und alles zurückrollt, und so lange neu auslosen, bis es passt.
  assert (select prorettype = 'uuid'::regtype and not proretset from pg_proc where proname = 'draw_rotation'), 'die Auslosung sagt zu viel';
end $$;
\echo 'ALLE TESTS OK'
