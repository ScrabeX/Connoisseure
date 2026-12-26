import { router } from 'expo-router';

import { RoundFilterSheet } from '@/sheets/round-filter';
import { stage } from '../stage';
import { at, type Area } from './board';

export const lookAreas: Area[] = [
  {
    title: 'Runden und Statistik',
    boards: [
      at('B5.01', 'Runden', '/?view=rounds', () => stage('ready')),
      at('B5.01a', 'Runde im Detail', '/round/3'),
      at('B5.01b', 'Karte aller Festmahle', '/?view=rounds&show=map', () => stage('ready')),
      at('B5.01c', 'Fotos aller Festmahle', '/?view=rounds&show=photos', () => stage('ready')),
      at('B5.01d', 'Runde wählen', '/?view=rounds', () => stage('ready'), <RoundFilterSheet value={null} onApply={(round) => router.setParams({ round: round?.toString() })} />),
      at('B5.01e', 'Noch keine Runden', '/?view=rounds', () => stage('new')),
      at('B5.01f', 'Runden laden', '/?view=rounds', () => stage('ready', {}, { condition: 'loading' })),
      at('B5.01g', 'Nur eine Runde', '/?view=rounds&round=4', () => stage('ready')),
      at('B5.01h', 'Karte im Vollbild', '/round/map', () => stage('ready')),
      at('B5.01i', 'Karte, noch nirgends gegessen', '/?view=rounds&show=map', () => stage('collecting', { round: 1, rounds: [] })),
      at('B5.03', 'Statistik', '/?view=stats', () => stage('ready')),
      at('B5.03b', 'Statistik, noch leer', '/?view=stats', () => stage('new')),
    ],
  },
];
