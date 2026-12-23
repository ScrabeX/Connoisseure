-- Entscheidung vom 23.12.2026 (Cerell): „Mitglied pausieren“ (B6.06i) und „setzt aus“ für andere (B6.08c)
-- fallen weg, wie im Design. Aussetzen gibt es nur noch automatisch (Nachzügler, Kein Tisch, Ich kann nicht).
drop function public.set_member_paused(uuid, boolean);
drop function public.set_entry_sits_out(uuid, boolean);
update public.group_members set status = 'active' where status = 'paused';
alter table public.group_members drop constraint group_members_status_check;
alter table public.group_members add constraint group_members_status_check check (status in ('active', 'left'));
