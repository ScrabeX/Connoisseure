import { create } from 'zustand';

import type { TablePhoto } from '@/components/photo';
import { firstStyle, possibleStyle, type Story } from '@/feast/story';
import { defaultWeights, feast, finishedRounds, firstReactions, FORMER, initialsOf, inventReview, lindenRound, ME, othersLots, person, restaurants, reviews, totalScore, type Feast, type Reactions, type Restaurant, type Review, type Round, type Scores } from './data';
import { addDays, dayMonth, withoutWeekday, withTime } from './dates';
import { formatCode, relativeTime } from '@/lib/format';
import type { Topic } from '@/settings/topics';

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
  /** Eigenes Bild statt der Anfangsbuchstaben. */
  picture?: number;
  members: string[];
  admins: string[];
  founder: string;
  /** Wie viele nicht mehr dabei sind, aber mit ihren Bewertungen in der Historie stehen. */
  former: number;
  round: number;
  phase: Phase;
  /** Wohin es nach der Pause zurückgeht. */
  pausedFrom?: Phase;
  /** `null`: bis jemand fortsetzt. */
  pausedUntil: Date | null;
  /** Dann ist der Topf zu. */
  deadline: Date;
  /** Welcher Moment im Prototyp gerade ist. Daraus zählt die Frist herunter. */
  now: Date;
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
  /** Bis dahin sagen alle zu oder ab. */
  answerBy: Date;
  /** Wer den Termin geändert hat und wann er vorher war. Dann antworten alle noch mal. */
  moved: { by: string; from: Date } | null;
  yes: string[];
  no: string[];
  /** Ein Veto gegen das ausgeloste Restaurant: läuft noch, angenommen (Ersatz nötig) oder abgelehnt. */
  veto: { by: string; state: 'open' | 'accepted' | 'rejected'; support: string[]; against: string[] } | null;
  /** Wer zuletzt abgesagt hat. Bis zur nächsten Auslosung steht das auf der Karte. */
  cancelled: { by: string; restaurantId: string; /** Sonst hat die Person selbst abgesagt. */ noTable?: boolean } | null;
  /** Wer beim laufenden Festmahl am Tisch sitzt. */
  attending: string[];
  guests: string[];
  rated: string[];
  myRating: Rating | null;
  photos: TablePhoto[];
  /** Eigene Fotos, die erst nach einem Festmahl dazukamen, unter seiner Kennung. */
  laterPhotos: Record<string, TablePhoto[]>;
  rounds: Round[];
  rules: Rules;
  invites: Invite[];
  /** Hier ist `until` der Tag, an dem sie zu Ende ging. */
  oldInvites: (Invite & { revoked?: boolean })[];
};

/** Eine geteilte Karte im Feed der Freunde. */
export type Post = { id: string; by: string; /** „Festmahl mit 6 Leuten · vor 2 Tagen“ */ occasion: string; story: Story; /** Sieht nur man selbst. */ hidden?: boolean };

/** Ein Essen außerhalb der Gruppen. */
export type SpecialFeast = { id: string; restaurantId: string; date: Date; rating: Rating; forFriends: boolean };

export type Brand = 'Apple' | 'Google';

export type Condition = 'ok' | 'loading' | 'error' | 'offline';

/** Was aufs Handy kommt. Themen, die hier fehlen, sind so, wie sie von Anfang an sind. */
export type Push = { on: boolean; /** Erlaubt das Handy überhaupt Nachrichten? */ allowed: boolean; topics: Partial<Record<Topic, boolean>>; groups: Record<string, { muted?: boolean; topics?: Partial<Record<Topic, boolean>> }> };

export type Demo = {
  signedIn: boolean;
  profile: { name: string; city: string; email: string; picture?: number; /** Womit man sich anmeldet. Ohne Angabe kommt der Code per E-Mail. */ via?: Brand };
  /** Name und Regeln, solange eine neue Gruppe entsteht. */
  newGroup: { name: string; picture?: number; rules: Rules };
  push: Push;
  groups: Group[];
  /** `null`: noch in keiner Gruppe. */
  groupId: string | null;
  condition: Condition;
  /** Gespeicherte Restaurants mit Notiz, neueste zuerst. */
  saved: { restaurantId: string; note: string }[];
  /** Von Hand angelegt. */
  ownRestaurants: Restaurant[];
  friends: string[];
  /** Wer mit einem befreundet sein will. */
  requests: string[];
  /** Wen man selbst gefragt hat. */
  asked: string[];
  /** Mit ihnen sieht man im Feed nichts mehr voneinander. */
  blocked: string[];
  /** Eigene Karten im Feed, neueste zuerst. */
  shared: Post[];
  /** Likes und Kommentare, je Beitrag. */
  reactions: Record<string, Reactions | undefined>;
  specials: SpecialFeast[];
  /** Angefangene Bewertungen, je Restaurant und bei Festmahlen auch je Gruppe. */
  drafts: Record<string, Rating | undefined>;
  /** Ungelesene Nachrichten im Postfach. */
  unread: string[];
  /** Wen Pott als Nächstes zieht. */
  nextDrawn: string;
  testButton: boolean;
};

