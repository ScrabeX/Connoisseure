import { databaseError, supabase } from './client';
import type { Meal, MealParticipant, Rating } from './types';

export async function getMeals(): Promise<Meal[]> {
  const { data, error } = await supabase
    .from('meals')
    .select('id,restaurant_name,place,maps_url,note,creator_member_id,is_neutral,status,created_at,started_at,completed_at,confirmed_at')
    .order('created_at', { ascending: false });
  if (error) throw databaseError('Fressungen konnten nicht geladen werden', error);
  return data;
}

export async function getRatings(): Promise<Rating[]> {
  const { data, error } = await supabase
    .from('ratings')
    .select('meal_id,member_id,food,service,ambience,value_for_money,comment,rated_at,photo_path');
  if (error) throw databaseError('Bewertungen konnten nicht geladen werden', error);
  return data;
}

export async function getMealParticipants(): Promise<MealParticipant[]> {
  const { data, error } = await supabase.from('meal_participants').select('meal_id,member_id,selected_at');
  if (error) throw databaseError('Teilnehmende konnten nicht geladen werden', error);
  return data;
}
