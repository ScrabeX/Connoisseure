-- Schritt 31: Betrieb. Was ohne Konten bei Diensten geht: Einstellungen der App, Überwachung, Kennzahlen, Auskunft.

create or replace function pg_temp.patch(p_function regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_function);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% enthält nicht genau einmal: %', p_function, p_old;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- 1. Einstellungen, die die App beim Start liest, noch vor der Anmeldung. Geändert werden sie von Hand (README, „Wenn etwas klemmt“).
create table private.app_config (
  one boolean primary key default true check (one),
  min_version_ios text not null default '0' check (min_version_ios ~ '^\d+(\.\d+){0,2}$'),
  min_version_android text not null default '0' check (min_version_android ~ '^\d+(\.\d+){0,2}$'),
  maintenance_de text,
  maintenance_en text,
  terms_version text not null default 'entwurf' check (char_length(terms_version) between 1 and 20),
  check ((maintenance_de is null) = (maintenance_en is null))
);
insert into private.app_config default values;
alter table private.app_config enable row level security;

create function public.app_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) - 'one' from private.app_config c $$;
revoke all on function public.app_config() from public;
grant execute on function public.app_config() to anon, authenticated, service_role;

-- 2. Überwachung. Die Uhr schreibt jede Minute auf, dass sie lief, und stündlich, wie viele Codes probiert wurden: Ein abgebrochener
-- Versuch steht nicht in private.attempts, seine Nummer ist trotzdem weg.
create table private.clock (
  one boolean primary key default true check (one),
  ticked_at timestamptz not null default now(),
  attempts_at timestamptz not null default now(),
  attempts_id bigint not null default 0,
  guessing_at timestamptz,
  push_failed_at timestamptz
);
insert into private.clock (attempts_id) select last_value from private.attempts_id_seq;
alter table private.clock enable row level security;
revoke all on private.app_config, private.clock from public, anon, authenticated;

select pg_temp.patch('private.cron_tick()', $o$    perform private.push_now();
  end if;
$o$, $n$    perform private.push_now();
  end if;
  update private.clock set ticked_at = now();
  update private.clock c set attempts_at = now(), attempts_id = s.n, guessing_at = case when s.n - c.attempts_id > 1000 then now() else c.guessing_at end
    from (select coalesce(pg_sequence_last_value('private.attempts_id_seq'), 0) as n) s where c.attempts_at < now() - interval '1 hour';
$n$);
-- Aufgegebene Push verschwinden aus der Warteschlange, deshalb merkt sich die Uhr, wann das zuletzt war
select pg_temp.patch('public.push_result(uuid[], boolean, jsonb, text[])', $o$  delete from private.push_queue where$o$,
  $n$  update private.clock set push_failed_at = now() where not p_ok and exists (select 1 from private.push_queue where notification_id = any (p_ids) and tries > 3);
  delete from private.push_queue where$n$);

-- 'ok' oder was klemmt. Ohne Anmeldung lesbar, deshalb nur Stichworte.
create or replace function public.health() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(concat_ws(', ',
    case when c.ticked_at < now() - interval '3 minutes' then 'clock_stopped' end,
    case when exists (select 1 from public.rotations r where r.status = 'collecting' and r.paused_at is null and r.submit_until < now() - interval '3 minutes')
           or exists (select 1 from public.rotations r where r.status <> 'finished' and r.paused_until < now() - interval '3 minutes')
           or exists (select 1 from public.rotations r where r.status = 'running'
                and not exists (select 1 from public.rotation_entries e where e.rotation_id = r.id and e.state in ('pot', 'drawn', 'replace'))
                and not exists (select 1 from public.meals m where m.rotation_id = r.id and m.status in ('planned', 'confirmed', 'running'))) then 'round_stuck' end,
    case when exists (select 1 from private.push_queue where due_at < now() - interval '5 minutes') then 'push_stuck' end,
    case when c.push_failed_at > now() - interval '1 day' then 'push_failed' end,
    case when exists (select 1 from private.file_trash where tries >= 3) then 'files_stuck' end,
    case when c.guessing_at > now() - interval '1 day' then 'guessing' end), ''), 'ok')
    from private.clock c $$;

-- 3. Kennzahlen je Woche, ohne Namen: Kommen Gruppen wieder? Grundlage für den Test mit fremden Gruppen.
create view private.kpi_week as
  with feasts as (
    select date_trunc('week', m.completed_at)::date as week, m.group_id, (select count(*) from public.ratings r where r.meal_id = m.id) as ratings
      from public.meals m where m.status = 'completed'
  ), rounds as (
    select date_trunc('week', finished_at)::date as week, group_id from public.rotations where status = 'finished'
  )
  select w.week, count(distinct f.group_id) as active_groups,
         count(distinct f.group_id) filter (where exists (select 1 from feasts x where x.group_id = f.group_id and x.week < w.week)) as returning_groups,
         (select count(*) from rounds r where r.week = w.week) as finished_rounds,
         count(f.group_id) as feasts, round(avg(f.ratings), 1) as ratings_per_feast
    from (select week from feasts union select week from rounds) w left join feasts f on f.week = w.week
   group by w.week order by w.week;
revoke all on private.kpi_week from public, anon, authenticated;

-- 4. Auskunft: alles, was zu einem Konto gehört. Geht den Fremdschlüsseln nach, neue Tabellen sind also von allein dabei.
create function private.export_user(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_members uuid[] := array(select id from public.group_members where user_id = p_user);
  v_link record;
  v_rows jsonb;
  v jsonb := '{}';
begin
  for v_link in
    select c.conrelid::regclass as tab, format('%s.%s.%s', n.nspname, t.relname, a.attname) as name, a.attname as col, c.confrelid = 'public.group_members'::regclass as by_member
      from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid = c.conrelid join pg_catalog.pg_namespace n on n.oid = t.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname in ('public', 'private')
       and c.confrelid in ('public.group_members'::regclass, 'public.profiles'::regclass, 'auth.users'::regclass)
       and a.attname <> 'actor_id'  -- wer etwas ausgelöst hat, steht im Postfach der anderen
     order by name
  loop
    execute format('select jsonb_agg(to_jsonb(x)) from %s x where %I = any ($1)', v_link.tab, v_link.col)
      into v_rows using case when v_link.by_member then v_members else array[p_user] end;
    if v_rows is not null then
      v := v || jsonb_build_object(v_link.name, v_rows);
    end if;
  end loop;
  v := v || coalesce((select jsonb_build_object('auth.users', jsonb_build_array(jsonb_object_agg(key, value))) from auth.users u, jsonb_each(to_jsonb(u))
    where u.id = p_user and key in ('id', 'email', 'phone', 'created_at', 'last_sign_in_at', 'raw_user_meta_data') having count(*) > 0), '{}');
  return v || coalesce((select jsonb_build_object('storage.objects', jsonb_agg(o.bucket_id || '/' || o.name order by o.name))
    from storage.objects o where o.owner_id = p_user::text having count(*) > 0), '{}');
end $$;
revoke all on function private.export_user(uuid) from public, anon, authenticated;

-- 5. Die Codes der Testgruppe standen im öffentlichen Repo
update public.group_invites set revoked_at = now() where group_id = '7e570000-0000-4000-8000-000000000001' and revoked_at is null;
