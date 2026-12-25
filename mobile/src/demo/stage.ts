import { finishedRounds, fourthRound, initialsOf, markthalle, ME, myReview, othersLots, saigon } from './data';
import { before, eveningPhotos, FEAST_DATE, initialDemo, makeGroup, setDemo, type Demo, type Group, type Phase } from './store';

const connoisseure = initialDemo.groups[0];
export const broyhan = othersLots.Lucas;
export const jante = { restaurantId: 'jante', plea: 'Kleine Karte, großes Kino. Das Menü wechselt jede Woche.' };

// Ab der ersten Auslosung sind wir mitten in der Runde: zwei Festmahle sind durch, Bea und Cerell waren schon dran.
const midRound: Partial<Group> = { done: [markthalle, saigon], lots: ['Lucas', ME, 'Peer', 'Sophie', 'Daniel'], myLot: jante, ticketsLeft: 1 };
const coming: Partial<Group> = { ...midRound, yes: ['Cerell', 'Bea', 'Lucas', ME, 'Peer', 'Daniel'], no: ['Sophie'] };
const drawn: Partial<Group> = { ...coming, lots: [ME, 'Peer', 'Sophie', 'Daniel'], drawn: { ...broyhan, by: 'Lucas' } };

const phases: Record<Phase, Partial<Group>> = {
  new: { members: [ME, 'Cerell'], admins: [ME], round: 1, rounds: [], lots: [] },
  collecting: {},
  closed: { lots: connoisseure.members, myLot: jante, ticketsLeft: 1 },
  voting: { lots: connoisseure.members, myLot: jante, ticketsLeft: 1, yes: ['Cerell', 'Bea', 'Lucas'], no: ['Peer'] },
  ready: coming,
  drawn,
  booked: drawn,
  today: { ...drawn, yes: ['Cerell', 'Bea', 'Lucas', ME, 'Peer', 'Daniel'] },
  running: { ...drawn, attending: ['Cerell', 'Bea', 'Lucas', ME, 'Peer'], rated: ['Cerell', 'Bea', 'Lucas'], photos: eveningPhotos },
  finished: { lots: [], rounds: [fourthRound, ...finishedRounds] },
  paused: { ...midRound, pausedFrom: 'ready' },
};

/** Stellt „Die Connoisseure“ auf eine Phase, so wie sie im Design steht. Alles andere fängt von vorne an. */
export function stage(phase: Phase, patch: Partial<Group> = {}, demo: Partial<Demo> = {}) {
  const group: Group = { ...connoisseure, phase, date: FEAST_DATE, ...phases[phase], ...patch };
  setDemo((state) => ({ ...initialDemo, testButton: state.testButton, signedIn: true, groupId: 'dc', groups: [group, ...initialDemo.groups.slice(1)], ...demo }));
}

/** Noch drei Stunden, dann ist der Topf zu. */
export const lastHours = (group: Group): Partial<Group> => ({ now: before(group.deadline, 3.211) });
/** Als Mitglied statt als Admin. */
export const asMember: Partial<Group> = { admins: ['Cerell'] };
/** Dein eigener Vorschlag wurde gezogen. */
export const drawnMe: Partial<Group> = { lots: ['Lucas', 'Peer', 'Sophie', 'Daniel'], drawn: { ...broyhan, by: ME } };

/** Du hast bewertet, Peer noch nicht. */
export const iRated: Partial<Group> = { rated: ['Cerell', 'Bea', 'Lucas', ME], myRating: { ...myReview, photos: [] } };

const more = [
  'Kollegen Nordstadt', 'Pizza am Montag', 'Volleyball', 'Lesekreis Linden', 'Doppelkopf', 'Laufgruppe Maschsee', 'WG Limmerstraße', 'Chor Südstadt', 'Abi 2012', 'Elternabend', 'Kletterhalle', 'Bürorunde', 'Nachbarn aus Haus 7',
  'Spieleabend', 'Radtour', 'Kino am Donnerstag', 'Alte Freunde',
];
/** So viele Gruppen, wie höchstens gehen. */
export function twentyGroups() {
  stage('collecting', { ...asMember, lots: ['Cerell', 'Bea', 'Lucas', ME], myLot: jante });
  const states: Partial<Group>[] = [{ phase: 'collecting', lots: ['Jana'] }, { phase: 'drawn', drawn: { ...broyhan, by: 'Lena' }, lots: ['Jana'] }, { phase: 'collecting', lots: ['Jana', ME], myLot: jante }];
  const added = more.map((name, i) => makeGroup({ id: `more-${i}`, name, initials: initialsOf(name), members: ['Lena', 'Jana', 'Karl', ME], admins: ['Lena'], ...states[i % states.length] }));
  setDemo(({ groups }) => ({ groups: [...groups, ...added] }));
}
