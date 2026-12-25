import { Text as RNText, useWindowDimensions, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { MAX_WIDTH, type Color, useTheme } from './theme';

const title = { fontFamily: 'Bricolage-Title' };
const number: TextStyle = { fontFamily: 'Bricolage-Number', fontVariant: ['tabular-nums'] };
const regular = { fontFamily: 'Inter-Regular' };
const semibold = { fontFamily: 'Inter-SemiBold' };
const voice = { fontFamily: 'Fraunces-Italic' };

export const textStyles = {
  display: { ...title, fontSize: 40, lineHeight: 40, letterSpacing: -0.8 },
  titleL: { ...title, fontSize: 32, lineHeight: 34, letterSpacing: -0.48 },
  titleM: { ...title, fontSize: 26, lineHeight: 28, letterSpacing: -0.26 },
  titleS: { ...title, fontSize: 22, lineHeight: 26 },
  number80: { ...number, fontSize: 80, lineHeight: 80, letterSpacing: -3.2 },
  numberXl: { ...number, fontSize: 40, lineHeight: 40 },
  numberL: { ...number, fontSize: 28, lineHeight: 30 },
  numberM: { ...number, fontSize: 17, lineHeight: 20 },
  bodyL: { ...regular, fontSize: 17, lineHeight: 24 },
  body: { ...regular, fontSize: 15, lineHeight: 22 },
  bodyS: { ...regular, fontSize: 13, lineHeight: 18 },
  labelL: { ...semibold, fontSize: 16, lineHeight: 20 },
  label: { ...semibold, fontSize: 15, lineHeight: 20 },
  labelS: { ...semibold, fontSize: 13, lineHeight: 16 },
  caption: { fontFamily: 'Inter-Medium', fontSize: 12, lineHeight: 16 },
  tab: { ...semibold, fontSize: 11, lineHeight: 14 },
  over: { ...semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.72, textTransform: 'uppercase' },
  voiceL: { fontFamily: 'Fraunces-MediumItalic', fontSize: 22, lineHeight: 28 },
  voice: { ...voice, fontSize: 17, lineHeight: 24 },
  voiceS: { ...voice, fontSize: 15, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof textStyles;

// Wie weit die Schrift mit der Systemeinstellung mitwächst. Alles, was hier fehlt, darf bis 200 %.
const maxScale: Partial<Record<TextVariant, number>> = {
  display: 1.3, titleL: 1.3, number80: 1.3, numberXl: 1.3, titleM: 1.5, titleS: 1.5, numberL: 1.5, voiceL: 1.5, over: 1.6, tab: 1.35,
};

type TextProps = RNTextProps & { v?: TextVariant; color?: Color; center?: boolean };

export function Text({ v = 'body', color = 'text', center, style, ...props }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxScale[v] ?? 2}
      {...props}
      style={[textStyles[v], { color: colors[color], includeFontPadding: false }, center && { textAlign: 'center' }, style]}
    />
  );
}

// Ungefähre Breite eines Zeichens, gemessen an der Schriftgröße.
const letterWidth = (letter: string) => (/[fijlrtIJ1.,’]/.test(letter) ? 0.36 : /[mwMW&]/.test(letter) ? 0.84 : 0.56);

type NameProps = Omit<TextProps, 'children'> & {
  v: TextVariant;
  children: string;
  /** Wie viel Platz der Name bei dieser Bildschirmbreite hat. */
  room: (screen: number) => number;
};

/** Namen brechen nie im Wort um. Ist ein Wort zu breit, wird die Schrift kleiner, höchstens bis 12. */
export function Name({ v, room, children, style, ...props }: NameProps) {
  const { width, fontScale } = useWindowDimensions();
  const { fontSize, lineHeight } = textStyles[v];
  const longest = Math.max(...children.split(/[\s-]/).map((word) => [...word].reduce((sum, letter) => sum + letterWidth(letter), 0)));
  const fits = room(Math.min(width, MAX_WIDTH)) / longest / Math.min(fontScale, maxScale[v] ?? 2);
  const size = Math.max(12, Math.min(fontSize, Math.floor(fits)));
  return <Text v={v} {...props} style={[{ fontSize: size, lineHeight: Math.ceil((lineHeight * size) / fontSize) }, style]}>{children}</Text>;
}

/**
 * Schriftgröße für einen Einzeiler, der im Design (390 breit) gerade so passt. Auf schmaleren Handys und bei großer
 * Systemschrift wird er kleiner statt abgeschnitten. `needs` ist seine Breite in voller Größe, `fixed` der Rest der Zeile.
 */
export function useFit(v: TextVariant, needs: number, fixed: number) {
  const { width, fontScale } = useWindowDimensions();
  return textStyles[v].fontSize * Math.min(1, (width - fixed) / needs / Math.min(fontScale, maxScale[v] ?? 2));
}

/** Fett innerhalb eines Satzes, erbt Größe und Zeilenhöhe. */
export function Bold({ style, ...props }: RNTextProps) {
  return <RNText {...props} style={[semibold, style]} />;
}
