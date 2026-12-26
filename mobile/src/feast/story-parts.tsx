import { Image } from 'expo-image';
import { createContext, use, type ReactNode } from 'react';
import { Text, View, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Defs, G, Image as SvgImage, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';

import { Col, Row } from '@/components/layout';
import { StarRow } from '@/components/stars';
import { categories, type Scores } from '@/demo/data';
import { foodPhoto } from '@/demo/photos';
import { formatScore } from '@/lib/format';
import { keepPair, nameSize, type StoryColor, widthOf } from './story';

// Bausteine der Karten zum Teilen. Alle Maße gelten für eine 270 breite Karte, `ScaledStory` macht sie so groß, wie sie sein soll.

export const STORY_WIDTH = 270;
export const INK = '#231A1D';

/** `strong` ist die Farbe selbst mit `onStrong` darauf, `deep` dieselbe als Schrift auf Weiß, `bright` als Schrift auf dem Foto. */
type Accent = { strong: string; onStrong: string; deep: string; bright: string };
/** Eine ganze Fläche in der Farbe: `text`, `mark` für Note und Sterne, `title` für „Mein Plädoyer“. */
type Ground = { ground: string; text: string; mark: string; title: string };
type Palette = Accent & Ground;

export const palettes: Record<StoryColor, Palette> = {
  copper: { strong: '#B8502F', onStrong: '#FFFFFF', deep: '#B8502F', bright: '#F2A98B', ground: '#B8502F', text: '#FFFFFF', mark: '#F8E9CC', title: '#FFFFFF' },
  green: { strong: '#1F4D3A', onStrong: '#FFFFFF', deep: '#1F4D3A', bright: '#A6DABF', ground: '#143628', text: '#FFFFFF', mark: '#F2A98B', title: '#F2A98B' },
  cream: { strong: '#F8E9CC', onStrong: INK, deep: INK, bright: '#F8E9CC', ground: '#F8E9CC', text: INK, mark: '#B8502F', title: '#8C3A20' },
  dark: { strong: INK, onStrong: '#FFFFFF', deep: INK, bright: '#FFFFFF', ground: '#141012', text: '#FFFFFF', mark: '#F2A98B', title: '#F2A98B' },
  white: { strong: '#FFFFFF', onStrong: INK, deep: INK, bright: '#FFFFFF', ground: '#FFFFFF', text: INK, mark: INK, title: INK },
  peach: { strong: '#F2C4AF', onStrong: INK, deep: INK, bright: '#F2C4AF', ground: '#F2C4AF', text: INK, mark: '#8C3A20', title: '#8C3A20' },
  mint: { strong: '#CFE2D6', onStrong: INK, deep: INK, bright: '#CFE2D6', ground: '#CFE2D6', text: INK, mark: '#1F4D3A', title: '#1F4D3A' },
};

/** Farben der Schrift dort, wo ein Baustein gerade steht. `line` sind feine Linien und leere Balken. */
type Ink = { ink: string; accent: string; line: string };

type Card = Ink & {
  /** Bild für eine Story (9:16), sonst eine Karte im Feed. */
  story: boolean;
  height: number;
  /** Nur das eigene Plädoyer, ohne Note. */
  plea: boolean;
  /** Die vier Kategorien statt des Kommentars. */
  detail: boolean;
  restaurant: string;
  /** Stadt und Viertel, nur im Feed. */
  place?: string;
  score: number;
  scores: Scores;
  text: string;
  photo?: number;
  color: StoryColor;
  palette: Palette;
};

export const CardContext = createContext<Card | null>(null);

export function useCard() {
  const card = use(CardContext);
  if (!card) throw new Error('Baustein ohne Karte');
  return card;
}

/** Ab hier gelten andere Farben, zum Beispiel auf einem weißen Zettel. */
export function On({ children, ...ink }: Partial<Ink> & { children: ReactNode }) {
  return <CardContext value={{ ...useCard(), ...ink }}>{children}</CardContext>;
}

/** Alles, was auf Papier steht. */
export function OnPaper({ children }: { children: ReactNode }) {
  return <On ink={INK} accent={useCard().palette.deep} line="#E6E0DB">{children}</On>;
}

type Face = 'Bricolage-Title' | 'Bricolage-Number' | 'Bricolage-Poster' | 'Bricolage-Huge' | 'Inter-Medium' | 'Inter-SemiBold' | 'Fraunces-Italic' | 'DMMono-Regular' | 'DMMono-Medium';

/** Schrift auf einer Karte. Sie gehört zum Bild, deshalb wächst sie nicht mit der Systemschrift. */
export function Type({ face, size, line, color, style, ...props }: TextProps & { face: Face; size: number; line: number; color?: string; style?: TextStyle }) {
  const { ink } = useCard();
  return <Text allowFontScaling={false} textBreakStrategy="simple" {...props} style={[{ fontFamily: face, fontSize: size, lineHeight: line, color: color ?? ink, includeFontPadding: false }, style]} />;
}

/** Das iPhone schneidet ab, was aus dem Rahmen eines Textes ragt. Diese Luft macht den Rahmen größer und verschiebt nichts. */
export const air = (x: number, y = 0): TextStyle => ({ paddingHorizontal: x, marginHorizontal: -x, paddingVertical: y, marginVertical: -y });

/** Große Ziffern, enger als ihre eigene Zeile. Ränder machen sie `height` hoch, in einem Kasten mit fester Höhe schneidet das iPhone sie unten ab. */
export function Digits({ size, height, color, face = 'Bricolage-Title', spacing = -0.03, children }: { size: number; height: number; color?: string; face?: Face; spacing?: number; children?: string }) {
  const { score, accent } = useCard();
  const line = size * 1.1;
  return <Type face={face} size={size} line={line} color={color ?? accent} style={{ letterSpacing: spacing ? tracking(size, 32, spacing, 0.0005) : undefined, ...air(0.05 * size), marginVertical: (height - line) / 2 }}>{children ?? formatScore(score)}</Type>;
}

/** Das Anführungszeichen, das beim Plädoyer steht, wo sonst die Note ist. Rechts ragt es wie die Ziffern etwas über. */
export function Quote({ size, height, color }: { size: number; height: number; color?: string }) {
  const { accent } = useCard();
  return <Type face="Bricolage-Title" size={size} line={size} color={color ?? accent} style={{ marginBottom: height - size, marginRight: -0.03 * size }}>“</Type>;
}

/** Im Design läuft Bricolage von selbst enger, je größer sie ist. Die App hat feste Schnitte, je für eine Größe (`cut`), den Rest macht der Buchstabenabstand (nachgemessen, Ziffern brauchen weniger als Wörter). */
export const tracking = (size: number, cut: number, spacing: number, step = 0.00073) => (spacing + step * (cut - size)) * size;

export function Name({ max, width, children, style }: { max: number; width: number; children?: string; style?: TextStyle }) {
  const { restaurant } = useCard();
  const title = children ?? restaurant;
  const size = nameSize(title, max, width);
  return <Type face="Bricolage-Title" size={size} line={size * 1.05} style={{ letterSpacing: tracking(size, 32, -0.012), ...style }}>{keepPair(title, (pair) => widthOf(pair) * size < width)}</Type>;
}

export function Place({ style }: { style?: TextStyle }) {
  const { place } = useCard();
  return place ? <Type face="Inter-Medium" size={12} line={16} style={{ opacity: 0.94, ...style }}>{place}</Type> : null;
}

export function Label({ children, color, style }: { children: string; color?: string; style?: TextStyle }) {
  return <Type face="Inter-SemiBold" size={11} line={14} color={color} style={{ letterSpacing: 0.77, textTransform: 'uppercase', ...style }}>{children}</Type>;
}

export const PLEA = 'Mein Plädoyer';
export const RATING = 'Meine Bewertung';

/** „Mein Plädoyer“, sonst nichts. */
export function PleaLabel({ color, style }: { color?: string; style?: TextStyle }) {
  return useCard().plea ? <Label color={color} style={style}>{PLEA}</Label> : null;
}

export function CardStars({ size, gap = 2, color }: { size: number; gap?: number; color?: string }) {
  const { score, accent } = useCard();
  return <StarRow value={score} size={size} gap={gap} color={color ?? accent} />;
}

const textSizes = [[15, 20], [13.5, 18], [12.5, 16]];
/** 0 für kurze Texte, 2 für lange. */
export const textStep = (text: string, middle = 85) => (text.length > 150 ? 2 : text.length > middle ? 1 : 0);

/** Kommentar oder Plädoyer in der Handschrift der App. */
export function Words({ step, line, style }: { step?: number; line?: number; style?: TextStyle }) {
  const { text, detail } = useCard();
  if (detail) return null;
  const [size, height] = textSizes[step ?? textStep(text)];
  return <Type face="Fraunces-Italic" size={size} line={line ?? height} style={{ ...air(3), ...style }}>„{text}“</Type>;
}

/** Die vier Kategorien als Balken. */
export function Bars() {
  const { scores, detail, accent, line } = useCard();
  if (!detail) return null;
  return (
    <Col gap={7} style={{ paddingTop: 4 }}>
      {categories.map((name, i) => (
        <Row key={name} gap={10}>
          <Type face="Inter-Medium" size={12} line={16} style={{ width: 84 }}>{name}</Type>
          <View style={{ flex: 1, height: 6, borderRadius: 6, overflow: 'hidden', backgroundColor: line }}>
            <View style={{ width: `${scores[i] * 20}%`, height: 6, borderRadius: 6, backgroundColor: accent }} />
          </View>
          <Type face="Inter-SemiBold" size={12} line={16} style={{ width: 20, textAlign: 'right' }}>{formatScore(scores[i])}</Type>
        </Row>
      ))}
    </Col>
  );
}

/** Eine Kategorie mit ihrer Note als Zeile. */
export function ScoreLine({ index, style }: { index: number; style?: ViewStyle }) {
  const { scores } = useCard();
  return (
    <Row justify="space-between" style={style}>
      <Type face="Inter-Medium" size={12} line={16}>{categories[index]}</Type>
      <Type face="Bricolage-Number" size={14} line={16} style={{ fontVariant: ['tabular-nums'] }}>{formatScore(scores[index])}</Type>
    </Row>
  );
}

/** Alle vier Kategorien in zwei Spalten. Rechts steht „Preis-Leistung“, sie ist deshalb breiter. */
export function ScoreColumns({ style }: { style: ViewStyle }) {
  if (!useCard().detail) return null;
  return (
    <Row gap={14} align="flex-start">
      <Col flex={5}><ScoreLine index={0} style={style} /><ScoreLine index={2} style={style} /></Col>
      <Col flex={7}><ScoreLine index={1} style={style} /><ScoreLine index={3} style={style} /></Col>
    </Row>
  );
}

/** Für Flächen und Linien auf einem schrägen Zettel: Das iPhone glättet Kanten nur an dem, was selbst gedreht ist. Ohne diese unsichtbare Drehung bekommen sie Treppchen. */
export const smooth: ViewStyle = { transform: [{ rotate: '0.01deg' }] };

/** Hängt am unteren Rand der Karte. */
export const atBottom = { position: 'absolute', left: 0, right: 0, bottom: 0 } as const;
/** So viel bleibt in einer Story oben und unten frei, dort liegen die Knöpfe von Instagram. */
export const FREE = 62;

/** So hoch ist der weiche Auslauf unter dem Foto. Er reicht 1 weiter als das Foto, sonst zeigt das iPhone an dessen Kante eine helle Linie. */
const FADE = 56;

/**
 * Das Foto füllt immer die ganze Breite. Reicht es dann nicht bis unten, läuft es weich in seine eigene, unscharfe Spiegelung aus.
 * `blurred` ist derselbe Ausschnitt unscharf, für Glas darüber.
 */
export function CardPhoto({ blurred = false }: { blurred?: boolean }) {
  const { story, detail, height, photo = 0 } = useCard();
  const { source, soft, ratio, middle } = foodPhoto(photo);
  // Auf welcher Höhe der Teller liegen soll und wie weit nach unten das Foto scharf sein muss.
  const [aim, until] = story ? [140, 330] : detail ? [86, 240] : [112, 280];
  const width = STORY_WIDTH;
  const tall = Math.max(width * ratio, until);
  const wide = tall / ratio;
  const top = Math.min(0, Math.max(aim - middle * tall, until - tall));
  const left = (width - wide) / 2;
  const end = top + tall;
  const place = { position: 'absolute', left, width: wide, height: tall } as const;
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: '#2A2023' }}>
      {end < height && (
        <>
          <Image source={soft} style={[place, { top: end - 1, transform: [{ scaleY: -1 }] }]} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: end - 1, bottom: 0, backgroundColor: 'rgba(0,0,0,0.38)' }} />
        </>
      )}
      <Image source={blurred ? soft : source} style={[place, { top }]} />
      {end < height && (
        <Svg width={width} height={FADE + 1} style={{ position: 'absolute', left: 0, top: end - FADE }}>
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} /><Stop offset="0.98" stopColor="#FFFFFF" stopOpacity={1} /></LinearGradient>
            <Mask id="lower" x={0} y={0} width={width} height={FADE + 1} maskUnits="userSpaceOnUse"><Rect width={width} height={FADE + 1} fill="url(#fade)" /></Mask>
          </Defs>
          <G mask="url(#lower)">
            <SvgImage href={soft} x={left} y={FADE - tall} width={wide} height={tall + 1} preserveAspectRatio="none" />
            <Rect width={width} height={FADE + 1} fill="#000000" fillOpacity={0.38} />
          </G>
        </Svg>
      )}
    </View>
  );
}
