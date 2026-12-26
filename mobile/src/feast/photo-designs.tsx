import { useState } from 'react';
import { Platform, View, type TextLayoutEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText, TextPath } from 'react-native-svg';

import { Col, Row } from '@/components/layout';
import { web } from '@/components/wheel';
import { categories } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { Receipt } from './receipt';
import type { StoryColor } from './story';
import {
  atBottom, Bars, CardPhoto, CardStars, Digits, INK, Label, Name, On, OnPaper, Place, PLEA, PleaLabel, Quote, RATING, ScoreColumns, ScoreLine, textStep, Type, useCard, Words,
} from './story-parts';

// Acht Designs für Karten mit Foto. Sie liegen unten auf dem Foto, das selbst nie anders aussieht.
// In der Story bleibt ganz unten Platz für „Connoisseure“ und die Knöpfe von Instagram.

/** Das Bild läuft unten in eine Farbe aus. */
export function Pure() {
  const { story, plea, palette: { ground, mark, text } } = useCard();
  const fade = [['00', 0], ['24', 20], ['70', 42], ['C4', 64], ['ED', 84], ['FF', 130]].map(([alpha, at]) => `${ground}${alpha} ${at}px`).join(', ');
  return (
    <On ink={text} accent={mark}>
      <Col gap={6} style={{ ...atBottom, paddingTop: 84, paddingHorizontal: 18, paddingBottom: story ? 85 : 20, backgroundImage: `linear-gradient(${fade})` }}>
        <PleaLabel />
        <Name max={26} width={234} />
        <Place style={{ marginTop: -4, opacity: 1 }} />
        {!plea && <Row gap={8}><Score size={28} height={30} /><CardStars size={16} /></Row>}
        <Words />
        <Bars />
      </Col>
    </On>
  );
}

/** Die Note in der ruhigeren Schrift, wie sonst in der App. */
const Score = (props: { size: number; height: number }) => <Digits face="Bricolage-Number" spacing={0} {...props} />;

/** Die Scheibe, hell oder geräuchert. */
export const paneOf = (color: StoryColor) => (color === 'dark' ? 'rgba(24,19,21,0.64)' : 'rgba(255,253,250,0.82)');

/** Eine Scheibe aus Milchglas, das Essen schimmert durch. Dafür liegt hinter ihr dasselbe Foto noch einmal, nur unscharf. */
export function Glass() {
  const { story, plea, color, palette } = useCard();
  const smoked = color === 'dark';
  const under = story ? 78 : 24;
  // „Mein Plädoyer“ in der Farbe, aber etwas näher an der Schrift, damit man es auf dem Glas gut liest.
  const label = { copper: '#883F29', green: '#203D31', dark: '#F6C4B0' }[color as string];
  return (
    <On ink={smoked ? '#FFFFFF' : INK} accent={smoked ? palette.mark : palette.deep} line={smoked ? 'rgba(255,255,255,0.24)' : 'rgba(35,26,29,0.14)'}>
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: under, borderRadius: 20, boxShadow: '0 16px 34px -14px rgba(20,16,18,0.6)' }}>
        <View style={{ borderRadius: 20, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: -12, bottom: -under }}><CardPhoto blurred /></View>
          <Col gap={7} style={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 15, borderRadius: 20, backgroundColor: paneOf(color), boxShadow: `inset 0 0 0 1px rgba(255,255,255,${smoked ? 0.2 : 0.55})` }}>
            <Row gap={12} align="flex-start" justify="space-between">
              <Col gap={3} style={{ flexShrink: 1 }}>
                <PleaLabel color={label} />
                <Name max={22} width={plea ? 172 : 144} />
                <Place />
                {!plea && <View style={{ paddingTop: 1 }}><CardStars size={13} /></View>}
              </Col>
              {plea ? <Quote size={66} height={30} /> : <Digits size={38} height={36} />}
            </Row>
            <Words />
            <ScoreColumns style={{ paddingTop: 6, paddingBottom: 5, borderTopWidth: 1, borderColor: smoked ? 'rgba(255,255,255,0.24)' : 'rgba(35,26,29,0.14)' }} />
          </Col>
        </View>
      </View>
    </On>
  );
}

const PAPER = 240;
const FOLD = 28;