export const defaultRules: Rules = {
  planned: true, minimum: 4, tickets: 1, days: 7, time: '20:00', weights: defaultWeights, reminders: ['2 Tage', '1 Tag', '2 Std.', '1 Std.', '30 Min.'],
};

export const FEAST_DATE = new Date(2026, 11, 18, 19, 30);
const DEADLINE = new Date(2026, 10, 15, 20, 0);

export const photo = (index: number, by: string): TablePhoto => ({ photo: index, by: person(by) });
/** Was die anderen beim laufenden Festmahl schon fotografiert haben. */
export const eveningPhotos = [photo(5, 'Cerell'), photo(6, 'Bea'), photo(7, 'Lucas')];

const HOUR = 60 * 60 * 1000;
/** Der Moment so viele Stunden vor `date`. */
export const before = (date: Date, hours: number) => new Date(date.getTime() - hours * HOUR);
export const isLastDay = ({ deadline, now }: Group) => deadline.getTime() - now.getTime() < 24 * HOUR;

export function makeGroup(group: Pick<Group, 'id' | 'name' | 'initials' | 'members'> & Partial<Group>): Group {
  return {
    admins: [ME], founder: group.members[0], former: 0, round: 1, phase: 'new', pausedUntil: new Date(2027, 0, 6), deadline: DEADLINE, now: before(DEADLINE, 62.5497), lots: [], myLot: null, ticketsLeft: 1, sittingOut: false,
    done: [], drawn: null, date: FEAST_DATE, answerBy: new Date(2026, 11, 17, 20, 0), moved: null, yes: [], no: [], veto: null, cancelled: null, attending: [], guests: [], rated: [], myRating: null, photos: [], laterPhotos: {}, rounds: [], rules: defaultRules, invites: [], oldInvites: [], ...group,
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
    done: [feast('krone', ME, 2, 1, '2. Dez.', 'Mi', 4.1, 1, { text: 'Die Ravioli waren hauchdünn.', by: 'Ida' })], rounds: [lindenRound],
    drawn: { ...othersLots.Jana, by: 'Jana' }, yes: ['Jana', ME, 'Karl', 'Ida'],
  }),
  makeGroup({
    id: 'fs', name: 'Familie Sommer', initials: 'FS', members: ['Hanne', 'Rolf', ME, 'Nele'], admins: ['Hanne'], phase: 'running',
    lots: ['Hanne', ME, 'Nele'], myLot: { restaurantId: 'gallo', plea: 'Papa zahlt. Also Italiener.' },
    drawn: { ...othersLots.Rolf, by: 'Rolf' }, attending: ['Hanne', 'Rolf', ME, 'Nele'], rated: ['Hanne', 'Rolf'], photos: [photo(2, 'Hanne'), photo(0, 'Rolf')],
  }),
];

export const initialDemo: Demo = {
  signedIn: false,
  profile: { name: ME, city: 'Hannover', email: 'tom@beispiel.de' },
  newGroup: { name: '', rules: defaultRules },
  push: { on: true, allowed: true, topics: { potClosed: false }, groups: { ml: { muted: true } } },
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
  requests: ['Daniel'],
  asked: [],
  blocked: [],
  shared: [],
  reactions: firstReactions,
  specials: [],
  drafts: {},
  unread: ['drawn', 'plates', 'deadline', 'request'],
  nextDrawn: ME,
  testButton: true,
};

export const useDemo = create<Demo>(() => initialDemo);
export const setDemo = useDemo.setState;

