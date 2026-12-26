import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Photo } from '@/components/photo';
import { Pott } from '@/components/pott';
import { light, ThemeContext, useTheme } from '@/components/theme';
import { formatScore } from '@/lib/format';
import { barsOf, paneOf, paperOf, WAVE } from './photo-designs';
import { Checks } from './plain-designs';
import type { StoryColor, StoryDesign, StoryStyle } from './story';
import { INK, palettes } from './story-parts';

export const TILE = { width: 46, height: 61, borderRadius: 9 } as const;

/** Angedeuteter Text: links, oben und Breite je Zeile. */
const lines = (color: string, ...rows: [x: number, y: number, width: number][]) => rows.map(([x, y, width]) => <Rect key={y} x={x} y={y} width={width} height={2.4} rx={1.2} fill={color} />);
/** Dasselbe für große Schrift. */
const bold = (color: string, ...rows: [x: number, y: number, width: number][]) => rows.map(([x, y, width]) => <Rect key={y} x={x} y={y} width={width} height={5} rx={1.5} fill={color} />);

/** Oben abgerissen, unten läuft er aus dem Bild. */
const receipt = (top: number, paper: string) => <Path d={`M8 ${top}${'l2.5-3 2.5 3'.repeat(6)}V61H8z`} fill={paper} />;

/** Was das Design unten auf das Foto legt. */
const onPhoto: Partial<Record<StoryDesign, (color: StoryColor) => ReactNode>> = {
  pure: () => lines('#FFFFFF', [6, 41, 22], [6, 47, 30], [6, 53, 24]),
  glass: (color) => {
    const { mark, deep } = palettes[color];
    const smoked = color === 'dark';
    return (
      <>
        <Rect x={4} y={33} width={38} height={22} rx={5} fill={paneOf(color)} />
        {lines(smoked ? '#FFFFFF' : INK, [8, 39, 16], [8, 45, 26], [8, 50, 20])}
        <Rect x={31} y={36.5} width={7} height={6} rx={1.5} fill={smoked ? mark : deep} />
      </>
    );
  },
  lot: (color) => (
    <>
      <G transform="rotate(-4 23 44)"><Path d="M5 34h31l5 5v16H5z" fill="#FFFFFF" />{lines(INK, [9, 40, 15], [9, 45, 27], [9, 50, 22])}</G>
      <Circle cx={35} cy={33} r={6.5} fill={palettes[color].strong} />
    </>
  ),
  receipt: (color) => <>{receipt(34, paperOf(color)[0])}{lines(INK, [15, 40, 16], [12, 46, 22], [12, 51, 22], [12, 56, 10])}</>,
  cinema: (color) => <><Path d="M0 0h46v8H0zM0 46h46v15H0z" fill={barsOf(color)} />{lines('#FFE7AE', [8, 38, 30], [13, 42.5, 20])}{lines('#FFFFFF', [13, 53, 20])}</>,
  band: (color) => {
    const { ground, mark, text } = palettes[color];
    return (
      <>
        <Path d="M0 40a7 7 0 0 1 7-7h32a7 7 0 0 1 7 7v21H0z" fill={ground} />
        <Circle cx={37} cy={33} r={6.5} fill={mark} stroke={ground} strokeWidth={2} />
        {lines(text, [6, 42, 18], [6, 48, 32], [6, 54, 24])}
      </>
    );
  },
  seal: (color) => <><G transform="translate(3.85 22.85) scale(0.17)"><Path d={WAVE} fill={palettes[color].strong} /></G>{lines('#FFFFFF', [6, 45, 22], [6, 51, 32])}</>,
  sticker: (color) => (
    <>
      <G transform="rotate(-3 20 40)"><Rect x={4} y={32} width={28} height={9} rx={2.5} fill="#FFFFFF" />{lines(INK, [8, 35.3, 18])}</G>
      <Rect x={8} y={40} width={22} height={7} rx={3.5} fill={palettes[color].strong} />
      {bold(INK, [4, 49, 34], [4, 54, 24])}
    </>
  ),
};

/** Die Tischdecke in klein: Ein Streifen ist 5 breit statt 18. */
const cloth = (color: StoryColor) => <G scale={5 / 18}><Checks color={color} height={(TILE.height * 18) / 5} /></G>;

/** Was es ohne Foto aus der ganzen Karte macht. Bei „Riesig“ kommt die Note dazu, bei „Pott“ er selbst. */
const plain: Partial<Record<StoryDesign, (color: StoryColor) => ReactNode>> = {
  words: (color) => {
    const { text, mark } = palettes[color];
    return <>{bold(text, [6, 11, 29], [6, 19, 33], [6, 27, 22])}{bold(mark, [6, 35, 27])}{lines(text, [6, 50, 18])}</>;
  },
  huge: (color) => lines(palettes[color].text, [6, 50, 22]),
  plate: (color) => (
    <>
      {cloth(color)}
      <Circle cx={23} cy={24} r={16} fill="#FFFFFF" />
      <Circle cx={23} cy={24} r={10.5} fill="none" stroke="#E6E0DB" />
      <Rect x={6} y={45} width={34} height={11} rx={2.5} fill="#FFFFFF" />
      {lines(INK, [10, 50, 20])}
    </>
  ),
  pott: () => <><Path d="M8 7h30a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H20l-5 5v-5H8a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4z" fill="#FFFFFF" />{lines(INK, [9, 13, 27], [9, 18, 18])}</>,
  receipt: (color) => <>{cloth(color)}{receipt(17, '#FFFEFB')}{lines(INK, [15, 24, 16], [12, 32, 22], [12, 38, 22], [12, 44, 22], [12, 52, 10])}</>,
};

/** Vorschau eines Designs: die eigene Karte in klein, der untere Teil nur angedeutet. */
export function DesignTile({ design, color, photo, score }: StoryStyle & { photo?: number; score: number }) {
  const { scheme, colors } = useTheme();
  const withPhoto = photo !== undefined;
  const { ground, mark } = palettes[color];
  // Bei diesen beiden wird das Foto unten dunkler oder farbig, damit man die Schrift lesen kann.
  const dim = design === 'pure' ? ground : design === 'seal' ? '#141012' : undefined;
  return (
    <View style={{ ...TILE, overflow: 'hidden', backgroundColor: ground, boxShadow: scheme === 'dark' ? `0 0 0 1px ${colors.glassLine}` : undefined }}>
      {withPhoto && <Photo index={photo} />}
      {withPhoto && dim && <View style={{ position: 'absolute', left: 0, right: 0, top: 22, bottom: 0, backgroundImage: `linear-gradient(${dim}00, ${dim}D6 18px)` }} />}
      <Svg width={TILE.width} height={TILE.height} style={{ position: 'absolute' }}>{(withPhoto ? onPhoto : plain)[design]?.(color)}</Svg>
      {design === 'huge' && <Text allowFontScaling={false} style={{ position: 'absolute', left: 2, top: 0, width: 60, fontFamily: 'Bricolage-Huge', fontSize: 42, lineHeight: 50, color: mark }}>{formatScore(score)}</Text>}
      {design === 'pott' && <View style={{ position: 'absolute', left: 6, top: 26 }}><ThemeContext value={light}><Pott mood="content" size={34} /></ThemeContext></View>}
      <View style={[StyleSheet.absoluteFill, { borderRadius: TILE.borderRadius, borderWidth: 1, borderColor: 'rgba(35,26,29,0.08)' }]} />
    </View>
  );
}