/** Der Zettel aus dem Lostopf, die Note ist der Stempel darauf. */
export function Lot() {
  const { story, plea, detail, text, palette: { strong, onStrong, deep } } = useCard();
  const step = textStep(text, 85);
  const line = [22, 20, 17][step];
  return (
    <OnPaper>
      <View style={{ position: 'absolute', left: 15, width: PAPER, bottom: story ? 78 : 24, transform: [{ rotate: '-1.6deg' }] }}>
        <View style={{ position: 'absolute', left: 6, right: 6, top: FOLD + 6, bottom: 0, borderRadius: 12, boxShadow: '0 1px 2px rgba(20,16,18,0.3), 0 12px 24px rgba(20,16,18,0.42)' }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: FOLD, bottom: 0, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#FFFFFF' }} />
        {/* Der obere Teil mit der umgeknickten Ecke. Er liegt zwei Punkte über dem Rest, sonst sieht man beim schrägen Zettel die Naht. */}
        <Svg width={PAPER} height={FOLD + 2} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="fold" x1="0" y1="1" x2="0.5" y2="0.5"><Stop offset="0" stopColor={INK} stopOpacity={0.22} /><Stop offset="0.9" stopColor={INK} stopOpacity={0} /></LinearGradient>
          </Defs>
          <Path d={`M12 0H${PAPER - FOLD}l${FOLD} ${FOLD}v2H0V12A12 12 0 0 1 12 0z`} fill="#FFFFFF" />
          {[strong, 'url(#fold)'].map((fill) => <Path key={fill} d={`M${PAPER - FOLD} 0l${FOLD} ${FOLD}h-19a9 9 0 0 1 -9 -9z`} fill={fill} />)}
        </Svg>
        <Col style={{ paddingTop: 15, paddingHorizontal: 17, paddingBottom: 13 }}>
          <Label color={deep}>{plea ? PLEA : RATING}</Label>
          <Name max={22} width={plea ? 178 : 142} style={{ paddingTop: 3, paddingBottom: 5, paddingRight: plea ? 0 : 64 }} />
          <Place style={{ marginTop: -4, paddingBottom: 5 }} />
          {detail ? (
            <View style={{ borderTopWidth: 1, borderColor: '#E6E0DB' }}>{categories.map((name, i) => <ScoreLine key={name} index={i} style={{ paddingTop: 3, paddingBottom: 2, borderBottomWidth: 1, borderColor: '#E6E0DB' }} />)}</View>
          ) : (
            <View style={{ borderTopWidth: 1, borderColor: '#E6E0DB', overflow: 'hidden' }}>
              {Array.from({ length: 14 }, (_, i) => <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i + 1) * line - 1, height: 1, backgroundColor: '#E6E0DB' }} />)}
              <Words step={step} line={line} />
            </View>
          )}
        </Col>
        {!plea && (
          <View style={{ position: 'absolute', right: 14, top: -20, width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: strong, transform: [{ rotate: '9deg' }] }}>
            <View style={{ position: 'absolute', left: 3, top: 3, width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderColor: onStrong, opacity: 0.75 }} />
            <Digits size={27} height={27} color={onStrong} />
          </View>
        )}
      </View>
    </OnPaper>
  );
}

/** Papier des Kassenbons in der Mitte und zum Rand hin. */
export const paperOf = (color: StoryColor): [string, string] => (color === 'peach' ? ['#FAE7DD', '#F2D4C5'] : color === 'mint' ? ['#ECF3EC', '#DDE7DD'] : ['#FFFEFD', '#FAF9F7']);

/** Der Kassenbon liegt mit auf dem Tisch. */
export function ReceiptOnPhoto() {
  const { text, color } = useCard();
  const words = ([[12, 20], [12, 18], [10.5, 16]] as const)[textStep(text)];
  return <Receipt width={214} paper={paperOf(color)} name={21} type={[12, 18]} words={words} style={{ left: 28, transform: [{ rotate: '-1.4deg' }] }} />;
}

/** Die Balken oben und unten im Bild. */
export const barsOf = (color: StoryColor) => (color === 'copper' ? '#843B24' : color === 'green' ? '#11291F' : '#110E10');

