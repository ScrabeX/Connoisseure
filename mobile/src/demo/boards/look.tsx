import { stage } from '../stage';
import { at, type Area } from './board';

export const lookAreas: Area[] = [
  {
    title: 'Runden und Statistik',
    boards: [
      at('B5.01', 'Runden', '/?view=rounds', () => stage('ready')),
      at('B5.01a', 'Runde im Detail', '/round/3'),
      at('B5.01b', 'Karte aller Festmahle', '/?view=rounds&show=map', () => stage('ready')),
      at('B5.01d', 'Karte im Vollbild', '/round/map', () => stage('ready')),
      at('B5.01c', 'Fotos aller Festmahle', '/?view=rounds&show=photos', () => stage('ready')),
      at('B5.01e', 'Noch keine Runden', '/?view=rounds', () => stage('new')),
      at('B5.01f', 'Runden laden', '/?view=rounds', () => stage('ready', {}, { condition: 'loading' })),
      at('B5.01g', 'Nur eine Runde', '/?view=rounds&round=4', () => stage('ready')),
      at('B5.03', 'Statistik', '/?view=stats', () => stage('ready')),
      at('B5.03b', 'Statistik, noch leer', '/?view=stats', () => stage('new')),
    ],
  },
];