/** Hält Screens am Leben, die auch ohne Gruppe gehen, zum Beispiel ein Restaurant aus der Merkliste. */
const noGroup = makeGroup({ id: '', name: '', initials: '', members: [ME] });
/** Die Gruppe, in der man gerade ist. */
const currentGroup = (state: Demo) => state.groups.find((group) => group.id === state.groupId) ?? state.groups[0] ?? noGroup;
export const useGroup = () => useDemo(currentGroup);
export const getGroup = () => currentGroup(useDemo.getState());
export const isAdmin = (group: Group) => group.admins.includes(ME);

export function updateGroup(patch: Partial<Group>) {
  setDemo((state) => ({ groups: state.groups.map((group) => (group.id === currentGroup(state).id ? { ...group, ...patch } : group)) }));
}

export function findRestaurant(id: string, own = useDemo.getState().ownRestaurants): Restaurant {
  return own.find((restaurant) => restaurant.id === id) ?? restaurants.find((restaurant) => restaurant.id === id) ?? restaurants[0];
}

/* ---------- Konto ---------- */

/** Ein ganz neues Konto: noch ohne Gruppe, Freunde und Merkliste. */
export const startFresh = (profile: Demo['profile']) =>
  setDemo({ signedIn: true, profile, groups: [], groupId: null, friends: [], requests: [], asked: [], blocked: [], saved: [], shared: [], reactions: {}, specials: [], drafts: {}, unread: [], push: { ...initialDemo.push, groups: {} } });
/** Alles auf Anfang, nur der Test-Knopf bleibt, wie er ist. */
export const signOut = () => setDemo(({ testButton }) => ({ ...initialDemo, testButton }));

/** Wo es ohne einen keinen Admin mehr gäbe. */
export const onlyAdminIn = ({ groups }: Demo) => groups.filter(({ admins }) => admins.length === 1 && admins[0] === ME);

/* ---------- Gruppen ---------- */

export const MAX_GROUPS = 20;
export const MAX_MEMBERS = 50;
export const isFull = ({ members }: Group) => members.length >= MAX_MEMBERS;

/** Heute, für alles rund um Einladungen. */
const TODAY = new Date(2026, 11, 15);
export const untilIn = (days: number) => dayMonth(addDays(TODAY, days));

export const changeNewGroup = (patch: Partial<Demo['newGroup']>) => setDemo(({ newGroup }) => ({ newGroup: { ...newGroup, ...patch } }));
/** Gründet die Gruppe aus den Angaben in `newGroup` und wechselt hinein. */
export const createGroup = () =>
  setDemo(({ newGroup, groups }) => {
    const { name, picture, rules } = newGroup;
    const id = `own-${Date.now()}`;
    const group = makeGroup({ id, name: name.trim(), picture, initials: initialsOf(name), members: [ME], rules, invites: [{ code: 'K7M2 Q9XA', until: untilIn(7), used: 0, limit: 0 }] });
    return { groups: [...groups, group], groupId: id, newGroup: initialDemo.newGroup };
  });

const club = makeGroup({ id: 'kn', name: 'Kochclub Nordstadt', initials: 'KN', members: ['Mo', 'Jana', 'Nele', 'Rolf'], admins: ['Mo'], phase: 'collecting', lots: ['Mo', 'Nele'] });
/** Wohin eine Einladung führt: zu den Connoisseuren, und wer dort schon ist, kommt in den Kochclub. */
export const invitedTo = ({ groups }: Demo) => (groups.some(({ id }) => id === connoisseure.id) ? club : connoisseure);
export const joinGroup = () =>
  setDemo((state) => {
    const group = invitedTo(state);
    const others = group.members.filter((name) => name !== ME);
    return { groups: [...state.groups.filter(({ id }) => id !== group.id), { ...group, members: [...others, ME], admins: group.admins.filter((name) => name !== ME) }], groupId: group.id };
  });

/* ---------- Gruppe verwalten ---------- */

const without = (names: string[], name: string) => names.filter((other) => other !== name);

// Ohne Zeichen, die man verwechselt.
const letters = 'ABCDEFGHJKLMNPQRSTUVWXY23456789';
/** Gibt den Code der neuen Einladung zurück. */
export const addInvite = (days: number, limit: number) => {
  const code = formatCode(Array.from({ length: 8 }, () => letters[Math.floor(Math.random() * letters.length)]).join(''));
  updateGroup({ invites: [{ code, until: untilIn(days), used: 0, limit }, ...getGroup().invites] });
  return code;
};
export const revokeInvite = (code: string) => {
  const { invites, oldInvites } = getGroup();
  const revoked = invites.filter((invite) => invite.code === code).map((invite) => ({ ...invite, until: untilIn(0), revoked: true }));
  updateGroup({ invites: invites.filter((invite) => invite.code !== code), oldInvites: [...revoked, ...oldInvites] });
};

