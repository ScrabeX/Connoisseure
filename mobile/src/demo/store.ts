import { create } from 'zustand';

import type { TablePhoto } from '@/components/photo';
import { finishedRounds, markthalle, ME, myReview, othersLots, person, restaurants, reviews, totalScore, type Feast, type Restaurant, type Round, type Scores } from './data';

// Der ganze Zustand des Prototyps liegt im Speicher. Beim Neuladen fängt alles von vorne an.

export type Phase = 'new' | 'collecting' | 'closed' | 'voting' | 'ready' | 'drawn' | 'booked' | 'today' | 'running' | 'finished' | 'paused';

export type Lot = { restaurantId: string; plea: string };
export type Rating = { scores: Scores; comment: string; photos: number[] };

export type Rules = {
  planned: boolean;
  minimum: number;
  tickets: number;
  days: number;
  time: string;
  weights: Scores;
  reminders: string[];
};

/** `limit: 0` heißt: beliebig oft. */
export type Invite = { code: string; until: string; used: number; limit: number };

export type Group = {
  id: string;
  name: string;
  initials: string;
  members: string[];
  admins: string[];
  round: number;
  phase: Phase;
  /** Wohin es nach der Pause zurückgeht. */
  pausedFrom?: Phase;
  /** Die Abgabe endet heute. */
  lastDay: boolean;
  /** Wessen Los im Topf ist. */
  lots: string[];
  myLot: Lot | null;
  ticketsLeft: number;
  /** Frist verpasst und lieber ohne eigenen Vorschlag dabei. */
  sittingOut: boolean;
  /** Fertige Festmahle dieser Runde. */
  done: Feast[];
  drawn: (Lot & { by: string }) | null;
  date: Date;
  yes: string[];
  no: string[];
  /** Ein Veto gegen das ausgeloste Restaurant: läuft noch, angenommen (Ersatz nötig) oder abgelehnt. */
  veto: { by: string; state: 'open' | 'accepted' | 'rejected'; support: string[]; against: string[] } | null;
  /** Wer zuletzt abgesagt hat. Bis zur nächsten Auslosung steht das auf der Karte. */
  cancelled: { by: string; restaurantId: string } | null;
  /** Wer beim laufenden Festmahl am Tisch sitzt. */
  attending: string[];
  guests: string[];
  rated: string[];
  myRating: Rating | null;
  photos: TablePhoto[];
  rounds: Round[];
  rules: Rules;
  invites: Invite[];
  oldInvites: Invite[];
};

export type Condition = 'ok' | 'loading' | 'error' | 'offline';

export type Demo = {
  signedIn: boolean;
  profile: { name: string; city: string; color: number; hasPhoto: boolean; email: string };
  groups: Group[];
  /** `null`: noch in keiner Gruppe. */
  groupId: string | null;
  condition: Condition;
  /** Gespeicherte Restaurants mit Notiz, neueste zuerst. */
  saved: { restaurantId: string; note: string }[];
  /** Von Hand angelegt. */
  ownRestaurants: Restaurant[];
  friends: string[];
  requests: string[];
  unread: number;
  /** Wen Pott als Nächstes zieht. */
  nextDrawn: string;
  testButton: boolean;
};

export const defaultRules: Rules = {
  planned: true, minimum: 4, tickets: 1, days: 7, time: '20:00', weights: [3, 1, 1, 1], reminders: ['2 Tage', '1 Tag', '2 Std.', '1 Std.', '30 Min.'],
};

export const FEAST_DATE = new Date(2026, 11, 18, 19, 30);

const photo = (index: number, by: string): TablePhoto => ({ photo: index, by: person(by) });
export const eveningPhotos = [photo(0, 'Cerell'), photo(1, 'Lucas'), photo(3, 'Bea'), photo(2, 'Lucas'), photo(1, 'Bea')];