/** Dein Satz läuft als Untertitel, wie im Film. */
export function Cinema() {
  const { story, plea, detail, color, place, text, scores } = useCard();
  const bars = barsOf(color);
  const glow = { textShadowColor: 'rgba(0,0,0,0.9)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };
  const [size, line] = [[15, 21], [13.5, 18], [12.5, 17]][textStep(text)];
  const under = [plea && PLEA, place].filter(Boolean).join(' · ');
  return (
    <On ink="#FFFFFF" accent="#F8E9CC">
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: story ? 56 : 26, backgroundColor: bars }} />
      <View style={atBottom}>
        <View style={{ paddingTop: 60, paddingHorizontal: 20, paddingBottom: 12, backgroundImage: 'linear-gradient(rgba(11,9,10,0), rgba(11,9,10,0.56) 60px, rgba(11,9,10,0.72))' }}>
          {detail ? (
            <Row gap={12} justify="center">
              <Col align="flex-end">{categories.map((name) => <Type key={name} face="Inter-SemiBold" size={14} line={20} color="#FFE7AE" style={glow}>{name}</Type>)}</Col>
              <Col>{scores.map((score, i) => <Type key={i} face="Inter-SemiBold" size={14} line={20} color="#FFE7AE" style={glow}>{formatScore(score)}</Type>)}</Col>
            </Row>
          ) : (
            <Type face="Inter-SemiBold" size={size} line={line} color="#FFE7AE" style={{ textAlign: 'center', ...glow }}>{text}</Type>
          )}
        </View>
        <Col gap={4} align="center" style={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: story ? 85 : 20, backgroundColor: bars }}>
          <Name max={21} width={238} style={{ textAlign: 'center' }} />
          {under !== '' && <Type face="Inter-Medium" size={12} line={16} style={{ opacity: 0.7 }}>{under}</Type>}
          {!plea && <Row gap={8}><Score size={17} height={20} /><CardStars size={13} /></Row>}
        </Col>
      </View>
    </On>
  );
}

/** Eine kräftige Farbe, die Note sitzt auf der Kante. */
export function Band() {
  const { story, plea, color, palette: { ground, text, mark, title } } = useCard();
  return (
    <On ink={text} accent={mark} line={`${text}38`}>
      <Col
        gap={6}
        style={{ ...atBottom, paddingTop: 18, paddingHorizontal: 18, paddingBottom: story ? 85 : 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: ground, boxShadow: '0 -10px 30px -10px rgba(20,16,18,0.45)' }}
      >
        {!plea && (
          <View style={{ position: 'absolute', right: 11, top: -35, width: 74, height: 74, borderRadius: 37, borderWidth: 5, borderColor: ground, alignItems: 'center', justifyContent: 'center', backgroundColor: mark }}>
            <Digits size={27} height={27} color={color === 'cream' ? '#FFFFFF' : ground} />
          </View>
        )}
        <PleaLabel color={title} />
        <Name max={26} width={plea ? 234 : 164} style={{ paddingRight: plea ? 0 : 64 }} />
        <Place style={{ marginTop: -4 }} />
        {!plea && <CardStars size={15} />}
        <Words />
        <Bars />
      </Col>
    </On>
  );
}

/** Der gewellte Rand des Siegels: 18 kleine Bögen in einem Quadrat mit 100 Seitenlänge. */
export const WAVE = (() => {
  const at = (radius: number, step: number) => [50 + radius * Math.cos((Math.PI * step) / 18), 50 + radius * Math.sin((Math.PI * step) / 18)].map((n) => n.toFixed(1)).join(' ');
  return `M${at(42.8, 0)}${Array.from({ length: 18 }, (_, i) => `Q${at(51.1, 2 * i + 1)} ${at(42.8, 2 * i + 2)}`).join('')}z`;
})();

/** Wie auf einer guten Flasche Wein. */
export function Seal() {
  const { story, plea, palette: { strong, onStrong, bright } } = useCard();
  // Der Text läuft zweimal um das Siegel und füllt mit diesem Abstand genau den Kreis.
  const [ring, spacing] = plea ? [`${PLEA.toUpperCase()} · `, 2.05] : [`${RATING.toUpperCase()} · `, 1.09];
  return (
    <On ink="#FFFFFF" accent={bright} line="rgba(255,255,255,0.28)">
      <Col gap={5} style={{ ...atBottom, paddingHorizontal: 18, paddingBottom: story ? 85 : 20, backgroundImage: 'linear-gradient(rgba(20,16,18,0) 16px, rgba(20,16,18,0.74) 96px, rgba(20,16,18,0.9))' }}>
        <View
          style={{
            width: 108, height: 108, alignItems: 'center', justifyContent: 'center', marginTop: story ? 0 : -20, marginBottom: story ? 3 : 1, marginLeft: story ? -8 : -6,
            transform: [{ scale: story ? 1 : 0.84 }, { rotate: '-9deg' }], transformOrigin: '0 100%',
          }}
        >
          <View style={{ position: 'absolute', left: 8, top: 8, width: 92, height: 92, borderRadius: 46, boxShadow: '0 8px 16px rgba(20,16,18,0.5)' }} />
          <Svg width={108} height={108} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
            <Defs><Path id="ring" d="M16.5 50a33.5 33.5 0 1 1 67 0a33.5 33.5 0 1 1 -67 0" /></Defs>
            <Path d={WAVE} fill={strong} />
            <Circle cx={50} cy={50} r={28.5} fill="none" stroke={onStrong} strokeWidth={1} opacity={0.7} />
            <SvgText fill={onStrong} fontFamily="Inter-SemiBold" fontSize={8} letterSpacing={spacing}><TextPath href="#ring">{ring + ring}</TextPath></SvgText>
          </Svg>
          {plea ? (
            <Quote size={62} height={34} color={onStrong} />
          ) : (
            <Col gap={1} align="center"><Digits size={31} height={29} color={onStrong} /><CardStars size={8} gap={1} color={onStrong} /></Col>
          )}
        </View>
        <Name max={26} width={234} />
        <Place style={{ marginTop: -3 }} />
        <Words />
        <Bars />
      </Col>
    </On>
  );
}

