import type { Story } from '@/feast/story-card';
import { findRestaurant, type Post } from './store';
import { t } from '@/lib/i18n';

export const cityOf = (name: string) => (name === 'Mo' ? 'Berlin' : 'Hannover');

export const MY_CODE = 'TOM4 82KD';

const post = (by: string, restaurantId: string, occasion: string, story: Omit<Story, 'restaurant'>): Post => ({
  id: `${by}-${restaurantId}`, by, occasion, story: { ...story, restaurant: findRestaurant(restaurantId) },
});

/** Was die Freunde geteilt haben, neueste zuerst. */
export const friendPosts: Post[] = [
  post('Bea', 'titus', 'Sonderfestmahl · gestern', { content: 'rating', look: 'green', scores: [4.5, 4.5, 4, 5], text: 'Mittagsmenü für 19 Euro, unschlagbar.', photo: 2 }),
  post('Lucas', 'broyhan', 'Festmahl mit 6 Leuten · vor 2 Tagen', { content: 'detail', look: 'dark', scores: [5, 4.5, 4.5, 4.5], text: 'Die Ente! Wie bei Oma, nur knuspriger.' }),
  post('Mo', 'lotte', 'Festmahl mit 4 Leuten · vor 5 Tagen', { content: 'plea', look: 'gingham', scores: [4, 4, 5, 4], text: 'Zwölf Plätze, Kerzen und eine Karte von Hand. Da müssen wir hin.', photo: 2 }),
  post('Bea', 'hiller', 'Festmahl mit 7 Leuten · 20. Nov.', { content: 'rating', look: 'copper', scores: [4.5, 4, 4, 4], text: 'Vegetarisch, und keiner hat’s vermisst.' }),
  post('Lucas', 'gino', 'Festmahl mit 7 Leuten · 8. Nov.', { content: 'rating', look: 'photo', scores: [4.5, 3.5, 4, 4], text: 'Beste Trüffelpasta der Stadt.', photo: 0 }),
  post('Lucas', 'bodega', 'Festmahl mit 6 Leuten · 14. Aug.', { content: 'plea', look: 'copper', scores: [4, 4, 3.5, 3.5], text: 'Zwanzig kleine Teller für einen großen Tisch.' }),
  post('Bea', 'osteria', 'Festmahl mit 6 Leuten · 5. Jun.', { content: 'detail', look: 'dark', scores: [4, 4.5, 4, 4.5], text: 'Die Gnocchi zergehen von allein.', photo: 1 }),
  post('Lucas', 'gallo', 'Sonderfestmahl · 8. Mai', { content: 'rating', look: 'gingham', scores: [4.5, 4.5, 4, 4], text: 'Mit Mama. Sie hat zweimal Nachtisch bestellt.' }),
  post('Lucas', 'krone', 'Festmahl mit 5 Leuten · 21. Feb.', { content: 'rating', look: 'green', scores: [4.5, 4, 4.5, 4.5], text: 'Kruste wie gemalt.', photo: 3 }),
];

export const postsBy = (name: string) => friendPosts.filter((shared) => shared.by === name);
/** „3 geteilt“ */
export const sharedCount = (name: string) => (postsBy(name).length ? t('{count} geteilt', { count: postsBy(name).length }) : t('noch nichts geteilt'));
