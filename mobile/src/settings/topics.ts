import type { Key } from '@/lib/i18n';

/** Worüber es Nachrichten aufs Handy gibt. */
export const topicNames = {
  roundStarts: 'Runde startet',
  deadline: 'Frist-Erinnerung',
  potClosed: 'Topf zu',
  date: 'Termin',
  drawn: 'Ausgelost',
  table: 'Tisch steht',
  feastDay: 'Tag des Festmahls',
  feastStarts: 'Festmahl startet',
  feastClosed: 'Festmahl abgeschlossen',
  ratingMissing: 'Bewertung fehlt',
  notPossible: 'Meldung „Geht nicht“',
  nudged: 'Angestupst',
  friends: 'Anfragen und Feed',
} as const;

export type Topic = keyof typeof topicNames;

export const sections: [title: Key, topics: Topic[]][] = [
  ['Runde', ['roundStarts', 'deadline', 'potClosed', 'date']],
  ['Festmahl', ['drawn', 'table', 'feastDay', 'feastStarts', 'feastClosed', 'ratingMissing']],
  ['In der Gruppe', ['notPossible', 'nudged']],
  ['Freunde', ['friends']],
];

/** Alles, was sich pro Gruppe einstellen lässt. Freundes-Nachrichten gehören zu keiner. */
export const groupTopics = sections.slice(0, 3).flatMap(([, topics]) => topics);
