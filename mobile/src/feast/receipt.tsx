import { View, type ViewStyle } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Col, Row } from '@/components/layout';
import { categories } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { CardStars, Digits, INK, Name, On, PLEA, smooth, Type, useCard } from './story-parts';

type Size = readonly [size: number, line: number];
type ReceiptProps = {
  width: number;
  /** Farbe in der Mitte und zum Rand hin. */
  paper: readonly [middle: string, edge: string];
  /** Größte Schrift für den Namen. */
  name: number;
  type: Size;
  words: Size;
  /** Luft über und unter den gestrichelten Linien. */
  gap?: number;
  total?: number;
  style: ViewStyle;
};

/** Länger als jede Karte: Der Kassenbon läuft unten aus dem Bild. */
const LENGTH = 520;
/** Oben ist er abgerissen: 20 Zacken. */
const outline = (width: number) => `M0 6${Array.from({ length: 40 }, (_, i) => `L${((i + 1) * width) / 40} ${i % 2 ? 6 : 0}`).join('')}V${LENGTH}H0z`;

/** Striche und Lücken im Wechsel, nur Schmuck. */
const code = [...'2112311122131121321112213121131221113121121311221131121231121121311213112121132112'];

/** Die Rechnung des Abends, mit Foto wie ohne. */
export function Receipt({ width, paper: [middle, edge], name, type: [size, line], words, gap = 8, total = 34, style }: ReceiptProps) {
  const { story, plea, detail, place, restaurant, scores, text } = useCard();
  const mono = { face: 'DMMono-Regular', size, line } as const;
  // Im Browser gelten Namen von Verläufen für die ganze Seite, deshalb hat jede Papierfarbe ihren eigenen.
  const fill = `paper${middle.slice(1)}`;
  const rule = <Svg width="100%" height={1} style={{ marginVertical: gap, ...smooth }}><Line x2="100%" y1={0.5} y2={0.5} stroke={INK} strokeDasharray="4 3" /></Svg>;
  return (
    <On ink={INK} accent={INK}>
      <View style={[{ position: 'absolute', bottom: -8, width, transformOrigin: '50% 100%' }, style]}>
        <View style={{ position: 'absolute', left: 6, right: 6, top: 14, bottom: 0, boxShadow: '0 6px 24px rgba(20,16,18,0.5)' }} />
        <Svg width={width} height={LENGTH} style={{ position: 'absolute', ...smooth }}>
          <Defs>
            <LinearGradient id={fill} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={edge} /><Stop offset="0.12" stopColor={middle} /><Stop offset="0.88" stopColor={middle} /><Stop offset="1" stopColor={edge} />
            </LinearGradient>
          </Defs>
          <Path d={outline(width)} fill={`url(#${fill})`} />
        </Svg>
        <Col style={{ paddingTop: 21, paddingHorizontal: 16, paddingBottom: story ? 60 : 34 }}>
          <Name max={name} width={width - 32} style={{ textAlign: 'center' }}>{plea ? PLEA : restaurant}</Name>
          {place && <Type face="DMMono-Regular" size={11} line={16} style={{ textAlign: 'center', paddingTop: 2 }}>{place}</Type>}
          {rule}
          {plea && <Type {...mono} face="DMMono-Medium">1 × {restaurant}</Type>}
          {detail
            ? categories.map((category, i) => <Row key={category} justify="space-between"><Type {...mono}>{category}</Type><Type {...mono}>{formatScore(scores[i])}</Type></Row>)
            : <Type {...mono} size={words[0]} line={words[1]}>„{text}“</Type>}
          {rule}
          {!plea && (
            <Row justify="space-between">
              <Col gap={2}><Type {...mono} face="DMMono-Medium" line={18} style={{ marginVertical: -2 }}>GESAMT</Type><CardStars size={13} /></Col>
              <Digits size={total} height={34} />
            </Row>
          )}
          {story && <Svg width={130} height={26} style={{ alignSelf: 'center', marginTop: 13, ...smooth }}><Line x2={130} y1={13} y2={13} stroke={INK} strokeWidth={26} strokeDasharray={code} /></Svg>}
        </Col>
      </View>
    </On>
  );
}