export function makeGroup(group: Pick<Group, 'id' | 'name' | 'initials' | 'members'> & Partial<Group>): Group {
  return {
    admins: [ME], round: 1, phase: 'new', lastDay: false, lots: [], myLot: null, ticketsLeft: 1, sittingOut: false, done: [], drawn: null, date: FEAST_DATE, yes: [], no: [],
    veto: null, cancelled: null, attending: [], guests: [], rated: [], myRating: null, photos: [], rounds: [], rules: defaultRules, invites: [], oldInvites: [], ...group,
  };
}

const connoisseure = makeGroup({
  id: 'dc', name: 'Die Connoisseure', initials: 'DC', members: ['Cerell', 'Bea', 'Lucas', ME, 'Peer', 'Sophie', 'Daniel'], admins: ['Cerell', ME],
  round: 4, phase: 'collecting', lots: ['Cerell', 'Bea', 'Lucas', 'Peer'], ticketsLeft: 2, rounds: finishedRounds, rules: { ...defaultRules, tickets: 2 },
  invites: [{ code: 'K7M2 Q9XA', until: '22. Dez.', used: 4, limit: 10 }], oldInvites: [{ code: 'P3TR 8WNE', until: '1. Dez.', used: 2, limit: 10 }],
});

const otherGroups = [
  makeGroup({
    id: 'ml', name: 'Mittagstisch Linden', initials: 'ML', members: ['Jana', ME, 'Karl', 'Ida'], round: 2, phase: 'drawn', lots: ['Karl', 'Ida'],
    done: [{ ...markthalle, id: 'krone', restaurantId: 'krone', by: ME, round: 2, date: '2. Dez.', fullDate: 'Mi., 2. Dez. 2026', score: 4.1 }],
    drawn: { ...othersLots.Jana, by: 'Jana' }, yes: ['Jana', ME, 'Karl', 'Ida'],
  }),
  makeGroup({
    id: 'fs', name: 'Familie Sommer', initials: 'FS', members: ['Hanne', 'Rolf', ME, 'Nele'], admins: ['Hanne'], phase: 'running',
    drawn: { restaurantId: 'loewen', plea: 'Papa will Schnitzel.', by: 'Rolf' }, attending: ['Hanne', 'Rolf', ME, 'Nele'], rated: ['Hanne', 'Rolf'], photos: [photo(2, 'Hanne'), photo(0, 'Rolf')],
  }),
];

export const initialDemo: Demo = {
  signedIn: false,
  profile: { name: ME, city: 'Hannover', color: 6, hasPhoto: false, email: 'tom@beispiel.de' },
  groups: [connoisseure, ...otherGroups],
  groupId: null,
  condition: 'ok',
  saved: [
    { restaurantId: 'muehle', note: 'Hat Peer erzählt, Schnitzel riesig' },
    { restaurantId: 'clichy', note: 'Mit Bea zum Geburtstag?' },
    { restaurantId: 'gallo', note: '' },
    { restaurantId: 'titus', note: 'Mittags testen' },
    { restaurantId: 'jante', note: 'Unbedingt das Menü' },
  ],
  ownRestaurants: [],
  friends: ['Bea', 'Lucas', 'Mo'],
  requests: ['Nele'],
  unread: 2,
  nextDrawn: ME,
  testButton: true,
};

export const useDemo = create<Demo>(() => initialDemo);
export const setDemo = useDemo.setState;

/** Die Gruppe, in der man gerade ist. Screens dahinter gibt es nur, wenn eine gewählt ist. */
const currentGroup = (state: Demo) => state.groups.find((group) => group.id === state.groupId) ?? state.groups[0];
export const useGroup = () => useDemo(currentGroup);
export const getGroup = () => currentGroup(useDemo.getState());
export const isAdmin = (group: Group) => group.admins.includes(ME);

export function updateGroup(patch: Partial<Group>) {
  setDemo((state) => ({ groups: state.groups.map((group) => (group.id === currentGroup(state).id ? { ...group, ...patch } : group)) }));
}

