-- Minimaler Ersatz für Supabase (Rollen, auth.users, auth.uid()), nur für lokale Tests mit plain Postgres.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator noinherit; end if;
end $$;
create schema auth;
create table auth.identities (provider_id text, user_id uuid, identity_data jsonb, provider text);
create table auth.audit_log_entries (instance_id uuid, id uuid primary key, payload json, created_at timestamptz, ip_address varchar not null default '');
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
-- Die Tests setzen request.jwt.claim.sub, die echte Schnittstelle (api_test.mjs) schickt request.jwt.claims
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Wie live: Auf neue Tabellen bekommen diese Rollen von allein TRUNCATE, REFERENCES und TRIGGER, bis die Migration
-- es ihnen nimmt. Bei Funktionen für anon strenger als live, damit ein vergessenes revoke auffällt. Die anderen beiden
-- Rollen fehlen dort mit Absicht, sonst fiele ein vergessenes grant nicht mehr auf.
alter default privileges in schema public grant truncate, references, trigger on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon;
-- Legt Supabase selbst an, samt Ausführrecht für alle. Der Trigger dazu fehlt hier mit Absicht: Er schaltet
-- RLS live von allein ein, und dann fiele eine Migration, die es vergisst, hier nicht auf.
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer set search_path = pg_catalog as $$
begin end $$;
-- Speicher (nur was die Migrationen anfassen)
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated;
-- Push und Fristen: Vault, pg_net, pg_cron als Attrappen
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(p_secret text, p_name text) returns uuid language sql as $$
  insert into vault.secrets (name, secret) values (p_name, p_secret) returning id $$;
create schema net;
create table net.calls (id bigserial primary key, url text not null, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
  timeout_milliseconds integer default 5000) returns bigint language sql as $$
  insert into net.calls (url, body, headers) values (url, body, headers) returning id $$;
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create table cron.job_run_details (jobid bigint, runid bigserial primary key, job_pid integer, database text, username text,
  command text, status text, return_message text, start_time timestamptz, end_time timestamptz);
-- Live-Signale: Tabelle, Rechte und send wie live (dort in Tage zerlegt)
create schema realtime;
create table realtime.messages (id uuid default gen_random_uuid(), topic text not null, extension text not null, payload jsonb, event text, private boolean default false,
  inserted_at timestamp default (clock_timestamp() at time zone 'utc'));
alter table realtime.messages enable row level security;
grant usage on schema realtime to anon, authenticated, service_role;
grant select, insert on realtime.messages to anon, authenticated, service_role;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '')::text $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$
begin
  begin
    execute format('set local realtime.topic to %L', topic);
    insert into realtime.messages (payload, event, topic, private, extension)
    values (case when payload ? 'id' then payload else payload || jsonb_build_object('id', gen_random_uuid()) end, event, topic, private, 'broadcast');
  exception when others then
    raise warning 'WarnSendingBroadcastMessage: %', sqlerrm;
  end;
end $$;