export const makeAdmin = (name: string) => updateGroup({ admins: [...getGroup().admins, name] });
export const removeAdmin = (name: string) => updateGroup({ admins: without(getGroup().admins, name) });

/** In allem, was bleibt, steht statt des Namens „Ehemaliges Mitglied“. */
const forget = <Data>(data: Data, name: string): Data => JSON.parse(JSON.stringify(data).replaceAll(`"${name}"`, `"${FORMER}"`));
/** Das Los geht mit, die Bewertungen bleiben. Wer gerade ausgelost ist, macht den Topf wieder frei. */
export const removeMember = (name: string) => {
  const group = getGroup();
  const { members, admins, former, lots, yes, no, attending, rated, drawn, done, rounds } = group;
  const phase = group.phase === 'paused' ? group.pausedFrom : group.phase;
  const drawAgain = drawn?.by === name && (phase === 'drawn' || phase === 'booked' || phase === 'today');
  const next: Group = {
    ...group, members: without(members, name), admins: without(admins, name), former: former + 1, lots: without(lots, name), yes: without(yes, name), no: without(no, name),
    attending: rated.includes(name) ? attending : without(attending, name), done: forget(done, name), rounds: forget(rounds, name),
    ...(drawAgain && { phase: 'ready', drawn: null, veto: null }),
  };
  // Vielleicht war es das letzte Los.
  updateGroup({ ...next, ...(next.lots.length === 0 && (drawAgain || isSealed(phase)) && goOn(next)) });
  // Oder die letzte fehlende Bewertung.
  if (phase === 'running') endWhenAllRated();
};

/** Neue Regeln gelten sofort, auch für die laufende Runde. */
export const changeRules = (patch: Partial<Rules>) => {
  const group = getGroup();
  const { rules, phase, deadline, ticketsLeft } = group;
  const next = { ...rules, ...patch };
  const [hour, minute] = next.time.split(':');
  const moved = phase === 'collecting' && (next.days !== rules.days || next.time !== rules.time);
  updateGroup({
    rules: next,
    ticketsLeft: Math.max(0, ticketsLeft + next.tickets - rules.tickets),
    ...(moved && { deadline: withTime(addDays(deadline, next.days - rules.days), hour, minute) }),
    // Spontane Runden brauchen keinen Termin, geplante schon.
    ...(next.planned !== rules.planned && isSealed(phase) && goOn({ ...group, rules: next })),
  });
};

/* ---------- Merkliste ---------- */

export const isSaved = (state: Demo, restaurantId: string) => state.saved.some((entry) => entry.restaurantId === restaurantId);
export const save = (restaurantId: string, note = '') =>
  setDemo((state) => ({ saved: [{ restaurantId, note }, ...state.saved.filter((entry) => entry.restaurantId !== restaurantId)] }));
export const unsave = (restaurantId: string) => setDemo((state) => ({ saved: state.saved.filter((entry) => entry.restaurantId !== restaurantId) }));
export const setNote = (restaurantId: string, note: string) =>
  setDemo((state) => ({ saved: state.saved.map((entry) => (entry.restaurantId === restaurantId ? { ...entry, note } : entry)) }));

/** Treffer für einen Namen, eigene Restaurants zuerst. */
export function useSearch(query: string) {
  const own = useDemo((state) => state.ownRestaurants);
  const text = query.trim().toLowerCase();
  return text ? [...own, ...restaurants].filter(({ name }) => name.toLowerCase().includes(text)).slice(0, 5) : [];
}

/** Legt ein Restaurant von Hand an und gibt seine Kennung zurück. */
export function addRestaurant({ name, street, city }: Pick<Restaurant, 'name' | 'street' | 'city'>) {
  const id = `own-${Date.now()}`;
  const restaurant: Restaurant = { id, name, street, area: '', city, byHand: true, luck: 20 };
  setDemo((state) => ({ ownRestaurants: [...state.ownRestaurants, restaurant] }));
  return id;
}

/* ---------- Freunde ---------- */

