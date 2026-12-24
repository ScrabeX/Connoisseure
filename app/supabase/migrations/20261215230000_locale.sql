-- Mehrere Sprachen vorbereiten (15.12.): jede Person hat eine Sprache. Die App zeigt Texte in dieser
-- Sprache; Push-Nachrichten und Fehlertexte werden später nach dieser Sprache übersetzt.
-- Bis dahin bleibt alles Deutsch, nur der Schalter ist da.
alter table public.profiles add column locale text not null default 'de' check (locale in ('de', 'en'));

create function public.set_my_locale(p_locale text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte zuerst anmelden.';
  end if;
  if p_locale not in ('de', 'en') then
    raise exception 'Unbekannte Sprache.';
  end if;
  update public.profiles set locale = p_locale where id = auth.uid();
end;
$$;

revoke all on function public.set_my_locale(text) from public, anon;
grant execute on function public.set_my_locale(text) to authenticated, service_role;
