import { NoteSheet } from '@/places/note';
import { feast, finishedRounds, ME } from '../data';
import { stage } from '../stage';
import { initialDemo, type Demo, type Group } from '../store';
import { at, type Area } from './board';

const saved = initialDemo.saved.slice(0, 4);
const withSaved = (demo: Partial<Demo> = {}) => () => stage('collecting', {}, { saved, ...demo });

/** Zweimal im Jante: in der ersten Runde und in dieser. */
const janteTwice: Partial<Group> = {
  done: [feast('saigon', 'Cerell', 4, 1, '29. Nov.', 'So', 3.9, 0), feast('jante', ME, 4, 2, '4. Dez.', 'Fr', 4.6, 1, { text: 'Kleine Karte, großes Kino. Nur das Dessert war zu süß.', by: 'Lucas' })],
  rounds: finishedRounds.map((round) => (round.no === 1 ? { ...round, feasts: [...round.feasts, feast('jante', 'Bea', 1, 6, '12. Mär.', 'Do', 4.5, 3, { text: 'Wir kommen wieder, allein wegen des Brots.', by: 'Bea' })] } : round)),
};

export const placesArea: Area = {
  title: 'Restaurant und Merkliste',
  boards: [
    at('B5.02', 'Restaurant', '/restaurant/jante', () => stage('ready', janteTwice, { saved })),
    at('B5.02b', 'Restaurant von Hand, noch nie besucht', '/restaurant/muehle', withSaved()),
    at('B5.04', 'Merkliste', '/saved', withSaved()),
    at('B5.04b', 'Merkliste, noch leer', '/saved', withSaved({ saved: [] })),
    at('B5.04c', 'Restaurant merken', '/save-restaurant?q=Titus', withSaved()),
    at('B5.04d', 'Notiz ändern', '/restaurant/muehle', withSaved(), <NoteSheet restaurantId="muehle" />),
    at('B5.04e', 'Von der Merkliste nehmen (auf ein Lesezeichen tippen)', '/saved', withSaved()),
  ],
};
