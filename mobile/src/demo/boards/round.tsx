import { DeadlineSheet } from '@/sheets/deadline';
import { GroupsSheet } from '@/sheets/groups';
import { NoTicketSheet } from '@/sheets/no-ticket';
import { NotPossibleSheet, VetoSheet } from '@/sheets/not-possible';
import { PauseSheet } from '@/sheets/pause';
import { TableSheet } from '@/sheets/table';
import { ME } from '../data';
import { addDays } from '../dates';
import { asMember, broyhan, drawnMe, iRated, jante, lastHours, stage, twentyGroups } from '../stage';
import { changeFeastDate, defaultRules, getGroup, initialDemo } from '../store';
import { at, home, type Area } from './board';

const answered = () => stage('voting', { yes: ['Cerell', 'Bea', 'Lucas', ME], no: ['Sophie'] });
const veto = { by: 'Peer', state: 'open' as const, support: ['Peer', 'Bea', 'Sophie'], against: ['Daniel'] };

export const roundAreas: Area[] = [
  {
    title: 'Gruppe und Runde',
    boards: [
      home('B3.01a', 'Sammeln, dein Vorschlag fehlt', 'collecting'),
      home('B3.01b', 'Sammeln, dein Los ist drin', 'collecting', { ...asMember, lots: ['Cerell', 'Bea', 'Lucas', ME], myLot: jante }),
      home('B3.01c', 'Sammeln als Admin', 'collecting', { lots: ['Cerell', 'Bea', 'Lucas', ME, 'Peer'], myLot: jante }),
      home('B3.01d', 'Sammeln, letzter Tag', 'collecting', { ...asMember, lots: ['Cerell', 'Bea', 'Lucas', 'Peer', 'Daniel', 'Sophie'], ...lastHours(initialDemo.groups[0]) }),
      home('B3.01e', 'Alle Lose sind drin', 'collecting', { lots: ['Cerell', 'Bea', 'Lucas', ME, 'Peer', 'Sophie', 'Daniel'], myLot: jante }),
      home('B3.02a', 'Topf zu, warten auf den Termin', 'closed', asMember),
      home('B3.02b', 'Topf zu als Admin', 'closed'),
      home('B3.02c', 'Über den Termin abstimmen', 'voting', asMember),
      at('B3.02d', 'Neuer Termin, alle sind noch mal gefragt', '/', () => {
        stage('voting', asMember);
        const { date, answerBy } = getGroup();
        changeFeastDate(addDays(date, 1), addDays(answerBy, 1), 'Cerell');
      }),
      home('B3.03a', 'Bereit, gleich wird ausgelost', 'ready', asMember),
      home('B3.03b', 'Bereit als Admin', 'ready'),
      home('B3.04a', 'Ausgelost, du bist dran', 'drawn', drawnMe),
      home('B3.04b', 'Ausgelost, Lucas ist dran', 'drawn', asMember),
      home('B3.04c', 'Der Tisch steht', 'booked', asMember),
      home('B3.04d', 'Tag des Festmahls', 'today', drawnMe),
      home('B3.04e', 'Tag des Festmahls als Admin', 'today'),
      at('B3.04f', 'Restaurant-Karte im Vollbild', '/restaurant/map?id=broyhan&x=5390&y=8042&m=1.8&middle=500', () => stage('drawn')),
      home('B3.05a', 'Läuft, noch nicht bewertet', 'running', asMember),
      home('B3.05b', 'Läuft, du hast bewertet', 'running', { ...asMember, ...iRated }),
      home('B3.05c', 'Läuft, du kannst früher abschließen', 'running', { ...drawnMe, ...iRated }),
      home('B3.05d', 'Läuft, du warst nicht dabei', 'running', { ...asMember, attending: ['Cerell', 'Bea', 'Lucas', 'Daniel', 'Peer'] }),
      home('B3.06a', 'Runde durch', 'finished', asMember),
      home('B3.06b', 'Runde durch als Admin', 'finished'),
      home('B3.07a', 'Pausiert', 'paused', asMember),
      home('B3.07b', 'Pausiert als Admin', 'paused'),
      home('B3.08a', 'Neue Gruppe als Admin', 'new'),
      home('B3.08b', 'Neue Gruppe als Mitglied', 'new', { admins: ['Cerell'], members: ['Cerell', 'Bea', ME] }),
      at('B3.08c', 'Startseite lädt', '/', () => stage('collecting', {}, { condition: 'loading' })),
      at('B3.08d', 'Startseite, Fehler', '/', () => stage('collecting', {}, { condition: 'error' })),
      home('B3.09', 'Gruppe wechseln', 'collecting', asMember, <GroupsSheet />),
      at('B3.09b', '20 Gruppen, mehr gehen nicht', '/', twentyGroups, <GroupsSheet />),
    ],
  },
  {
    title: 'Vorschlagen',
    boards: [
      at('B3.11a', 'Was schlägst du vor?', '/propose'),
      at('B3.11', 'Restaurant suchen', '/propose/search?q=Bro'),
      at('B3.11b', 'Auf der Karte suchen', '/propose/map'),
      at('B3.11c', 'Nichts gefunden', '/propose/search?q=Zur Alten Mühle Linden'),
      at('B3.12', 'Von Hand anlegen', '/propose/create?name=Zur Alten Mühle'),
      at('B3.13', 'Plädoyer schreiben', { pathname: '/propose/plea', params: { restaurant: 'jante', draft: jante.plea } }),
      at('B3.13b', 'Plädoyer fehlt (auf „In den Topf werfen“ tippen)', '/propose/plea?restaurant=jante'),
      at('B3.14', 'Einwurf (auf „In den Topf werfen“ tippen)', { pathname: '/propose/plea', params: { restaurant: 'jante', draft: jante.plea } }),
      at('B3.15', 'Vorschlag ändern', '/propose/plea?change=1', () => stage('collecting', { lots: ['Cerell', 'Bea', 'Lucas', ME], myLot: jante })),
    ],
  },
  {
    title: 'Ticket, Termin und Auslosung',
    boards: [
      at('B3.16', 'Goldenes Ticket einlösen', '/ticket', () => stage('closed')),
      home('B3.16b', 'Kein Ticket mehr', 'closed', { ticketsLeft: 0 }, <NoTicketSheet />),
      home('B3.16c', 'Nachzügler mit Ticket', 'closed', { ...asMember, lots: ['Cerell', 'Bea', 'Lucas', 'Peer', 'Sophie', 'Daniel'], myLot: null }),
      at('B3.17', 'Frist ändern', '/round/manage', () => stage('collecting'), <DeadlineSheet />),
      at('B3.18', 'Runde pausieren', '/round/manage', () => stage('collecting'), <PauseSheet />),
      at('B3.19', 'Neue Runde starten', '/round/new', () => stage('finished')),
      at('B3.20', 'Termin festlegen', '/round/date', () => stage('closed')),
      at('B3.21', 'Stand der Abstimmung', '/round/date-status', answered),
      at('B3.21b', 'Termin ändern (am Rad drehen)', '/round/date', answered),
      at('B3.22', 'Live-Auslosung', '/round/draw', () => stage('ready')),
      at('B3.23', 'Du bist dran', '/round/drawn', () => stage('drawn', drawnMe)),
      at('B3.24', 'Tisch bestätigen, mit Termin', '/round/drawn', () => stage('drawn', drawnMe), <TableSheet />),
      at('B3.24b', 'Tisch bestätigen, spontan', '/round/drawn', () => stage('drawn', { ...drawnMe, rules: { ...defaultRules, planned: false }, date: new Date(2026, 11, 19, 19, 0) }), <TableSheet />),
    ],
  },
  {
    title: 'Absage und Veto',
    boards: [
      at('B3.25', 'Geht nicht? Du bist dran', '/round/drawn', () => stage('drawn', drawnMe), <NotPossibleSheet />),
      home('B3.25b', 'Lucas hat abgesagt', 'ready', { ...asMember, cancelled: { ...broyhan, by: 'Lucas' } }),
      home('B3.26', 'Geht nicht? Veto einlegen', 'drawn', asMember, <VetoSheet />),
      home('B3.27', 'Veto, die Gruppe stimmt ab', 'drawn', { ...asMember, veto }),
      home('B3.27b', 'Veto, du hast es eingelegt', 'drawn', { ...asMember, veto: { ...veto, by: ME, support: [ME, 'Bea', 'Sophie'] } }),
      home('B3.28', 'Veto angenommen', 'drawn', { ...asMember, veto: { ...veto, state: 'accepted' } }),
      home('B3.28b', 'Veto angenommen, du nennst Ersatz', 'drawn', { ...drawnMe, veto: { ...veto, state: 'accepted' } }),
      home('B3.28c', 'Veto abgelehnt', 'booked', { ...asMember, veto: { ...veto, support: ['Peer', 'Bea'], state: 'rejected' } }),
    ],
  },
];
