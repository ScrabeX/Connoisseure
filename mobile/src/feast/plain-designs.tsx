import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Col, Row } from '@/components/layout';
import { Pott } from '@/components/pott';
import { categories } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { moodFor } from '@/rating/fields';
import { Receipt } from './receipt';
import { fillSize, isLong, sentences, type StoryColor } from './story';
import { air, CardStars, Digits, FREE, INK, Name, OnPaper, Place, PleaLabel, Quote, ScoreColumns, ScoreLine, STORY_WIDTH, textStep, tracking, Type, useCard, Words } from './story-parts';

// Fünf Designs für Karten ohne Foto. Worte, Note, leerer Teller, Pott oder Kassenbon tragen sie allein.
// Im Feed sind sie nur zwei Drittel so hoch wie eine Karte mit Foto.

/** Innen bleiben links und rechts 18 frei. */
const WIDTH = STORY_WIDTH - 36;

function Page({ children }: { children: ReactNode }) {
  const { story } = useCard();
  return <Col flex={1} style={{ paddingTop: story ? FREE : 18, paddingHorizontal: 18, paddingBottom: story ? FREE : 22 }}>{children}</Col>;
}

const Space = () => <View style={{ flex: 1 }} />;

/** Große schmale Schrift, die eine Fläche füllt. */
function Poster({ size, color, children }: { size: number; color?: string; children: ReactNode }) {
  return <Type face="Bricolage-Poster" size={size} line={size * 1.02} color={color} style={{ letterSpacing: tracking(size, 44, -0.022), ...air(0.05 * size, 0.05 * size) }}>{children}</Type>;
}

/** Der Text ist die Karte. Jeder zweite Satz bekommt die zweite Farbe. */
export function BigWords() {
  const { story, plea, detail, restaurant, scores, text, accent, line, palette } = useCard();
  const all = sentences(text);
  return (
    <Page>
      <PleaLabel color={palette.title} style={{ paddingBottom: 8 }} />
      {detail ? (
        categories.map((name, i) => (
          <Row key={name} justify="space-between" style={{ height: story ? 58 : isLong(restaurant) ? 25 : 28, borderTopWidth: 1.5, borderColor: line }}>
            <Type face="Bricolage-Number" size={story ? 21 : 15} line={story ? 25 : 18}>{name}</Type>
            <Digits size={story ? 35.7 : 25.5} height={story ? 36 : 20}>{formatScore(scores[i])}</Digits>
          </Row>
        ))
      ) : (
        <Poster size={fillSize(`„${text}“`, WIDTH, story ? 259 : plea ? 96 : 100, story ? 46 : 32)}>
          {/* Das Haarspatium hält Punkt und Anführungszeichen auseinander. */}
          {all.map((sentence, i) => <Text key={i} style={i % 2 ? { color: accent } : undefined}>{i ? ' ' : '„'}{sentence}{i === all.length - 1 && '\u200A“'}</Text>)}
        </Poster>
      )}
      <Space />
      <Name max={22} width={WIDTH} />
      <Place />
      {!plea && <Row gap={8} style={{ paddingTop: 3 }}><Digits face="Bricolage-Number" size={19} height={22} spacing={0} /><CardStars size={14} /></Row>}
    </Page>
  );
}

/** Die Note ist das Bild, beim Plädoyer der Name. */
export function Huge() {
  const { story, plea, detail, restaurant, scores, text, accent, palette } = useCard();
  const step = textStep(text, story ? 85 : 60);
  const lines = detail ? 2.3 : Math.ceil((text.length * (step ? 5.6 : 6.4)) / WIDTH);
  const size = Math.round(Math.min(story ? 232 : 124, ((story ? 346 : 179) - lines * (step ? 18 : 20) - (isLong(restaurant) ? 50 : 26)) / 0.91));
  return (
    <Page>
      {plea ? (
        <>
          <PleaLabel color={palette.title} style={{ paddingBottom: 8 }} />
          <Poster size={fillSize(restaurant, WIDTH, story ? 200 : 84, story ? 68 : 44)} color={accent}>{restaurant}</Poster>
        </>
      ) : (
        // Rechts mehr Platz, als sie braucht: Bricht das Handy „4,4“ um, fehlt die zweite Ziffer.
        <View style={{ marginLeft: -0.03 * size, marginRight: -16 }}><Digits face="Bricolage-Huge" size={size} height={size * 0.74} spacing={0} /></View>
      )}
      <Space />
      {!plea && <Name max={24} width={WIDTH} />}
      <Place />
      <Words step={step} style={{ paddingTop: 5 }} />
      {detail && (
        <Row justify="space-between" style={{ paddingTop: 7 }}>
          {categories.map((name, i) => <Col key={name}><Type face="Bricolage-Number" size={19} line={22}>{formatScore(scores[i])}</Type><Type face="Inter-Medium" size={11} line={14}>{name}</Type></Col>)}
        </Row>
      )}
    </Page>
  );
}

