-- Alles, was umzieht, aus der alten Datenbank der Web-App als ein JSON. Liest nur.
select jsonb_build_object(
  'members', (select jsonb_agg(to_jsonb(x)) from public.members x),
  'rotations', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.rotations x),
  'rotation_entries', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.rotation_entries x),
  'meals', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.meals x),
  'meal_participants', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.meal_participants x),
  'ratings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.ratings x),
  'saved_restaurants', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.saved_restaurants x),
  'restaurant_contacts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.restaurant_contacts x),
  'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', r.photo_path, 'thumb', exists (
      select 1 from storage.objects o where o.bucket_id = 'rating-photos' and o.name = regexp_replace(r.photo_path, '\.jpg$', '-thumb.jpg')))), '[]')
    from public.ratings r where r.photo_path is not null)
) as d;
