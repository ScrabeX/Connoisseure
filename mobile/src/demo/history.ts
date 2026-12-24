import { person, type Feast } from './data';
import { average, findRestaurant, type Group } from './store';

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