/** Tischdecke: Farbe der Streifen und der Schrift auf dem Teller. */
const cloths: Partial<Record<StoryColor, { stripes: string; ink: string }>> = {
  copper: { stripes: 'rgba(184,80,47,0.55)', ink: '#B8502F' },
  green: { stripes: 'rgba(46,102,80,0.6)', ink: '#1F4D3A' },
  cream: { stripes: 'rgba(236,212,160,0.6)', ink: INK },
};
const stripes = Array.from({ length: 14 }, (_, i) => i * 36);

/** Karierte Tischdecke: Streifen in zwei Richtungen, die unten links beginnen. Wo sie sich kreuzen, wird es dunkler. */
export function Checks({ color, height }: { color: StoryColor; height: number }) {
  return (
    <>
      <Rect width={STORY_WIDTH} height={height} fill="#FFF9F4" />
      {[stripes.map((x) => `M${x} 0h18v${height}h-18z`), stripes.map((y) => `M0 ${height - y}h${STORY_WIDTH}v-18H0z`)].map((d, i) => <Path key={i} d={d.join('')} fill={cloths[color]?.stripes} />)}
    </>
  );
}

function Cloth() {
  const { color, height } = useCard();
  return <Svg width={STORY_WIDTH} height={height} style={{ position: 'absolute' }}><Checks color={color} height={height} /></Svg>;
}

const crumbs = [[118, 168, 2.2], [126, 176, 1.4], [212, 92, 1.8], [219, 101, 1.2], [206, 172, 1.5], [240, 140, 1.6], [92, 138, 1.3]];
const plate = (
  <>
    <View style={{ position: 'absolute', left: 61, top: 21, width: 208, height: 208, borderRadius: 104, boxShadow: '0 10px 24px rgba(20,16,18,0.28)' }} />
    <Svg width={330} height={250} style={{ position: 'absolute' }}>
      {/* Gabel und Messer */}
      <Path d="M31 64v34a9 9 0 0 0 6 8.5V188a5 5 0 0 0 10 0v-81.5a9 9 0 0 0 6-8.5V64a2 2 0 0 0-4 0v28h-2V64a2 2 0 0 0-4 0v28h-2V64a2 2 0 0 0-4 0v28h-2V64a2 2 0 0 0-4 0z" fill="#FFFFFF" />
      <Path d="M292 62c-9 6-13 22-13 42v14h7v70a5 5 0 0 0 10 0V66a4 4 0 0 0-4-4z" fill="#FFFFFF" />
      <Circle cx={165} cy={125} r={104} fill="#FFFFFF" />
      <Circle cx={165} cy={125} r={103} fill="none" stroke="#E6E0DB" strokeWidth={2} />
      <Circle cx={165} cy={125} r={70} fill="#FDFBF8" stroke="#E6E0DB" strokeWidth={1.5} />
      {crumbs.map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill="#C08C58" />)}
    </Svg>
  </>
);

