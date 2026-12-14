import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Meal, Rating } from './api/types.ts';
import { relativeTime } from './format.ts';
import { activityEvents, completedMeals, mealScore } from './history.ts';

const meal = (overrides: Partial<Meal>): Meal => ({
  id: 'meal-1', restaurant_name: 'Testlokal', place: null, maps_url: null, note: null,
  creator_member_id: 'anna', is_neutral: false, status: 'completed',
  created_at: '2026-12-01T18:00:00Z', started_at: '2026-12-02T18:00:00Z', completed_at: '2026-12-03T18:00:00Z', confirmed_at: null,
  ...overrides,
});

const rating = (memberId: string, food: number, rest: number, ratedAt = '2026-12-02T20:00:00Z'): Rating => ({
  meal_id: 'meal-1', member_id: memberId, food, service: rest, ambience: rest, value_for_money: rest,
  comment: 'ok', rated_at: ratedAt, photo_path: null,
});

test('mealScore weights food threefold and ignores the proposer', () => {
  const ratings = [rating('anna', 5, 5), rating('ben', 4, 1), rating('cem', 2, 5)];
  // ben: (4·3 + 1·3) / 6 = 2,5 · cem: (2·3 + 5·3) / 6 = 3,5 → 3,0; annas 5,0 zählt nicht.
  assert.equal(mealScore(meal({}), ratings), 3);
});

test('mealScore counts everyone for neutral meals and is null without ratings', () => {
  const neutral = meal({ is_neutral: true, creator_member_id: null });
  assert.equal(mealScore(neutral, [rating('anna', 5, 5), rating('ben', 3, 3)]), 4);
  assert.equal(mealScore(meal({}), [rating('anna', 5, 5)]), null);
});

test('completedMeals keeps only completed meals, newest first', () => {
  const meals = [
    meal({ id: 'old', completed_at: '2026-01-01T00:00:00Z' }),
    meal({ id: 'running', status: 'running', completed_at: null }),
    meal({ id: 'new', completed_at: '2026-06-01T00:00:00Z' }),
  ];
  assert.deepEqual(completedMeals(meals).map(({ id }) => id), ['new', 'old']);
});

test('activityEvents lists every step, newest first', () => {
  const kinds = activityEvents([meal({})], [rating('ben', 4, 4)]).map(({ kind, memberId }) => `${kind}:${memberId}`);
  assert.deepEqual(kinds, ['completed:null', 'rated:ben', 'started:null', 'proposed:anna']);
});

test('relativeTime speaks German', () => {
  const now = new Date(2026, 11, 14, 12);
  assert.equal(relativeTime(new Date(2026, 11, 14, 8).toISOString(), now), 'heute');
  assert.equal(relativeTime(new Date(2026, 11, 13, 23).toISOString(), now), 'gestern');
  assert.equal(relativeTime(new Date(2026, 11, 10).toISOString(), now), 'vor 4 Tagen');
  assert.equal(relativeTime(new Date(2026, 11, 3).toISOString(), now), 'letzte Woche');
});
