import { FORMER, inventReview, person, type Feast, type Review, type Scores } from './data';
import { average, currentFeast, findRestaurant, type Group } from './store';

/** Alle abgeschlossenen Festmahle der Gruppe, neueste zuerst. */
export const allFeasts = (group: Group): Feast[] => [...[...group.done].reverse(), ...group.rounds.flatMap((round) => [...round.feasts].sort((a, b) => b.no - a.no))];

/** Ein Eintrag pro Restaurant mit allen Besuchen, neuester zuerst. */
export function visits(feasts: Feast[]) {
  const ids = [...new Set(feasts.map((feast) => feast.restaurantId))];
  return ids.map((id) => {
    const own = feasts.filter((feast) => feast.restaurantId === id);
    return { restaurant: findRestaurant(id), feasts: own, score: average(own.map((feast) => feast.score)) };
  });
}

/** Schnitt der Festmahle, die jemand vorgeschlagen hat. Beste zuerst. */
export function bestPickers(feasts: Feast[]) {
  const names = [...new Set(feasts.map((feast) => feast.by))];
  return names
    .map((name) => ({ name, score: average(feasts.filter((feast) => feast.by === name).map((feast) => feast.score)) }))
    .sort((a, b) => b.score - a.score);
}

/** Welche Note jede Person im Schnitt vergibt, Strengste zuerst. */
export const strictness: [name: string, score: number][] = [['Peer', 3.6], ['Tom', 4], ['Daniel', 4.1], ['Lucas', 4.2], ['Cerell', 4.3], ['Sophie', 4.4], ['Bea', 4.6]];

const photographers = ['Lucas', 'Tom', 'Bea', 'Cerell', 'Daniel', 'Peer'];
/** Ältere Festmahle haben keine eigenen Bilder, sie bekommen Platzhalter. */
export const photosOf = (feast: Feast, count = 6) =>
  Array.from({ length: count }, (_, i) => ({ photo: feast.photo + i, by: person(photographers[(feast.no + i) % photographers.length]) }));

/** Ein Festmahl mit allen Bewertungen und Fotos. `current` ist das laufende. */
export function feastDetails(group: Group, id: string | undefined) {
  const feast = id === undefined || id === 'current' ? currentFeast(group) : allFeasts(group).find((other) => other.id === id);
  if (!feast) return;
  const names = [...group.members.filter((name) => name !== 'Sophie'), ...Array<string>(group.former).fill(FORMER)];
  const reviews = feast.reviews ?? names.map((by, i) => ({
    ...inventReview(by, feast.score + ((names.length - 1) / 2 - i) * 0.24, i + feast.no),
    ...(feast.quote?.by === by && { comment: feast.quote.text }),
  }));
  return { ...feast, reviews, photos: feast.photos ?? photosOf(feast, 9) };
}

/** Alle Besuche der Gruppe in einem Restaurant mit Bewertungen und Fotos, neueste zuerst. */
export const visitsTo = (group: Group, restaurantId: string) =>
  allFeasts(group).filter((feast) => feast.restaurantId === restaurantId).flatMap((feast) => feastDetails(group, feast.id) ?? []);

/** Schnitt je Kategorie. */
export const averageScores = (reviews: Review[]) => [0, 1, 2, 3].map((i) => average(reviews.map((review) => review.scores[i]))) as Scores;
