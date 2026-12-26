import type { Story } from '@/feast/story';
import { findRestaurant, useDemo, type Post } from './store';

export const cityOf = (name: string) => (name === 'Mo' ? 'Berlin' : 'Hannover');

export const MY_CODE = 'TOM4 82KD';

const post = (by: string, restaurantId: string, occasion: string, story: Omit<Story, 'restaurant'>): Post => ({
  id: `${by}-${restaurantId}`, by, occasion, story: { ...story, restaurant: findRestaurant(restaurantId) },
});

/** Was die Freunde geteilt haben, neueste zuerst. */
export const friendPosts: Post[] = [
  post('Mo', 'clichy', 'Sonderfestmahl · vor 2 Std.', { content: 'rating', design: 'glass', color: 'copper', scores: [3.5, 4, 4.5, 2.5], text: 'Jeder Gang ein kleines Theater. Satt war ich danach nicht.', photo: 1 }),
  post('Bea', 'titus', 'Sonderfestmahl · gestern', { content: 'rating', design: 'receipt', color: 'mint', scores: [4.5, 4.5, 4, 5], text: 'Mittagsmenü für 19 Euro, unschlagbar.', photo: 6 }),
  post('Lucas', 'broyhan', 'Festmahl mit 6 Leuten · vor 2 Tagen', { content: 'detail', design: 'huge', color: 'green', scores: [5, 4.5, 4.5, 4.5], text: 'Die Ente! Wie bei Oma, nur knuspriger.' }),
  post('Mo', 'lotte', 'Festmahl mit 4 Leuten · vor 5 Tagen', { content: 'plea', design: 'cinema', color: 'copper', scores: [4, 4, 5, 4], text: 'Zwölf Plätze, Kerzen und eine Karte von Hand. Da müssen wir hin.', photo: 4 }),
  post('Bea', 'hiller', 'Festmahl mit 7 Leuten · 20. Nov.', { content: 'rating', design: 'words', color: 'copper', scores: [4.5, 4, 4, 4], text: 'Vegetarisch, und keiner hat’s vermisst.' }),
  post('Lucas', 'gino', 'Festmahl mit 7 Leuten · 8. Nov.', { content: 'rating', design: 'pure', color: 'dark', scores: [4.5, 3.5, 4, 4], text: 'Beste Trüffelpasta der Stadt.', photo: 3 }),
  post('Lucas', 'bodega', 'Festmahl mit 6 Leuten · 14. Aug.', { content: 'plea', design: 'plate', color: 'cream', scores: [4, 4, 3.5, 3.5], text: 'Zwanzig kleine Teller für einen großen Tisch.' }),
  post('Bea', 'osteria', 'Festmahl mit 6 Leuten · 5. Jun.', { content: 'detail', design: 'lot', color: 'green', scores: [4, 4.5, 4, 4.5], text: 'Die Gnocchi zergehen von allein.', photo: 1 }),
  post('Lucas', 'gallo', 'Sonderfestmahl · 8. Mai', { content: 'rating', design: 'pott', color: 'cream', scores: [4.5, 4.5, 4, 4], text: 'Mit Mama. Sie hat zweimal Nachtisch bestellt.' }),
  post('Lucas', 'krone', 'Festmahl mit 5 Leuten · 21. Feb.', { content: 'rating', design: 'seal', color: 'copper', scores: [4.5, 4, 4.5, 4.5], text: 'Kruste wie gemalt.', photo: 0 }),
];

export const findPost = (id: string) => [...useDemo.getState().shared, ...friendPosts].find((other) => other.id === id);
export const postsBy = (name: string) => friendPosts.filter((shared) => shared.by === name);
/** „3 geteilt“ */
export const sharedCount = (name: string) => (postsBy(name).length ? `${postsBy(name).length} geteilt` : 'noch nichts geteilt');
