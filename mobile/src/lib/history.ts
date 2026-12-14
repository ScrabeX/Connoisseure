import type { Meal, Rating } from '@/lib/api';

// Essen zählt dreifach, wie in der Web-App.
const CATEGORY_WEIGHTS = { food: 3, service: 1, ambience: 1, value_for_money: 1 } as const;
const TOTAL_WEIGHT = Object.values(CATEGORY_WEIGHTS).reduce((sum, weight) => sum + weight, 0);

export type ActivityKind = 'proposed' | 'started' | 'completed' | 'rated';

export type ActivityEvent = {
  key: string;
  kind: ActivityKind;
  at: string;
  mealId: string;
  restaurantName: string;
  memberId: string | null;
  score: number | null;
};

export function isNeutralMeal(meal: Meal) {
  return meal.is_neutral || meal.creator_member_id === null;
}

function ratingScore(rating: Rating): number | null {
  const categories = Object.entries(CATEGORY_WEIGHTS) as [keyof typeof CATEGORY_WEIGHTS, number][];
  const values = categories.map(([category]) => Number(rating[category]));
  if (!values.every(Number.isFinite)) return null;
  return categories.reduce((sum, [, weight], index) => sum + values[index] * weight, 0) / TOTAL_WEIGHT;
}

/** Durchschnitt der Bewertungen; die eigene Bewertung der vorschlagenden Person zählt nicht, außer bei neutralen Fressungen. */
export function mealScore(meal: Meal, ratings: Rating[]): number | null {
  const scores = ratings
    .filter((rating) => rating.meal_id === meal.id)
    .filter((rating) => isNeutralMeal(meal) || rating.member_id !== meal.creator_member_id)
    .map(ratingScore)
    .filter((score) => score !== null);
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
}

const newestFirst = (left: string, right: string) => new Date(right).getTime() - new Date(left).getTime();

export function completedMeals(meals: Meal[]) {
  return meals
    .filter((meal) => meal.status === 'completed')
    .sort((left, right) => newestFirst(left.completed_at ?? left.created_at, right.completed_at ?? right.created_at));
}

/** Vorgeschlagen, gestartet, bewertet, abgeschlossen: neueste zuerst. */
export function activityEvents(meals: Meal[], ratings: Rating[]): ActivityEvent[] {
  const mealsById = new Map(meals.map((meal) => [meal.id, meal]));
  const event = (meal: Meal, kind: ActivityKind, at: string, memberId: string | null = null, score: number | null = null) =>
    ({ key: `${kind}-${meal.id}-${memberId ?? ''}`, kind, at, mealId: meal.id, restaurantName: meal.restaurant_name, memberId, score });

  const mealEvents = meals.flatMap((meal) => [
    event(meal, 'proposed', meal.created_at, isNeutralMeal(meal) ? null : meal.creator_member_id),
    ...(meal.started_at && meal.status !== 'waiting' ? [event(meal, 'started', meal.started_at)] : []),
    ...(meal.status === 'completed' && meal.completed_at ? [event(meal, 'completed', meal.completed_at, null, mealScore(meal, ratings))] : []),
  ]);
  const ratingEvents = ratings.flatMap((rating) => {
    const meal = mealsById.get(rating.meal_id);
    return meal && rating.rated_at ? [event(meal, 'rated', rating.rated_at, rating.member_id)] : [];
  });

  return [...mealEvents, ...ratingEvents]
    .filter((activity) => !Number.isNaN(new Date(activity.at).getTime()))
    .sort((left, right) => newestFirst(left.at, right.at));
}
