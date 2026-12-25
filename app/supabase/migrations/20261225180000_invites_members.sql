-- Schritt 22: Einladungen und Mitglieder. Alle Mitglieder können die aktuelle Einladung teilen, Gruppen und Konten haben eine
-- Obergrenze, und eine neue Rolle erfährt die ganze Gruppe.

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

-- 1. Obergrenzen: 50 Mitglieder je Gruppe (ohne Gäste) und 20 Gruppen je Konto. Die Sperren gelten bis zum Ende der Transaktion,
--    damit zwei gleichzeitige Beitritte nicht beide den letzten Platz bekommen.
create function private.group_is_full(p_group uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('group:' || p_group, 0));
  return (select count(*) from public.group_members where group_id = p_group and status = 'active' and role <> 'guest') >= 50;
end;
$$;
create function private.in_too_many_groups() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('account:' || auth.uid(), 0));
  return (select count(*) from public.group_members where user_id = auth.uid()) >= 20;
end;
$$;
revoke all on function private.group_is_full(uuid), private.in_too_many_groups() from public, anon, authenticated;

select pg_temp.patch('private.check_invite(text)', $$    else 'ok' end;$$, $$    -- Wer einen Platz von früher übernimmt, zählt dort schon mit
    when v_inv.claims_member_id is null and private.group_is_full(v_inv.group_id) then 'group_full'
    when private.in_too_many_groups() then 'too_many_groups'
    else 'ok' end;$$);
select pg_temp.patch('public.create_group(text)', '  insert into public.groups', $$  if private.in_too_many_groups() then
    perform private.fail('too_many_groups', 'Du bist schon in {max} Gruppen. Verlass erst eine davon.', '{"max": 20}');
  end if;
  insert into public.groups$$);

-- 2. Die Vorschau zeigt, wer schon dabei ist. Wer einen Platz übernimmt, heißt danach wie im eigenen Profil.
select pg_temp.patch('public.preview_invite(text)', $$                'member_count', (select count(*) from public.group_members m
                                  where m.group_id = g.id and m.status = 'active' and m.role <> 'guest'),$$,
$$                'members', (select jsonb_agg(jsonb_build_object('name', private.member_name(m.id), 'avatar', p.avatar_path) order by m.joined_at, m.id)
                              from public.group_members m left join public.profiles p on p.id = m.user_id
                             where m.group_id = g.id and m.status = 'active' and m.role <> 'guest'),$$);
select pg_temp.patch('public.join_group(text)', 'set user_id = auth.uid(), role =', 'set user_id = auth.uid(), display_name = null, role =');

-- 3. Einladungen: Teilen dürfen alle die neueste gültige, ändern nur Admins. Was nicht mehr gilt, lebt nicht wieder auf.
create function private.invite_open(p_invite public.group_invites) returns boolean
language sql stable set search_path = '' as $$
  select p_invite.revoked_at is null and p_invite.expires_at > now() and (p_invite.max_uses is null or p_invite.use_count < p_invite.max_uses)
$$;
revoke all on function private.invite_open(public.group_invites) from public, anon, authenticated;
create or replace function private.revoke_invites(p_group uuid, p_personal boolean) returns void
language sql security definer set search_path = '' as $$
  update public.group_invites i set revoked_at = now()
   where i.group_id = p_group and (i.claims_member_id is not null) = p_personal and private.invite_open(i)
$$;

create function public.current_invite(p_group uuid) returns table (code text, valid_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.code, i.expires_at from public.group_invites i
   where i.group_id = p_group and i.claims_member_id is null and private.invite_open(i) and private.is_member(p_group)
   order by i.created_at desc, i.id limit 1
$$;
revoke all on function public.current_invite(uuid) from public, anon;
grant execute on function public.current_invite(uuid) to authenticated, service_role;

create function public.update_invite(p_invite uuid, p_valid_days integer, p_max_uses integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.group_invites;
begin
  select * into v_inv from public.group_invites where id = p_invite for update;
  if v_inv.id is null or not private.is_admin(v_inv.group_id) then
    perform private.fail('admins_only', 'Das können nur Admins.');
  end if;
  if (p_valid_days between 1 and 90) is not true then
    perform private.fail('invite_days_invalid', 'Eine Einladung gilt 1 bis 90 Tage.');
  end if;
  if not private.invite_open(v_inv) then
    perform private.fail('invite_over', 'Diese Einladung gilt nicht mehr. Erstell einfach eine neue.');
  end if;
  update public.group_invites
     set expires_at = now() + make_interval(days => p_valid_days), max_uses = case when claims_member_id is null then p_max_uses else 1 end
   where id = p_invite;
end;
$$;
revoke all on function public.update_invite(uuid, integer, integer) from public, anon;
grant execute on function public.update_invite(uuid, integer, integer) to authenticated, service_role;

-- 4. Neue Rolle: Die Person selbst und alle anderen bekommen Bescheid
insert into private.texts (key, locale, title, body) values
  ('role_given', 'de', 'Du bist jetzt Admin', '{name} hat dich zum Admin gemacht.'),
  ('role_taken', 'de', 'Du bist kein Admin mehr', '{name} hat das geändert.'),
  ('role_admin', 'de', '{name} ist jetzt Admin', ''),
  ('role_member', 'de', '{name} ist kein Admin mehr', '');
select pg_temp.patch('public.set_member_role(uuid, text)', '  update public.group_members set role = p_role where id = p_member;', $$  if v_m.role = p_role then
    return;
  end if;
  update public.group_members set role = p_role where id = p_member;
  if v_m.user_id <> auth.uid() then
    perform private.notify(v_m.group_id, 'role', p_members => array[p_member], p_actor => private.member_id(v_m.group_id),
      p_text => case p_role when 'admin' then 'role_given' else 'role_taken' end);
  end if;
  perform private.notify(v_m.group_id, 'role', p_actor => p_member, p_text => 'role_' || p_role,
    p_members => array(select id from public.group_members where group_id = v_m.group_id and id <> p_member and user_id <> auth.uid()));$$);
select pg_temp.patch('private.retire_member(uuid)', $$perform private.notify(v_m.group_id, 'role', p_members => array[v_new]);$$,
  $$perform private.notify(v_m.group_id, 'role', p_members => array[v_new]);
      perform private.notify(v_m.group_id, 'role', p_exclude => v_new, p_actor => v_new, p_text => 'role_admin');$$);
