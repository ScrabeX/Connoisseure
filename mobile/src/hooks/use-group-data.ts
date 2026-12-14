import { useQuery } from '@tanstack/react-query';

import { getMealParticipants, getMeals, getMembers, getRatings } from '@/lib/api';

// Gleicher queryKey = gleicher Cache: Jeder Screen kann diese Hooks nutzen, geladen wird trotzdem nur einmal.
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: getMembers });
export const useMeals = () => useQuery({ queryKey: ['meals'], queryFn: getMeals });
export const useRatings = () => useQuery({ queryKey: ['ratings'], queryFn: getRatings });
export const useMealParticipants = () => useQuery({ queryKey: ['meal-participants'], queryFn: getMealParticipants });