export function findRestaurant(id: string, own = useDemo.getState().ownRestaurants): Restaurant {
  return own.find((restaurant) => restaurant.id === id) ?? restaurants.find((restaurant) => restaurant.id === id) ?? restaurants[0];
}

/* ---------- Merkliste ---------- */

export const isSaved = (state: Demo, restaurantId: string) => state.saved.some((entry) => entry.restaurantId === restaurantId);
export const save = (restaurantId: string, note = '') =>
  setDemo((state) => ({ saved: [{ restaurantId, note }, ...state.saved.filter((entry) => entry.restaurantId !== restaurantId)] }));
export const unsave = (restaurantId: string) => setDemo((state) => ({ saved: state.saved.filter((entry) => entry.restaurantId !== restaurantId) }));
export const setNote = (restaurantId: string, note: string) =>
  setDemo((state) => ({ saved: state.saved.map((entry) => (entry.restaurantId === restaurantId ? { ...entry, note } : entry)) }));

/** Legt ein Restaurant von Hand an und gibt seine Kennung zurück. */
export function addRestaurant({ name, street, city }: Pick<Restaurant, 'name' | 'street' | 'city'>) {
  const id = `own-${useDemo.getState().ownRestaurants.length + 1}`;
  const restaurant: Restaurant = { id, name, street, area: '', city, byHand: true, turn: 20, x: 160, y: 480 };
  setDemo((state) => ({ ownRestaurants: [...state.ownRestaurants, restaurant] }));
  return id;
}

/* ---------- Ablauf einer Runde ---------- */

/** Wer schon ausgelost wurde, wirft in dieser Runde kein Los mehr ein. */
export const waitingFor = (group: Group) => group.members.filter((name) => !group.lots.includes(name) && !group.done.some((feast) => feast.by === name));

export const dropMyLot = (lot: Lot) => updateGroup({ myLot: lot, lots: getGroup().lots.includes(ME) ? getGroup().lots : [...getGroup().lots, ME] });
export const closePot = () => updateGroup({ phase: 'closed', lastDay: false });
export const setFeastDate = (date: Date) => {
  // Drei haben schnell geantwortet, der Rest überlegt noch.
  const others = getGroup().members.filter((name) => name !== ME);
  updateGroup({ phase: 'voting', date, yes: others.slice(0, 3), no: others.slice(4, 5) });
};
export const answerDate = (coming: boolean) => {
  const { yes, no } = getGroup();
  updateGroup({
    yes: coming ? [...yes.filter((name) => name !== ME), ME] : yes.filter((name) => name !== ME),
    no: coming ? no.filter((name) => name !== ME) : [...no.filter((name) => name !== ME), ME],
  });
};
export const readyToDraw = () => updateGroup({ phase: 'ready' });

/** Pott zieht. Wer in den Testeinstellungen steht, ist dran, sonst die nächste Person mit Los. */
export function drawLot() {
  const group = getGroup();
  const { nextDrawn } = useDemo.getState();
  const inPot = group.lots.filter((name) => name !== ME || group.myLot);
  const by = inPot.includes(nextDrawn) ? nextDrawn : inPot.includes('Lucas') ? 'Lucas' : (inPot[0] ?? 'Lucas');
  const lot = by === ME && group.myLot ? group.myLot : othersLots[by];
  return { ...lot, by };
}
export const finishDraw = (drawn: Group['drawn']) =>
  updateGroup({ phase: 'drawn', drawn, veto: null, cancelled: null, lots: getGroup().lots.filter((name) => name !== drawn?.by) });
export const bookTable = (date: Date) => updateGroup({ phase: 'booked', date });

/** Abgesagt: Das Los kommt zurück in den Topf, es wird noch einmal gezogen. */
export const putBack = () => {
  const { drawn, lots } = getGroup();
  if (drawn) updateGroup({ phase: 'ready', drawn: null, veto: null, cancelled: drawn, lots: [...lots, drawn.by] });
};

export const vetoNeeds = (group: Group) => Math.floor(group.members.length / 2) + 1;

