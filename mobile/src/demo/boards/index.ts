import { accountAreas } from './account';
import { feastArea } from './feast';
import { friendsArea } from './friends';
import { lookAreas } from './look';
import { placesArea } from './places';
import { roundAreas } from './round';

/** Alle Screens des Designs, in der Reihenfolge der Seiten. */
export const areas = [...accountAreas, ...roundAreas, feastArea, ...lookAreas, placesArea, friendsArea];
export const boards = areas.flatMap((area) => area.boards);
