// Die Datenformen, die die App vom Backend bekommt. Ein anderes Backend muss genau diese liefern.

export type Member = {
  id: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
};

export type MealStatus = 'waiting' | 'running' | 'completed';

export type Meal = {
  id: string;
  restaurant_name: string;
  place: string | null;
  maps_url: string | null;
  note: string | null;
  creator_member_id: string | null;
  is_neutral: boolean;
  status: MealStatus;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  confirmed_at: string | null;
};

export type Rating = {
  meal_id: string;
  member_id: string;
  food: number;
  service: number;
  ambience: number;
  value_for_money: number;
  comment: string | null;
  rated_at: string | null;
  photo_path: string | null;
};

export type MealParticipant = {
  meal_id: string;
  member_id: string;
  selected_at: string;
};
