import type { Restaurant, Scores } from '@/demo/data';

// Was auf einer Karte zum Teilen steht und wie sie aussehen kann. Gezeichnet wird sie in story-card.tsx.

/** Note und Kommentar, Note und Kategorien oder nur das eigene Plädoyer. */
export type StoryContent = 'rating' | 'detail' | 'plea';
export type StoryDesign = 'pure' | 'glass' | 'lot' | 'receipt' | 'cinema' | 'band' | 'seal' | 'sticker' | 'words' | 'huge' | 'plate' | 'pott';
export type StoryColor = 'copper' | 'green' | 'cream' | 'dark' | 'white' | 'peach' | 'mint';
export type StoryStyle = { design: StoryDesign; color: StoryColor };

export type Story = StoryStyle & {
  content: StoryContent;
  restaurant: Restaurant;
  scores: Scores;
  weights?: Scores;
  /** Kommentar oder Plädoyer. */
  text: string;
  /** Ein Foto füllt immer die ganze Karte. */
  photo?: number;
  /** Wer es gemacht hat, wenn es nicht das eigene ist. */
  photoBy?: string;
};

type Design = {
  id: StoryDesign;
  name: string;
  /** Genau drei, die erste zuerst. */
  colors: [StoryColor, StoryColor, StoryColor];
  /** So viele Zeichen des Textes passen in eine Story und in den Feed. */
  room: [story: number, feed: number];
};

/** Mit Foto ändert das Design nur den unteren Teil der Karte. */
const photoDesigns: Design[] = [
  { id: 'pure', name: 'Pur', colors: ['dark', 'copper', 'green'], room: [280, 170] },
  { id: 'glass', name: 'Glas', colors: ['copper', 'green', 'dark'], room: [280, 170] },
  { id: 'lot', name: 'Los', colors: ['copper', 'green', 'cream'], room: [252, 153] },
  { id: 'receipt', name: 'Kassenbon', colors: ['white', 'peach', 'mint'], room: [196, 119] },
  { id: 'cinema', name: 'Kino', colors: ['dark', 'copper', 'green'], room: [238, 144] },
  { id: 'band', name: 'Band', colors: ['green', 'copper', 'cream'], room: [280, 170] },
  { id: 'seal', name: 'Siegel', colors: ['copper', 'green', 'cream'], room: [280, 170] },
  { id: 'sticker', name: 'Sticker', colors: ['copper', 'green', 'cream'], room: [280, 170] },
];
const plainDesigns: Design[] = [
  { id: 'words', name: 'Worte', colors: ['copper', 'green', 'cream'], room: [280, 130] },
  { id: 'huge', name: 'Riesig', colors: ['green', 'copper', 'cream'], room: [280, 95] },
  { id: 'plate', name: 'Teller', colors: ['copper', 'green', 'cream'], room: [220, 80] },
  { id: 'pott', name: 'Pott', colors: ['cream', 'peach', 'mint'], room: [210, 85] },
  { id: 'receipt', name: 'Kassenbon', colors: ['copper', 'green', 'cream'], room: [200, 85] },
];

export const designsFor = (withPhoto: boolean) => (withPhoto ? photoDesigns : plainDesigns);
/** Damit fängt eine neue Karte an. */
export const firstStyle = (withPhoto: boolean): StoryStyle => ({ design: withPhoto ? 'lot' : 'words', color: 'copper' });

/** Kommt ein Foto dazu oder fällt es weg, gibt es das alte Design oder seine Farbe vielleicht nicht mehr. Ohne Farbe gilt die erste. */
export function possibleStyle({ design, color }: Pick<StoryStyle, 'design'> & Partial<StoryStyle>, withPhoto: boolean): StoryStyle {
  const found = designsFor(withPhoto).find(({ id }) => id === design);
  if (!found) return firstStyle(withPhoto);
  return { design, color: found.colors.find((option) => option === color) ?? found.colors[0] };
}

/** Ein so langer Name braucht eine Zeile mehr. */
export const isLong = (name: string) => name.length > 22;

/** Kürzt nach dem letzten ganzen Wort. */
export function cut(text: string, room: number) {
  const whole = text.trim();
  if (whole.length <= room) return whole;
  const end = whole.lastIndexOf(' ', room);
  // Mit geschütztem Leerzeichen, sonst stehen die drei Punkte manchmal allein in der letzten Zeile.
  return `${whole.slice(0, end > 0 ? end : room).replace(/[,;:.!?]+$/, '')}\u00A0…`;
}

/** In der letzten Zeile steht kein Wort allein: Die letzten beiden bleiben zusammen, wenn sie in eine Zeile passen. */
export const keepPair = (text: string, fits = (pair: string) => pair.length < 14) => text.replace(/[\S\u00A0]+ [\S\u00A0]+$/, (pair) => (fits(pair) ? pair.replace(' ', '\u00A0') : pair));

/**
 * Der Text, wie er auf die Karte passt. Ein Kommentar darf 500 Zeichen haben, ganz steht er auf der Seite des Festmahls. Ohne Foto
 * ist die Karte im Feed niedriger, da nimmt ein langer Name dem Text Platz weg.
 */
export function shortText({ text, design, restaurant }: Pick<Story, 'text' | 'design' | 'restaurant'>, withPhoto: boolean, story: boolean) {
  const [inStory, inFeed] = designsFor(withPhoto).find(({ id }) => id === design)?.room ?? [0, 0];
  const short = cut(text, story ? inStory : !withPhoto && isLong(restaurant.name) ? inFeed * 0.75 : inFeed);
  // Bei „Worte“ ist die Schrift so groß, dass zwei Wörter oft nicht in eine Zeile passen.
  return design === 'words' ? short : keepPair(short);
}

/** Einzelne Sätze mit ihrem Satzzeichen. „z. B.“ und „4.5“ sind kein Satzende. */
export const sentences = (text: string) => text.split(/(?<=[^\s.]{2}[.!?…]+)\s+/);

/** So breit ist ein Text in der Überschrift etwa, gemessen an der Schriftgröße. Große Buchstaben, m und w brauchen mehr Platz. */
export const widthOf = (text: string) => 0.52 * text.length + 0.1 * text.replace(/[^A-ZÄÖÜmw]/g, '').length;
const widestWord = (text: string) => Math.max(...text.split(/\s+/).map(widthOf));

/** Schriftgröße für einen Namen. Umbrochen wird nur zwischen Wörtern: Sie sinkt, bis das breiteste in `width` passt. */
export const nameSize = (name: string, max: number, width: number) => Math.min(max, width / widestWord(name), Math.max(16, (3.5 * width) / name.length));

/** Schriftgröße, mit der ein Text die Fläche füllt: je länger, desto kleiner. */
export const fillSize = (text: string, width: number, height: number, max: number) =>
  Math.min(max, Math.sqrt((height * width * 0.86) / (0.5 * text.length)), width / widestWord(text));