const chips = [[INK, '#FFFFFF'], ['#143628', '#CFE2D6'], ['#5A2614', '#F2C4AF'], [INK, '#F8E9CC']];

/** Aufgeklebt wie in einer Instagram-Story. */
export function Sticker() {
  const { story, plea, detail, place, scores, palette: { strong, onStrong } } = useCard();
  return (
    <On ink="#FFFFFF">
      <Col align="flex-start" style={{ ...atBottom, paddingHorizontal: 16, paddingBottom: story ? 85 : 20 }}>
        {plea && (
          <View style={{ zIndex: 1, marginBottom: -4, marginLeft: 8, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: strong, transform: [{ rotate: '-3deg' }] }}><Label color={onStrong}>{PLEA}</Label></View>
        )}
        <View style={{ paddingTop: 7, paddingHorizontal: 12, paddingBottom: 8, borderRadius: 10, backgroundColor: '#FFFFFF', transform: [{ rotate: '-1.5deg' }] }}><On ink={INK}><Name max={26} width={212} /></On></View>
        {!plea && (
          <Row gap={7} style={{ zIndex: 1, marginTop: -5, marginLeft: 14, paddingVertical: 5, paddingLeft: 10, paddingRight: 12, borderRadius: 99, backgroundColor: strong, transform: [{ rotate: '1.5deg' }] }}>
            <Digits size={21} height={24} color={onStrong} />
            <CardStars size={14} color={onStrong} />
          </Row>
        )}
        {place && <View style={{ marginTop: 7, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 6, backgroundColor: INK }}><Place style={{ opacity: 1 }} /></View>}
        <View style={{ marginTop: place ? 5 : 9 }}>
          {detail ? (
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {categories.map((name, i) => (
                <Row key={name} gap={6} align="baseline" style={{ paddingVertical: 5, paddingHorizontal: 8, borderRadius: 8, backgroundColor: chips[i][1] }}>
                  <Type face="Inter-SemiBold" size={12} line={16} color={chips[i][0]}>{name}</Type>
                  <Type face="Bricolage-Number" size={15} line={16} color={chips[i][0]}>{formatScore(scores[i])}</Type>
                </Row>
              ))}
            </Row>
          ) : (
            <Strips />
          )}
        </View>
      </Col>
    </On>
  );
}

/** Jede Zeile auf ihrem eigenen dunklen Streifen. Wo der Text umbricht, meldet erst das Handy, so lange bleibt er unsichtbar. */
function Strips() {
  const { text } = useCard();
  const [lines, setLines] = useState<TextLayoutEvent['nativeEvent']['lines']>();
  const [size, line, pad] = [[14, 24, 8], [13, 22, 8], [12, 19, 7]][textStep(text)];
  // Der Browser meldet keine Zeilen, dafür kann er die Streifen selbst.
  const inBrowser = Platform.OS === 'web';
  return (
    <View style={{ marginHorizontal: inBrowser ? 0 : pad, opacity: lines || inBrowser ? 1 : 0 }}>
      {lines?.map(({ x, y, width, height }, i) => <View key={i} style={{ position: 'absolute', left: x - pad, top: y + 0.5, width: width + 2 * pad, height: height - 1, borderRadius: 6, backgroundColor: INK }} />)}
      <Type face="Inter-SemiBold" size={size} line={line} onTextLayout={({ nativeEvent }) => setLines(nativeEvent.lines)}>
        <Type face="Inter-SemiBold" size={size} line={line} style={web({ paddingTop: 3, paddingBottom: 3, paddingLeft: pad, paddingRight: pad, borderRadius: 6, backgroundColor: INK, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' })}>„{text}“</Type>
      </Type>
    </View>
  );
}