export const openVeto = (by: string) => {
  const others = getGroup().members.filter((name) => name !== by && name !== ME && name !== getGroup().drawn?.by);
  updateGroup({ veto: { by, state: 'open', support: [by, ...others.slice(0, 2)], against: others.slice(2, 3) } });
};
export const closeVeto = (state: 'accepted' | 'rejected') => {
  const { veto } = getGroup();
  if (veto) updateGroup({ veto: { ...veto, state } });
};
export const voteVeto = (support: boolean) => {
  const { veto } = getGroup();
  if (!veto) return;
  updateGroup({ veto: { ...veto, support: support ? [...veto.support, ME] : veto.support, against: support ? veto.against : [...veto.against, ME] } });
  closeVeto(support ? 'accepted' : 'rejected');
};
/** Neues Restaurant statt des abgelehnten, dieselbe Person bleibt dran. */
export const replaceDrawn = (lot: Lot) => {
  const { drawn } = getGroup();
  if (drawn) updateGroup({ phase: 'drawn', drawn: { ...drawn, ...lot }, veto: null });
};

export const startFeast = (attending: string[], guests: string[]) => updateGroup({ phase: 'running', attending, guests, rated: [], myRating: null, photos: [] });
export const rateFeast = (myRating: Rating) => {
  const { rated, photos } = getGroup();
  updateGroup({ myRating, rated: rated.includes(ME) ? rated : [...rated, ME], photos: [...photos.filter((item) => item.by.name !== ME), ...myRating.photos.map((index) => photo(index, ME))] });
};

/** Alle Bewertungen des laufenden Festmahls, die schon da sind. */
export function currentReviews(group: Group) {
  const mine = group.myRating ? [{ ...myReview, ...group.myRating }] : [];
  return group.rated.flatMap((name) => (name === ME ? mine : reviews.filter((review) => review.by === name)));
}

export const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

export function finishFeast() {
  const group = getGroup();
  if (!group.drawn) return;
  const current = currentReviews(group);
  const day = (options: Intl.DateTimeFormatOptions) => group.date.toLocaleDateString('de-DE', options);
  const best = current.find((review) => review.by !== ME);
  const feast: Feast = {
    id: `${group.id}-${group.round}-${group.done.length + 1}`,
    restaurantId: group.drawn.restaurantId,
    by: group.drawn.by,
    round: group.round,
    no: group.done.length + 1,
    date: day({ day: 'numeric', month: 'short' }),
    fullDate: day({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    score: average(current.map((review) => totalScore(review.scores))),
    photo: group.photos[0]?.photo ?? 1,
    quote: best && { text: best.comment, by: best.by },
  };
  const done = [...group.done, feast];
  updateGroup({ done, drawn: null, phase: group.lots.length > 0 ? 'closed' : 'finished', yes: [], no: [] });
  return feast;
}

export const startRound = () => {
  const { round, phase } = getGroup();
  updateGroup({ round: phase === 'finished' ? round + 1 : round, phase: 'collecting', lastDay: false, lots: [], myLot: null, ticketsLeft: getGroup().rules.tickets, sittingOut: false, done: [], drawn: null });
};
export const pauseRound = () => updateGroup({ pausedFrom: getGroup().phase, phase: 'paused' });
export const resumeRound = () => updateGroup({ phase: getGroup().pausedFrom ?? 'collecting' });
export const sitOut = () => updateGroup({ sittingOut: true });
/** Statt der Kamera kommt der nächste Platzhalter dazu. */
export const addPhoto = () => {
  const { photos } = getGroup();
  updateGroup({ photos: [...photos, photo(photos.length, ME)] });
};

/** Verlässt die aktuelle Gruppe und landet in der nächsten. */
export const leaveGroup = () =>
  setDemo((state) => {
    const groups = state.groups.filter((group) => group.id !== state.groupId);
    return { groups, groupId: groups[0]?.id ?? null };
  });
