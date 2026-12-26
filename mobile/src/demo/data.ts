import type { Person } from '@/components/avatar';
import type { TablePhoto } from '@/components/photo';

// Erfundene Beispieldaten für den Prototyp, wie sie im Design stehen. Nichts davon kommt aus der Datenbank.

export const ME = 'Tom';

const avatarColor: Record<string, number> = { Daniel: 1, Bea: 2, Peer: 3, Lucas: 4, Sophie: 5, Tom: 6, Cerell: 7, Jana: 8, Mo: 5, Nele: 5, Ida: 2, Karl: 3, Hanne: 4, Rolf: 1 };
export const person = (name: string): Person => ({ name, color: avatarColor[name] ?? 8 });

/** Seit wann die Mitglieder dabei sind, für die Mitgliederliste. */
export const memberSince: Record<string, string> = { Tom: 'Feb. 2026', Lucas: 'Feb. 2026', Bea: 'Feb. 2026', Daniel: 'März 2026', Sophie: 'Apr. 2026', Peer: 'Mai 2026' };

export const people = (names: string[]) => names.map(person);
/** Wer am längsten dabei ist, übernimmt, wenn der letzte Admin geht. Allein in der Gruppe ist es niemand. */
export const heirOf = (members: string[]) => members.find((name) => name !== ME);

/** „Die Connoisseure“ wird zu „DC“, „Stammtisch“ zu „ST“. */
export function initialsOf(name: string) {
  const [first, second] = name.trim().split(/\s+/);
  return (second ? first[0] + second[0] : first.slice(0, 2)).toUpperCase() || '?';
}