export const acceptFriend = (name: string) => setDemo((state) => ({ friends: [name, ...state.friends], requests: without(state.requests, name), unread: without(state.unread, 'request') }));
export const declineFriend = (name: string) => setDemo((state) => ({ requests: without(state.requests, name), unread: without(state.unread, 'request') }));
export const endFriendship = (name: string) => setDemo((state) => ({ friends: without(state.friends, name) }));
export const askFriend = (name: string) => setDemo((state) => ({ asked: [...without(state.asked, name), name] }));
/** Beendet auch die Freundschaft. Freigeben macht einen nicht wieder zu Freunden. */
export const blockPerson = (name: string) => setDemo(({ friends, blocked }) => ({ friends: without(friends, name), blocked: [...blocked, name] }));
export const unblockPerson = (name: string) => setDemo(({ blocked }) => ({ blocked: without(blocked, name) }));

/** Neue Karten kommen nach oben, geänderte bleiben, wo sie sind. */
export const sharePost = (post: Post) =>
  setDemo(({ shared }) => ({ shared: shared.some(({ id }) => id === post.id) ? shared.map((other) => (other.id === post.id ? post : other)) : [post, ...shared] }));
/** Nimmt eine Karte aus dem Feed der Freunde, samt Likes und Kommentaren. Ein Sonderfestmahl bleibt im eigenen Feed stehen. */
export const unsharePost = (id: string) => {
  const special = useDemo.getState().specials.find((other) => other.id === id);
  if (special) saveSpecial({ ...special, forFriends: false });
  setDemo(({ shared, reactions }) => ({ ...(!special && { shared: shared.filter((post) => post.id !== id) }), reactions: { ...reactions, [id]: undefined } }));
};

/**
 * Sichert ein Sonderfestmahl. Im eigenen Feed steht es gleich, für Freunde erst mit `forFriends`. Ohne `card` bleibt die Karte, wie sie
 * war, eine neue sieht aus wie die zuletzt geteilte Bewertung.
 */
export function saveSpecial(special: SpecialFeast, card?: Pick<Story, 'content' | 'design' | 'color' | 'photo'>) {
  const { shared, specials } = useDemo.getState();
  const { scores, comment, photos } = special.rating;
  const old = shared.find(({ id }) => id === special.id)?.story;
  // Hat man sich gegen ein Foto entschieden, bleibt es dabei, auch wenn man später etwas ändert.
  const hadPhotos = !!specials.find(({ id }) => id === special.id)?.rating.photos.length;
  const keep = old && hadPhotos && (old.photo === undefined || photos.includes(old.photo));
  const { photo } = card ?? (keep ? old : { photo: photos[0] });
  const withPhoto = photo !== undefined;
  const look = card ?? old ?? shared.find((post) => post.story.content === 'rating')?.story ?? firstStyle(withPhoto);
  setDemo((state) => ({ specials: [special, ...state.specials.filter(({ id }) => id !== special.id)] }));
  sharePost({
    id: special.id,
    by: ME,
    occasion: `Sonderfestmahl · ${relativeTime(special.date.toISOString())}`,
    hidden: !special.forFriends,
    story: { content: (card ?? old)?.content ?? 'rating', ...possibleStyle(look, withPhoto), restaurant: findRestaurant(special.restaurantId), scores, text: comment, photo },
  });
}
export const removeSpecial = (id: string) => {
  setDemo((state) => ({ specials: state.specials.filter((special) => special.id !== id) }));
  unsharePost(id);
};

/* ---------- Likes und Kommentare ---------- */

const none: Reactions = { likes: [], comments: [] };
/** Was am Beitrag hängt, ohne die Leute, die man blockiert hat. */
export function reactionsTo({ reactions, blocked }: Demo, postId: string): Reactions {
  const { likes, comments } = reactions[postId] ?? none;
  return { likes: likes.filter((name) => !blocked.includes(name)), comments: comments.filter(({ by }) => !blocked.includes(by)) };
}
const react = (postId: string, change: (now: Reactions) => Partial<Reactions>) =>
  setDemo(({ reactions }) => {
    const now = reactions[postId] ?? none;
    return { reactions: { ...reactions, [postId]: { ...now, ...change(now) } } };
  });
export const toggleLike = (postId: string) => react(postId, ({ likes }) => ({ likes: likes.includes(ME) ? without(likes, ME) : [ME, ...likes] }));
export const addComment = (postId: string, text: string) => react(postId, ({ comments }) => ({ comments: [...comments, { id: Date.now(), by: ME, when: 'gerade eben', text }] }));
export const removeComment = (postId: string, id: number) => react(postId, ({ comments }) => ({ comments: comments.filter((comment) => comment.id !== id) }));

