import { FinishDialog } from '@/sheets/finish-dialog';
import { GuestSheet } from '@/sheets/guest';
import { ShareSheet } from '@/sheets/share';
import { ME, myReview } from '../data';
import { asMember, drawnMe, iRated, stage } from '../stage';
import { eveningPhotos, finishFeast, photo, type Demo, type Group, type Rating } from '../store';
import { at, home, type Area } from './board';

const half: Rating = { scores: [4.5, 0, 4, 0], comment: '', photos: [] };
const full: Rating = { scores: myReview.scores, comment: myReview.comment, photos: [] };
const guest = JSON.stringify({ scores: [4, 4, 4.5, 4.5], comment: 'Danke fürs Mitnehmen!', photos: [] } satisfies Rating);
const photographed: Partial<Group> = { photos: [photo(0, ME), photo(1, ME), photo(2, ME), ...eveningPhotos] };
/** Dein Vorschlag, du hast bewertet und drei Fotos gemacht. */
const shared: Partial<Group> = { ...drawnMe, ...iRated, ...photographed };
const running = (patch: Partial<Group> = {}, demo?: Partial<Demo>) => () => stage('running', patch, demo);
const nothing = () => {};
/** Gerade zu Ende gegangen, alle sechs und ein Gast haben bewertet. */
const over = () => {
  stage('running', {
    ...drawnMe, ...iRated, attending: ['Cerell', 'Bea', 'Lucas', ME, 'Peer', 'Daniel'], rated: ['Lucas', 'Bea', 'Cerell', ME, 'Peer', 'Daniel'], guests: ['Jana'],
    photos: ['Cerell', 'Lucas', ME, 'Lucas', 'Bea', ME, 'Peer', 'Daniel', ME].map((name, i) => photo(i, name)),
  });
  finishFeast();
};

export const feastArea: Area = {
  title: 'Festmahl und Bewerten',
  boards: [
    at('B4.01', 'Festmahl beginnen', '/feast/start', () => stage('today')),
    at('B4.01b', 'Zu wenige sind da', '/feast/start', () => stage('today', { yes: ['Cerell', 'Bea', 'Lucas'] })),
    at('B4.02', 'Gast hinzufügen', '/feast/start', () => stage('today'), <GuestSheet taken={[]} onAdd={nothing} />),
    at('B4.03', 'Gast-Link', '/feast/guest-link', running({ guests: ['Jana'] })),
    at('B4.03b', 'Gast-Link teilen', '/feast/guest-link', running({ guests: ['Jana'] }), <ShareSheet title="Gast-Link für Jana" />),
    home('B4.04d', 'Abschließen, obwohl jemand fehlt', 'running', { ...drawnMe, rated: ['Lucas', 'Cerell', ME], myRating: full }, <FinishDialog missing={['Bea', 'Peer']} />),
    at('B4.05', 'Bewerten', '/feast/rate', running(asMember)),
    at('B4.05b', 'Bewerten, halb fertig', '/feast/rate', running(asMember, { drafts: { 'dc broyhan': half } })),
    at('B4.05c', 'Bewerten, fertig', '/feast/rate', running({ ...asMember, ...photographed }, { drafts: { 'dc broyhan': full } })),
    at('B4.05e', 'Bewerten ohne Netz (auf „Bewertung abgeben“ tippen)', '/feast/rate', running({ ...asMember, ...photographed }, { drafts: { 'dc broyhan': full }, condition: 'offline' })),
    at('B4.06', 'Noten aufdecken', '/feast/reveal', running({ ...asMember, ...iRated })),
    at('B4.06c', 'Du legst vor', '/feast/reveal', running({ ...asMember, ...iRated, rated: [ME] })),
    at('B4.06d', 'Alle haben bewertet', '/feast/reveal?feast=dc-4-3', over),
    at('B4.07', 'Teilen', '/feast/share', running(shared)),
    at('B4.07b', 'Teilen, noch ohne Foto', '/feast/share', running({ ...shared, photos: eveningPhotos })),
    at('B4.07c', 'Menü des Handys (auf „Mehr“ tippen)', '/feast/share', running(shared)),
    at('B4.07d', 'Im Feed geteilt (auf „Im Feed teilen“ tippen)', '/feast/share', running(shared)),
    at('B4.08', 'Festmahl im Detail', '/feast/dc-4-3', over),
    at('B4.09', 'Foto groß', '/feast/photos?feast=saigon-4&start=1', () => stage('ready')),
    at('B4.10', 'Gast: Begrüßung', '/guest/hello', running({ guests: ['Jana'] })),
    at('B4.11', 'Gast: Bewerten', { pathname: '/guest/[step]', params: { step: 'rate', draft: guest } }, running({ guests: ['Jana'] })),
    at('B4.12', 'Gast: Danke', { pathname: '/guest/[step]', params: { step: 'thanks', draft: guest } }, running({ guests: ['Jana'] })),
    at('B4.12b', 'Gast: Link abgelaufen', '/guest/expired', running({ guests: ['Jana'] })),
    at('B4.12c', 'Gast: Schon bewertet', '/guest/used', running({ guests: ['Jana'] })),
  ],
};