/** „Du“ statt des eigenen Namens. */
export const called = (name: string) => (name === ME ? 'Du' : name);
/** So heißen alle, die nicht mehr in der Gruppe sind, in deren Geschichte. */
export const FORMER = 'Ehemaliges Mitglied';
export const byWhom = (name: string) => (name === ME ? 'von dir' : name === FORMER ? 'von einem ehemaligen Mitglied' : `von ${name}`);
/** „Lucas’“, „Beas“ */
export const possessive = (name: string) => (/[sßxz]$/.test(name) ? `${name}’` : `${name}s`);
/** „Bea, Lucas und Peer“ */
export const listNames = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`);
/** „Gefällt Bea“, „Gefällt dir und Mo“, „Gefällt Bea und 3 weiteren“ */
export function likedBy(names: string[]) {
  const shown = names.map((name) => (name === ME ? 'dir' : name));
  return `Gefällt ${shown.length > 2 ? `${shown[0]} und ${shown.length - 1} weiteren` : listNames(shown)}`;
}
/** „Bea und Lucas fehlen“, „Du fehlst“ */
export const whoIsMissing = (names: string[]) => `${listNames(names.map(called))} ${names.length > 1 ? 'fehlen' : names[0] === ME ? 'fehlst' : 'fehlt'}`;
/** „4 von 5 haben bewertet“, „Alle 5 haben bewertet“ */
export const howManyRated = (rated: number, attending: number) => `${rated === attending ? 'Alle' : `${rated} von`} ${attending} ${rated === 1 ? 'hat' : 'haben'} bewertet`;

export type Restaurant = {
  id: string;
  name: string;
  street: string;
  area: string;
  city: string;
  hours?: string;
  /** Von Hand angelegt: ohne Telefon, Website und Öffnungszeiten. */
  byHand?: boolean;
  /** Wie erfundene Bewertungen ausfallen, von -45 (geht so) bis 45 (großartig). */
  luck: number;
  /** Lage auf dem Stadtplan, in Metern ab der Nordwestecke. Von Hand angelegte haben keine. */
  x?: number;
  y?: number;
};

const place = (id: string, name: string, street: string, area: string, x: number, y: number, more: Partial<Restaurant> = {}): Restaurant =>
  ({ id, name, street, area, city: 'Hannover', hours: 'Di.–So. ab 17:30', luck: (x % 90) - 45, x, y, ...more });

export const restaurants = [
  place('broyhan', 'Broyhan Haus', 'Kramerstraße 24', 'Altstadt', 5390, 8042, { hours: 'Täglich 11:30–23:00', luck: 6 }),
  place('jante', 'Jante', 'Marienstraße 116', 'Südstadt', 7205, 8215, { hours: 'Mi.–Sa. ab 18:30', luck: -9 }),
  place('clichy', 'Clichy', 'Weißekreuzplatz 2', 'Oststadt', 6172, 6976, { hours: 'Di.–Sa. ab 18:00', luck: -24 }),
  place('muehle', 'Zur Alten Mühle', 'Limmerstraße 12', 'Linden', 3848, 7987, { byHand: true, luck: 14 }),
  place('gallo', 'Gallo Nero', 'Pasteurallee 12', 'Groß-Buchholz', 10297, 4148, { luck: 38 }),
  place('titus', 'Titus', 'Wiesenstraße 98', 'Südstadt', 6136, 9580, { luck: -9 }),
  place('titus-bistro', 'Titus Bistro', 'Lister Meile 40', 'List', 6142, 6713),
  place('markthalle', 'Markthalle · Pastabar', 'Karmarschstraße 49', 'Mitte', 5524, 8204),
  place('saigon', 'Saigon Kitchen', 'Lange Laube 18', 'Mitte', 5058, 7492),
  place('gino', 'Da Gino', 'Voßstraße 51', 'List', 6071, 5901),
  place('ramen', 'Ramen Kaiser', 'Jakobistraße 9', 'List', 6367, 6129),
  place('hanoi', 'Hanoi Deli', 'Stephanusstraße 4', 'Linden', 4073, 8455),
  place('weinloft', 'Weinloft', 'Goethestraße 22', 'Mitte', 4946, 7767),
  place('loewen', 'Zum Löwen', 'Knochenhauerstraße 7', 'Altstadt', 5365, 7810),
  place('shiso', 'Shiso', 'Königstraße 12', 'Mitte', 6432, 7591),
  place('marktwirtschaft', 'Marktwirtschaft', 'Am Markte 3', 'Altstadt', 5407, 8075),
  place('pier', 'Pier 51', 'Rudolf-von-Bennigsen-Ufer 51', 'Maschsee', 6179, 10006),
  place('bodega', 'Bodega', 'Wedekindplatz 5', 'Oststadt', 6455, 6506),
  place('bavarium', 'Bavarium', 'Windmühlenstraße 3', 'Mitte', 5732, 7963),
  place('osteria', 'Osteria Due', 'Podbielskistraße 118', 'List', 7666, 5260),
  place('krone', 'Gasthaus Krone', 'Fössestraße 60', 'Linden', 3484, 8255),
  place('hiller', 'Hiller', 'Blumenstraße 3', 'Mitte', 6394, 7893),
  place('brauhaus', 'Brauhaus Ernst August', 'Schmiedestraße 13', 'Altstadt', 5400, 7889),
  place('brotzeit', 'Brotzeit', 'Zöllnerstraße 8', 'Altstadt', 1372, 1396, { city: 'Celle' }),
  place('baron', 'Burger Barón', 'Engelbosteler Damm 41', 'Nordstadt', 4757, 6543),
  place('pho', 'Pho Sớm', 'Limmerstraße 58', 'Linden', 3489, 7784),
  place('trattoria', 'Trattoria Linden', 'Limmerstraße 71', 'Linden', 3354, 7749),
  place('taverne', 'Taverne Elia', 'Deisterstraße 20', 'Linden', 4382, 8626),
  place('lotte', 'Lotte & Ludwig', 'Weserstraße 14', 'Neukölln', 1336, 1601, { city: 'Berlin', luck: 22 }),
];

/** Straße ohne Hausnummer und Stadt */
export const whereIs = ({ street, area, city }: Restaurant) => [street.replace(/ \d+\w?$/, '') || area, city].filter(Boolean);

/** „broyhanhaus.de“ */
export const website = ({ name }: Restaurant) => `${name.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.de`;

export type Feast = {
  id: string;
  restaurantId: string;
  by: string;
  round: number;
  no: number;
  /** „12. Nov.“ */
  date: string;
  /** „Do., 12. Nov. 2026“ */
  fullDate: string;
  score: number;
  photo: number;
  quote?: { text: string; by: string };
  /** Nur bei Festmahlen, die im Prototyp selbst zu Ende gingen. Für ältere entstehen sie in history.ts. */
  reviews?: Review[];
  /** Wie die Gruppe damals gewichtet hat. */
  weights?: Scores;
  photos?: TablePhoto[];
  /** Wer dabei war, ohne Gäste. */
  attending?: string[];
  plea?: string;
};

export const feast = (restaurantId: string, by: string, round: number, no: number, date: string, weekday: string, score: number, photo: number, quote?: Feast['quote']): Feast =>
  ({ id: `${restaurantId}-${round}`, restaurantId, by, round, no, date, fullDate: `${weekday}., ${date} ${date.endsWith('Jan.') ? 2027 : 2026}`, score, photo, quote });

/** Die ersten Festmahle der laufenden Runde. */
export const markthalle = feast('markthalle', 'Bea', 4, 1, '12. Nov.', 'Do', 4.3, 1, { text: 'Die Ravioli waren hauchdünn.', by: 'Sophie' });
export const saigon = feast('saigon', 'Cerell', 4, 2, '29. Nov.', 'So', 3.9, 0, { text: 'Die Sommerrollen allein waren den Abend wert.', by: 'Lucas' });
export const gino = feast('gino', 'Lucas', 3, 7, '8. Nov.', 'So', 4.1, 3, { text: 'Beste Trüffelpasta der Stadt, Service etwas langsam.', by: 'Peer' });

export type Round = {
  no: number;
  /** „31. Jul. bis 30. Okt. 2026“ */
  dates: string;
  longDates?: string;
  /** Beste zuerst. */
  feasts: Feast[];
  strictest: { name: string; score: number };
  photos: { name: string; count: number };
};

/** Eine ganze vierte Runde, für den Stand nach dem letzten Festmahl. */
export const fourthRound: Round = {
  no: 4,
  dates: '12. Nov. bis 15. Jan. 2027',
  longDates: '12. November bis 15. Januar 2027',
  feasts: [
    feast('jante', 'Bea', 4, 1, '12. Nov.', 'Do', 4.6, 3, { text: 'Kleine Karte, großes Kino.', by: 'Lucas' }),
    feast('broyhan', ME, 4, 4, '11. Dez.', 'Fr', 4.4, 0, { text: 'Die Ente! Wie bei Oma, nur knuspriger.', by: 'Lucas' }),
    feast('ramen', 'Daniel', 4, 7, '15. Jan.', 'Fr', 4.2, 1, { text: 'Brühe zum Reinlegen.', by: 'Peer' }),
    feast('hanoi', 'Peer', 4, 5, '18. Dez.', 'Fr', 4.1, 0, { text: 'Die Pho hat die Kälte vertrieben.', by: 'Bea' }),
    feast('weinloft', 'Sophie', 4, 6, '8. Jan.', 'Fr', 4.0, 4, { text: 'Kerzen, Käse, keine Eile.', by: 'Cerell' }),
    feast('saigon', 'Cerell', 4, 2, '29. Nov.', 'So', 3.9, 0, { text: 'Die Sommerrollen allein waren den Abend wert.', by: 'Lucas' }),
    feast('baron', 'Lucas', 4, 3, '4. Dez.', 'Fr', 2.9, 5, { text: 'Die Pommes haben den Abend gerettet.', by: 'Sophie' }),
  ],
  strictest: { name: 'Peer', score: 3.2 },
  photos: { name: 'Lucas', count: 12 },
};

export const finishedRounds: Round[] = [
  {
    no: 3,
    dates: '31. Jul. bis 30. Okt. 2026',
    longDates: '31. Juli bis 30. Oktober 2026',
    feasts: [
      feast('clichy', 'Cerell', 3, 4, '11. Sep.', 'Fr', 4.7, 3),
      feast('loewen', 'Bea', 3, 7, '23. Okt.', 'Fr', 4.4, 0),
      feast('shiso', ME, 3, 1, '31. Jul.', 'Fr', 4.2, 2),
      feast('marktwirtschaft', 'Sophie', 3, 3, '28. Aug.', 'Fr', 4.0, 1),
      feast('pier', 'Daniel', 3, 5, '25. Sep.', 'Fr', 3.9, 0),
      feast('bodega', 'Lucas', 3, 2, '14. Aug.', 'Fr', 3.8, 3),
      feast('bavarium', 'Peer', 3, 6, '9. Okt.', 'Fr', 3.2, 2),
    ],
    strictest: { name: 'Peer', score: 3.4 },
    photos: { name: 'Bea', count: 11 },
  },
  {
    no: 2,
    dates: '2. Mai bis 24. Jul. 2026',
    longDates: '2. Mai bis 24. Juli 2026',
    feasts: [
      feast('osteria', 'Bea', 2, 3, '5. Jun.', 'Fr', 4.5, 2),
      feast('gallo', 'Lucas', 2, 1, '8. Mai', 'Fr', 4.4, 1),
      feast('pho', ME, 2, 5, '3. Jul.', 'Fr', 4.2, 0),
      feast('weinloft', 'Cerell', 2, 2, '22. Mai', 'Fr', 4.1, 3),
      feast('brauhaus', 'Daniel', 2, 6, '17. Jul.', 'Fr', 3.8, 2),
      feast('taverne', 'Peer', 2, 4, '19. Jun.', 'Fr', 3.6, 1),
    ],
    strictest: { name: 'Peer', score: 3.5 },
    photos: { name: 'Lucas', count: 9 },
  },
  {
    no: 1,
    dates: '7. Feb. bis 25. Apr. 2026',
    longDates: '7. Februar bis 25. April 2026',
    feasts: [
      feast('krone', 'Lucas', 1, 2, '21. Feb.', 'Sa', 4.4, 1),
      feast('hiller', 'Cerell', 1, 3, '7. Mär.', 'Sa', 4.1, 0),
      feast('titus-bistro', 'Bea', 1, 5, '25. Apr.', 'Sa', 4.0, 3),
      feast('hanoi', ME, 1, 1, '7. Feb.', 'Sa', 3.8, 2),
      feast('baron', 'Daniel', 1, 4, '28. Mär.', 'Sa', 3.2, 0),
    ],
    strictest: { name: 'Daniel', score: 3.3 },
    photos: { name: 'Tom', count: 8 },
  },
];

/** Die erste Runde im Mittagstisch Linden. */
export const lindenRound: Round = {
  no: 1,
  dates: '2. Sep. bis 14. Okt. 2026',
  longDates: '2. September bis 14. Oktober 2026',
  feasts: [
    feast('taverne', 'Ida', 1, 2, '16. Sep.', 'Mi', 4.5, 1),
    feast('markthalle', ME, 1, 4, '14. Okt.', 'Mi', 4.3, 0),
    feast('bodega', 'Jana', 1, 3, '30. Sep.', 'Mi', 4.0, 3),
    feast('brauhaus', 'Karl', 1, 1, '2. Sep.', 'Mi', 3.8, 2),
  ],
  strictest: { name: 'Karl', score: 3.7 },
  photos: { name: 'Ida', count: 7 },
};

export const categories = ['Essen', 'Service', 'Ambiente', 'Preis-Leistung'] as const;
/** Essen, Service, Ambiente, Preis-Leistung */
export type Scores = [number, number, number, number];
/** Essen zählt dreifach, solange eine Gruppe nichts anderes einstellt. */
export const defaultWeights: Scores = [3, 1, 1, 1];
/** Gewichtete Note. Was noch keine Sterne hat, zählt nicht mit. */
export function totalScore(scores: Scores, weights = defaultWeights) {
  let sum = 0;
  let total = 0;
  scores.forEach((score, i) => {
    const weight = score === 0 ? 0 : weights[i];
    sum += score * weight;
    total += weight;
  });
  return sum / (total || 1);
}

export type Review = { by: string; guest?: boolean; scores: Scores; comment: string };

const usualScores: Record<string, number> = { Peer: 3.6, Rolf: 3.7, Karl: 3.9, Tom: 4, Daniel: 4.1, Lucas: 4.2, Jana: 4.2, Cerell: 4.3, Sophie: 4.4, Hanne: 4.5, Bea: 4.6 };
/** Welche Note jemand im Schnitt vergibt. */
export const usualScore = (name: string) => usualScores[name] ?? 4.2;

/** Was die anderen beim Festmahl im Broyhan Haus vergeben. */
export const reviews: Review[] = [
  { by: 'Lucas', scores: [5, 4.5, 4.5, 5], comment: 'Die Ente! Wie bei Oma, nur knuspriger.' },
  { by: 'Bea', scores: [5, 4, 4, 4.5], comment: 'Endlich mal wieder deftig.' },
  { by: 'Cerell', scores: [4.5, 4, 2.5, 4], comment: 'Stube zu laut, Essen top.' },
  { by: 'Peer', scores: [4.5, 4, 4, 4.5], comment: 'Solide. Der Rotkohl war besser als die Ente.' },
  { by: 'Sophie', scores: [4.5, 4.5, 4, 4], comment: 'Wir bleiben beim nächsten Mal bis zum Nachtisch.' },
  {
    by: 'Daniel',
    scores: [4.5, 3.5, 4, 4],
    comment: 'Bier frisch, Knödel groß. Die Ente kam etwas später als der Rest, dafür gab es eine Extraportion Rotkohl aufs Haus. Beim nächsten Mal nehme ich den Tisch am Kachelofen: Da ist es ruhiger, und man sieht alles, was aus der Küche kommt.',
  },
  { by: 'Jana', guest: true, scores: [4, 4, 4.5, 4.5], comment: 'Danke fürs Mitnehmen!' },
];

export const myReview: Review = { by: ME, scores: [4.5, 4.5, 4, 4.5], comment: 'Die Ente war knusprig, die Soße ein Gedicht. Komme wieder.' };

const oldComments = ['Gern wieder, dann mit mehr Hunger.', 'Der Service war auf Zack.', 'Ein bisschen laut, aber gemütlich.', 'Die Nachspeise hat alles gerettet.', 'Fair für das, was auf den Teller kam.', 'Das Brot allein war die Reise wert.', 'Beim nächsten Mal nehme ich, was am Nebentisch stand.'];

/** Erfindet eine Bewertung rund um die Note der Gruppe. Strenge Leute bleiben darunter. */
export function inventReview(by: string, score: number, seed: number): Review {
  const half = (value: number) => Math.min(5, Math.max(0.5, Math.round(value * 2) / 2));
  const around = score + usualScore(by) - 4.2;
  return { by, scores: [half(around), half(around - 0.2), half(around + (seed % 2 ? 0.4 : -0.4)), half(around)], comment: oldComments[seed % oldComments.length] };
}

/** Was die anderen in den Topf geworfen haben. */
export const othersLots: Record<string, { restaurantId: string; plea: string }> = {
  Lucas: { restaurantId: 'broyhan', plea: 'Die Ente ist knusprig, die Soße dunkel und die Stube voll. Hannover wie früher.' },
  Bea: { restaurantId: 'markthalle', plea: 'Frische Pasta, direkt vor unseren Augen gemacht.' },
  Cerell: { restaurantId: 'saigon', plea: 'Sommerrollen zum Selberrollen. Da wird keiner still sitzen.' },
  Peer: { restaurantId: 'hanoi', plea: 'Die Pho kocht seit gestern. Mehr muss man nicht wissen.' },
  Sophie: { restaurantId: 'weinloft', plea: 'Winter, Kerzen, Käse. Bitte.' },
  Daniel: { restaurantId: 'ramen', plea: 'Brühe, die zwölf Stunden zieht. Und wir ziehen mit.' },
  Mo: { restaurantId: 'shiso', plea: 'Sushi vom Band war gestern. Hier schneidet noch einer selbst.' },
  Jana: { restaurantId: 'trattoria', plea: 'Mittags stehen sie bis auf die Straße. Abends haben wir Platz.' },
  Ida: { restaurantId: 'taverne', plea: 'Der Wirt singt, wenn man ihn lässt.' },
  Karl: { restaurantId: 'brauhaus', plea: 'Haxe, Kruste, fertig.' },
  Hanne: { restaurantId: 'krone', plea: 'Da haben wir uns verlobt.' },
  Rolf: { restaurantId: 'loewen', plea: 'Papa will Schnitzel.' },
  Nele: { restaurantId: 'pho', plea: 'Einmal ohne Schnitzel, bitte.' },
};

export type Comment = { id: number; by: string; /** „vor 1 Std.“ */ when: string; text: string };
/** Was Freunde zu einem Beitrag im Feed sagen. Man selbst steht bei den Likes vorn, der neueste Kommentar hinten. */
export type Reactions = { likes: string[]; comments: Comment[] };

const talk = (...comments: [by: string, when: string, text: string][]): Comment[] => comments.map(([by, when, text], id) => ({ id, by, when, text }));

/** Likes und Kommentare am Anfang, je Beitrag. */
export const firstReactions: Record<string, Reactions> = {
  'Mo-clichy': {
    likes: ['Bea', 'Jana', 'Karl', 'Sophie'],
    comments: talk(['Jana', 'vor 1 Std.', 'Und der Nachtisch?'], ['Mo', 'vor 1 Std.', 'Allein dafür würde ich wiederkommen.'], ['Bea', 'vor 20 Min.', 'Nur 3,6? Ich fand jeden Gang ein Gedicht.']),
  },
  'Bea-titus': { likes: ['Lucas', 'Mo'], comments: talk(['Lucas', 'gestern', 'Da muss ich auch mal hin.']) },
  'Lucas-broyhan': { likes: ['Bea'], comments: [] },
  'Mo-lotte': { likes: ['Bea', 'Karl'], comments: talk(['Bea', 'vor 5 Tagen', 'Wann fahren wir?'], [ME, 'vor 4 Tagen', 'Im März? Ich schau nach Zügen.'], ['Mo', 'vor 4 Tagen', 'Abgemacht, ich reserviere.']) },
  'Bea-hiller': { likes: [ME, 'Lucas'], comments: [] },
};