/* ---------- Ablauf einer Runde ---------- */

/** Der Topf ist zu, aber noch niemand ausgelost. */
export const isSealed = (phase?: Phase) => phase === 'closed' || phase === 'voting' || phase === 'ready';

/** Was kommt, wenn gerade niemand dran ist: der nächste Termin, in spontanen Runden gleich die Auslosung. Ist der Topf leer, ist die Runde durch. */
function goOn({ lots, done, round, rounds, rules }: Group): Partial<Group> {
  if (lots.length > 0) return { phase: rules.planned ? 'closed' : 'ready' };
  if (done.length > 0) return { phase: 'finished', done: [], rounds: [finishedRound(round, done), ...rounds] };
  return { phase: 'collecting' };
}

/** Wer schon ausgelost wurde, wirft in dieser Runde kein Los mehr ein. */
export const waitingFor = (group: Group) => group.members.filter((name) => !group.lots.includes(name) && !group.done.some((feast) => feast.by === name));

/** Solange gesammelt wird, ist Ändern frei. Danach kostet es ein Goldenes Ticket. */
export const dropMyLot = (lot: Lot) => {
  const { phase, lots, ticketsLeft } = getGroup();
  updateGroup({ myLot: lot, lots: lots.includes(ME) ? lots : [...lots, ME], ticketsLeft: phase === 'collecting' ? ticketsLeft : ticketsLeft - 1 });
};
export const removeLot = (name: string) => updateGroup({ lots: getGroup().lots.filter((other) => other !== name), ...(name === ME && { myLot: null }) });
export const closePot = () => updateGroup(goOn(getGroup()));
export const setFeastDate = (date: Date, answerBy: Date) => {
  // Drei haben schnell geantwortet, der Rest überlegt noch.
  const others = getGroup().members.filter((name) => name !== ME);
  updateGroup({ phase: 'voting', date, answerBy, moved: null, yes: others.slice(0, 3), no: others.slice(4, 5) });
};
/** Zu einem neuen Termin antworten alle noch mal, nur wer ihn ändert, hat schon zugesagt. Eine neue Frist allein lässt die Antworten stehen. */
export const changeFeastDate = (date: Date, answerBy: Date, by = ME) => {
  const { date: from } = getGroup();
  updateGroup({ answerBy, ...(date.getTime() !== from.getTime() && { date, moved: { by, from }, yes: [by], no: [] }) });
};
export const answerDate = (coming: boolean) => {
  const { yes, no } = getGroup();
  updateGroup({
    yes: coming ? [...yes.filter((name) => name !== ME), ME] : yes.filter((name) => name !== ME),
    no: coming ? no.filter((name) => name !== ME) : [...no.filter((name) => name !== ME), ME],
  });
};
export const readyToDraw = () => updateGroup({ phase: 'ready' });

/** Wessen Los gezogen werden kann: Wer am Termin nicht kann oder eben abgesagt hat, wartet. */
export function inPlay({ lots, yes, rules, cancelled }: Group) {
  const names = lots.filter((name) => (!rules.planned || yes.includes(name)) && name !== cancelled?.by);
  return names.length > 0 ? names : lots;
}

/** Pott zieht. Wer im Testmenü steht, ist dran, sonst die nächste Person mit Los. */
export function drawLot() {
  const group = getGroup();
  const { nextDrawn } = useDemo.getState();
  const names = inPlay(group);
  const by = names.includes(nextDrawn) ? nextDrawn : (names.find((name) => name !== ME) ?? ME);
  const lot = by === ME && group.myLot ? group.myLot : othersLots[by];
  return { ...lot, by };
}
export const finishDraw = (drawn: Group['drawn']) =>
  updateGroup({ phase: 'drawn', drawn, veto: null, cancelled: null, lots: getGroup().lots.filter((name) => name !== drawn?.by) });
export const bookTable = (date: Date) => updateGroup({ phase: 'booked', date });

/** Abgesagt: Das Los kommt zurück in den Topf, es wird noch einmal gezogen. */
export const putBack = (noTable = false) => {
  const { drawn, lots } = getGroup();
  if (drawn) updateGroup({ phase: 'ready', drawn: null, veto: null, cancelled: { ...drawn, noTable }, lots: [...lots, drawn.by] });
};

