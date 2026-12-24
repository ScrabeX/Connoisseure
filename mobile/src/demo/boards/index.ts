import { feastArea } from './feast';
import { lookAreas } from './look';
import { roundAreas } from './round';

/** Alle Screens des Designs, in der Reihenfolge der Seiten. */
export const areas = [...roundAreas, feastArea, ...lookAreas];
export const boards = areas.flatMap((area) => area.boards);
