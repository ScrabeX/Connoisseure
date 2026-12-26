import { FORMER, gino, inventReview, ME, person, totalScore, type Feast, type Review, type Scores } from './data';
import { average, averages, currentFeast, findRestaurant, type Demo, type Group } from './store';

/** Alle abgeschlossenen Festmahle der Gruppe, neueste zuerst. */
export const allFeasts = (group: Group): Feast[] => [...[...group.done].reverse(), ...group.rounds.flatMap((round) => [...round.feasts].sort((a, b) => b.no - a.no))];

/** Dazu das Festmahl, das im Design auf der Startseite steht, in seiner Runde aber fehlt. */
const withGino = (group: Group) => (group.id === 'dc' ? [...allFeasts(group), gino] : allFeasts(group));

/** Das letzte Festmahl. Solange Runde 3 die letzte fertige der Connoisseure ist, das aus dem Design. */
export const lastFeast = (group: Group): Feast | undefined => group.done.at(-1) ?? (group.id === 'dc' && group.rounds[0]?.no === 3 ? gino : allFeasts(group)[0]);

/** Ein Eintrag pro Restaurant mit allen Besuchen, neuester zuerst. */
export function visits(feasts: Feast[]) {
  const ids = [...new Set(feasts.map((feast) => feast.restaurantId))];
  return ids.map((id) => {
    const own = feasts.filter((feast) => feast.restaurantId === id);
    return { restaurant: findRestaurant(id), feasts: own, score: average(own.map((feast) => feast.score)) };
  });
}

/** Schnitt der Festmahle, die jemand vorgeschlagen hat. Beste zuerst. */
export const bestPickers = (feasts: Feast[]) => averages(feasts.map(({ by, score }) => ({ name: by, score })));

/** Wer bei älteren Festmahlen am Tisch saß. Sophie hat sie im Design verpasst. */
const atTable = ({ members, former }: Group) => [...members.filter((name) => name !== 'Sophie'), ...Array<string>(former).fill(FORMER)];

/** Ältere Festmahle haben keine eigenen Bilder, sie bekommen Platzhalter. */
const inventPhotos = (feast: Feast, names: string[]) => Array.from({ length: 9 }, (_, i) => ({ photo: feast.photo + i, by: person(names[(feast.no + i) % names.length]) }));

/** Ein Festmahl mit allen Bewertungen und Fotos. `current` ist das laufende. */
export function feastDetails(group: Group, id: string | undefined) {
  const feast = id === undefined || id === 'current' ? currentFeast(group) : withGino(group).find((other) => other.id === id);
  if (!feast) return;
  const names = atTable(group);
  const reviews = feast.reviews ?? names.map((by, i) => ({
    ...inventReview(by, feast.score, i + feast.no),
    ...(feast.quote?.by === by && { comment: feast.quote.text }),
  }));
  const photos = [...(group.laterPhotos[feast.id] ?? []), ...(feast.photos ?? inventPhotos(feast, names))];
  const there = (feast.attending ?? names).includes(ME);
  return { ...feast, reviews, photos, there };
}

/** Alle Besuche der Gruppe in einem Restaurant mit Bewertungen und Fotos, neueste zuerst. */
export const visitsTo = (group: Group, restaurantId: string) =>
  withGino(group).filter((feast) => feast.restaurantId === restaurantId).flatMap((feast) => feastDetails(group, feast.id) ?? []);

/** Die eigene Note für ein Restaurant, falls man schon dort war: aus dem Sonderfestmahl, sonst vom letzten Besuch mit einer Gruppe. */
export function myScore({ specials, groups }: Demo, restaurantId: string): number | undefined {
  const special = specials.find((other) => other.restaurantId === restaurantId);
  if (special) return totalScore(special.rating.scores);
  const [mine] = groups.flatMap((group) => visitsTo(group, restaurantId)).flatMap(({ reviews, weights }) => reviews.filter(({ by }) => by === ME).map(({ scores }) => totalScore(scores, weights)));
  return mine;
}

/** Schnitt je Kategorie. */
export const averageScores = (reviews: Review[]) => [0, 1, 2, 3].map((i) => average(reviews.map((review) => review.scores[i]))) as Scores;