export const vetoNeeds = (group: Group) => Math.floor(group.members.length / 2) + 1;

/** Die anderen stimmen gleich ab, bis genau eine Stimme fehlt. */
export const openVeto = (by: string) => {
  const group = getGroup();
  const others = group.members.filter((name) => name !== by && name !== ME && name !== group.drawn?.by);
  const inFavour = vetoNeeds(group) - 2;
  updateGroup({ veto: { by, state: 'open', support: [by, ...others.slice(0, inFavour)], against: others.slice(inFavour, inFavour + 1) } });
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
  if (drawn) updateGroup({ phase: 'drawn', drawn: { ...drawn, ...lot }, veto: null, ...(drawn.by === ME && { myLot: lot }) });
};

export const startFeast = (attending: string[], guests: string[]) => updateGroup({ phase: 'running', attending, guests, rated: [], myRating: null, photos: [] });
/** Haben alle bewertet, endet das Festmahl von selbst. Dann kommt es fertig zurück. */
function endWhenAllRated() {
  const { attending, rated } = getGroup();
  if (rated.length > 0 && attending.every((name) => rated.includes(name))) return finishFeast();
}
/** Andere bewerten und laden je ein Foto hoch. */
export const othersRate = (names: string[]) => {
  const { rated, photos, members } = getGroup();
  // Ab fünf, damit die ersten eigenen Fotos andere Teller zeigen.
  updateGroup({ rated: [...rated, ...names], photos: [...names.map((name) => photo(5 + members.indexOf(name), name)), ...photos] });
  return endWhenAllRated();
};
export const rateFeast = (myRating: Rating) => {
  // Während man selbst schreibt, sind drei andere schon fertig.
  if (getGroup().rated.length === 0) othersRate(getGroup().attending.filter((name) => name !== ME).slice(0, 3));
  updateGroup({ myRating, rated: [...getGroup().rated, ME] });
  return endWhenAllRated();
};

/** Alle Bewertungen des laufenden Festmahls, die schon da sind. Die der Gäste kommen, sobald alle anderen fertig sind. */
export function currentReviews({ drawn, done, rated, attending, guests, myRating }: Group): Review[] {
  if (!drawn) return [];
  const { id, luck } = findRestaurant(drawn.restaurantId);
  const people = [...attending, ...guests];
  const reviewBy = (name: string) =>
    (id === 'broyhan' && reviews.find((review) => review.by === name)) || inventReview(name, 4.1 + luck / 90, people.indexOf(name) + done.length + Math.abs(luck));
  const mine = myRating && { by: ME, scores: myRating.scores, comment: myRating.comment };
  return [
    ...rated.flatMap((name) => (name === ME ? (mine ?? []) : reviewBy(name))),
    ...(attending.every((name) => rated.includes(name)) ? guests.map((name) => ({ ...reviewBy(name), guest: true })) : []),
  ];
}

export const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
/** Der Schnitt je Name, höchster zuerst. */
export const averages = (entries: { name: string; score: number }[]) =>
  [...new Set(entries.map(({ name }) => name))]
    .map((name) => ({ name, score: average(entries.filter((entry) => entry.name === name).map(({ score }) => score)) }))
    .sort((a, b) => b.score - a.score);