/** Leer gegessen: Die Note liegt auf dem Teller. */
export function Plate() {
  const { story, plea, detail, text, color } = useCard();
  const ink = cloths[color]?.ink;
  return (
    <>
      <Cloth />
      <View style={{ position: 'absolute', left: story ? -30 : -112, top: story ? 56 : -7, width: 330, height: 250, alignItems: 'center', justifyContent: 'center', transform: [{ scale: story ? 1 : 0.84 }] }}>
        {plate}
        {plea ? <Quote size={130} height={74} color={ink} /> : <Col gap={5} align="center"><Digits size={62} height={50} color={ink} /><CardStars size={15} color={ink} /></Col>}
      </View>
      <OnPaper>
        <View style={story ? { position: 'absolute', left: 14, right: 14, bottom: FREE - 7 } : { height: 240, marginLeft: 106, marginRight: 14, justifyContent: 'center' }}>
          <Col gap={4} style={{ paddingTop: 12, paddingHorizontal: 14, paddingBottom: 13, borderRadius: 12, backgroundColor: '#FFFFFF', boxShadow: '0 8px 18px -6px rgba(20,16,18,0.45)', transform: story ? [{ rotate: '-1.2deg' }] : [{ translateY: '-4%' }, { rotate: '1.4deg' }] }}>
            <PleaLabel />
            <Name max={story ? 22 : 19} width={story ? 212 : 122} />
            <Place style={{ marginTop: -2 }} />
            <Words step={textStep(text, story ? 85 : 0)} />
            {detail && <View style={{ paddingTop: 2 }}>{story ? <ScoreColumns style={row} /> : categories.map((name, i) => <ScoreLine key={name} index={i} style={row} />)}</View>}
          </Col>
        </View>
      </OnPaper>
    </>
  );
}
const row = { paddingTop: 5, paddingBottom: 4, borderTopWidth: 1, borderColor: '#E6E0DB' };

/** Pott erzählt, was du geschrieben hast. */
export function PottTells() {
  const { story, plea, detail, score, text } = useCard();
  const size = story ? 196 : 104;
  return (
    <Page>
      <Row gap={10} align="flex-start" justify="space-between">
        <Col gap={3} style={{ flexShrink: 1 }}>
          <PleaLabel />
          <Name max={24} width={plea ? WIDTH : 150} />
          <Place />
          {!plea && <View style={{ paddingTop: 1 }}><CardStars size={14} /></View>}
        </Col>
        {!plea && <Digits size={44} height={40} />}
      </Row>
      <View style={[{ paddingTop: 13, paddingHorizontal: 16, paddingBottom: 14, borderRadius: 20, backgroundColor: '#FFFFFF', boxShadow: '0 10px 22px -12px rgba(20,16,18,0.35)' }, story ? { marginTop: 16 } : { position: 'absolute', left: 106, right: 16, bottom: 20 }]}>
        <Svg width={30} height={22} style={[{ position: 'absolute' }, story ? { left: 44, bottom: -19 } : { left: -17, bottom: 18, transform: [{ rotate: '68deg' }] }]}><Path d="M2 0h24C20 6 16 14 5 21 8 14 7 6 2 0z" fill="#FFFFFF" /></Svg>
        <OnPaper>
          <Words step={textStep(text, story ? 85 : 0)} />
          {detail && categories.map((name, i) => <ScoreLine key={name} index={i} style={{ gap: 8, paddingVertical: 3 }} />)}
        </OnPaper>
      </View>
      <View style={{ position: 'absolute', left: story ? 37 : 6, bottom: story ? 44 : 8 }}><Pott mood={plea ? 'phoning' : moodFor(score)} size={size} /></View>
    </Page>
  );
}

/** Der Kassenbon auf der Tischdecke. */
export function ReceiptOnCloth() {
  const { story, text, restaurant } = useCard();
  const long = textStep(text) === 2;
  const [size, line] = story ? (long ? [12.5, 18] : [13.5, 23]) : [12, isLong(restaurant) ? 16 : 18];
  return (
    <>
      <Cloth />
      <Receipt
        width={218}
        paper={['#FFFEFB', '#F3EFE9']}
        name={story ? 25 : 21}
        type={[size, line]}
        words={[long ? 11 : size, line]}
        gap={story && !long ? 13 : !story && isLong(restaurant) ? 5 : 8}
        total={story ? 44 : 34}
        style={{ left: 26, transform: [{ scale: story ? 1.1 : 1 }, { rotate: '-1.4deg' }] }}
      />
    </>
  );
}