/** Das laufende Festmahl in der Form, in der es später in der Runde steht. */
export function currentFeast(group: Group): Feast | undefined {
  const { drawn, date, photos, done, round, id } = group;
  if (!drawn) return;
  const given = currentReviews(group);
  const day = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('de-DE', options);
  const best = given.find((review) => review.by !== ME);
  return {
    id: `${id}-${round}-${done.length + 1}`,
    restaurantId: drawn.restaurantId,
    by: drawn.by,
    round,
    no: done.length + 1,
    date: day({ day: 'numeric', month: 'short' }),
    fullDate: day({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    score: average(given.map((review) => totalScore(review.scores, group.rules.weights))),
    photo: photos[0]?.photo ?? 1,
    quote: best && { text: best.comment, by: best.by },
    reviews: given,
    weights: group.rules.weights,
    photos,
    attending: group.attending,
    plea: drawn.plea,
  };
}

/** Eine Runde, deren Topf leer ist: beste Festmahle zuerst, dazu die Auszeichnungen. */
function finishedRound(no: number, feasts: Feast[]): Round {
  const scores = feasts.flatMap(({ reviews: given = [], weights }) => given.filter((review) => !review.guest).map((review) => ({ name: review.by, score: totalScore(review.scores, weights) })));
  const pictures = feasts.flatMap((feast) => feast.photos ?? []).map((picture) => picture.by.name);
  const [most] = [...new Set(pictures)].map((name) => ({ name, count: pictures.filter((other) => other === name).length })).sort((a, b) => b.count - a.count);
  const [first, last] = [feasts[0], feasts[feasts.length - 1]];
  const until = withoutWeekday(last.fullDate);
  return {
    no,
    dates: feasts.length === 1 ? until : `${first.date} bis ${until}`,
    feasts: [...feasts].sort((a, b) => b.score - a.score),
    strictest: averages(scores).at(-1) ?? { name: 'Keine Noten', score: 0 },
    photos: most ?? { name: 'Keine Fotos', count: 0 },
  };
}

/** Schließt das laufende Festmahl ab. War es das letzte Los, ist auch die Runde durch. */
export function finishFeast() {
  const group = getGroup();
  const feast = currentFeast(group);
  if (!feast) return;
  const next: Group = { ...group, drawn: null, yes: [], no: [], done: [...group.done, feast], date: addDays(group.date, 14), answerBy: addDays(group.answerBy, 14) };
  updateGroup({ ...next, ...goOn(next) });
  return feast;
}

/** Nummer der Runde, die als Nächstes startet. */
export const nextRound = ({ round, phase }: Group) => (phase === 'finished' ? round + 1 : round);
/** Die nächste Runde beginnt am 27. Dezember wie im Design, später dann zwei Tage nach dem letzten Festmahl. */
const nextStart = ({ date, rules }: Group) => {
  const [hour, minute] = rules.time.split(':');
  return withTime(new Date(Math.max(new Date(2026, 11, 27).getTime(), addDays(date, -12).getTime())), hour, minute);
};
/** Wann der Topf dann zugeht, wenn niemand etwas anderes einstellt. */
export const nextDeadline = (group: Group) => addDays(nextStart(group), group.rules.days);
export const startRound = (deadline: Date) => {
  const group = getGroup();
  updateGroup({
    round: nextRound(group), phase: 'collecting', deadline, now: nextStart(group), lots: [], myLot: null, ticketsLeft: group.rules.tickets, sittingOut: false, done: [], drawn: null, cancelled: null,
    date: withTime(addDays(deadline, 5), '19', '30'), answerBy: withTime(addDays(deadline, 4), '20', '00'),
  });
};
export const pauseRound = (pausedUntil: Date | null) => updateGroup({ pausedFrom: getGroup().phase, phase: 'paused', pausedUntil });
export const resumeRound = () => updateGroup({ phase: getGroup().pausedFrom ?? 'collecting' });
export const sitOut = () => updateGroup({ sittingOut: true });
export const MAX_PHOTOS = 6;
export const ownPhotos = (photos: TablePhoto[]) => photos.filter(({ by }) => by.name === ME).map((item) => item.photo);
/** Statt der Kamera kommt im Prototyp der erste Platzhalter, den man noch nicht hat. */
export function nextPhoto(own: number[]) {
  let next = 0;
  while (own.includes(next)) next++;
  return next;
}
/** Die eigenen Fotos vom laufenden Festmahl, neueste zuerst. Alle am Tisch sehen sie gleich, nicht erst mit der Bewertung. */
export const setOwnPhotos = (own: number[]) => updateGroup({ photos: [...own.map((index) => photo(index, ME)), ...getGroup().photos.filter(({ by }) => by.name !== ME)] });
/** Noch ein eigenes Foto, beim laufenden Festmahl oder mit `id` zu einem früheren. */
export const addPhoto = (index: number, id = 'current') => {
  const { photos, laterPhotos } = getGroup();
  if (id === 'current') return setOwnPhotos([index, ...ownPhotos(photos)]);
  updateGroup({ laterPhotos: { ...laterPhotos, [id]: [photo(index, ME), ...(laterPhotos[id] ?? [])] } });
};

/** Verlässt die aktuelle Gruppe und landet in der nächsten. */
export const leaveGroup = () =>
  setDemo((state) => {
    const groups = state.groups.filter((group) => group.id !== state.groupId);
    return { groups, groupId: groups[0]?.id ?? null };
  });
