import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Col, Row } from '@/components/layout';
import { Photo } from '@/components/photo';
import { Pott } from '@/components/pott';
import { Stars } from '@/components/stars';
import { Name, Text } from '@/components/text';
import { type Color, light, ThemeContext } from '@/components/theme';
import { categories, totalScore, type Restaurant, type Scores } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';
import { moodFor } from '@/rating/fields';

// Ein geteiltes Bild sieht für alle gleich aus, egal welche Darstellung sie gewählt haben.
const { colors, shadows } = light;

// Bild zum Teilen: als Story (9:16) und im Feed der Freunde (3:4). Kein Datum, keine Gruppennote, keine Namen anderer.
const STORY_WIDTH = 270;
const storyHeight = { story: 480, feed: 360 };
/** Breite zu Höhe der Story. */
export const STORY_RATIO = STORY_WIDTH / storyHeight.story;

/** Note und Kommentar, Note und Kategorien oder nur das eigene Plädoyer. */
export type StoryContent = 'rating' | 'detail' | 'plea';
export type StoryLook = 'green' | 'dark' | 'copper' | 'gingham' | 'photo';

const wedge = (from: number, to: number) => {
  const point = (degrees: number) => `${135 + 600 * Math.sin((degrees * Math.PI) / 180)} ${-600 * Math.cos((degrees * Math.PI) / 180)}`;
  return `M135 0L${point(from)}L${point(to)}Z`;
};
/** Strahlen aus der Mitte unten, je 12° breit. */
const rays = (
  <Svg width={STORY_WIDTH} height={480} viewBox={`0 -480 ${STORY_WIDTH} 480`} style={{ position: 'absolute', bottom: 0 }}>
    <Path d={[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => wedge(i * 24 - 6, i * 24 + 6)).join('')} fill="rgba(242,169,139,0.16)" />
  </Svg>
);
const stripes = Array.from({ length: 14 }, (_, i) => i * 36);
/** Karierte Tischdecke. */
const cloth = (
  <Svg width={STORY_WIDTH} height={480} style={{ position: 'absolute', top: 0 }}>
    <Path d={stripes.map((x) => `M${x} 0h18v480h-18z`).join('')} fill="rgba(184,80,47,0.38)" />
    <Path d={stripes.map((y) => `M0 ${y}h${STORY_WIDTH}v18H0z`).join('')} fill="rgba(184,80,47,0.38)" />
  </Svg>
);

type Look = { card: string; text: Color; accent: Color; track: string; field: string; pattern?: ReactNode; arch: string; rings: [string, string] };
const whiteRings: Look['rings'] = ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.10)'];
const onDark = { text: 'onDark', accent: 'accentOnDark', track: 'rgba(255,255,255,0.22)' } as const;
const onLight = { text: 'text', accent: 'accent', track: 'rgba(35,26,29,0.14)' } as const;

const looks: Record<StoryLook, Look> = {
  green: { ...onDark, card: '#143628', field: '#2E6650', arch: '#CFE2D6', rings: whiteRings },
  dark: { ...onDark, card: colors.dark, field: colors.dark, pattern: rays, arch: colors.accentOnDark, rings: ['rgba(242,169,139,0.22)', 'rgba(242,169,139,0.12)'] },
  copper: { ...onLight, card: '#F8E9CC', field: colors.accent, arch: '#F8E9CC', rings: whiteRings },
  gingham: { ...onLight, card: colors.surface, field: colors.accentFaint, pattern: cloth, arch: colors.surface, rings: ['transparent', 'transparent'] },
  photo: { ...onDark, card: colors.dark, field: 'transparent', arch: 'transparent', rings: ['transparent', 'transparent'] },
};

export type Story = {
  content: StoryContent;
  look: StoryLook;
  restaurant: Restaurant;
  scores: Scores;
  weights?: Scores;
  /** Kommentar oder Plädoyer. */
  text: string;
  /** Eigenes Foto. Ohne Foto steht Pott im Bogen. */
  photo?: number;
};

function StoryCard({ content, look, restaurant, scores, weights, text, photo, format = 'story' }: Story & { format?: 'story' | 'feed' }) {
  // „Nur Foto“ geht nicht ohne Foto.
  const { card, text: color, accent, track, field, pattern, arch, rings } = looks[look === 'photo' && photo === undefined ? 'green' : look];
  const story = format === 'story';
  const full = look === 'photo' && photo !== undefined;
  const score = totalScore(scores, weights);
  const ring = (first: number, second: number, line = 0): ViewStyle => ({
    boxShadow: `${line ? `0 0 0 ${line}px ${arch}, ` : ''}0 0 0 ${first}px ${rings[0]}, 0 0 0 ${second}px ${rings[1]}`,
  });

  return (
    <View style={{ width: STORY_WIDTH, height: storyHeight[format], borderRadius: 20, backgroundColor: card, boxShadow: shadows.hero }}>
      <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden' }}>
        {full ? (
          <>
            <Photo index={photo} style={StyleSheet.absoluteFill} />
            <View style={{ flex: 1 }} />
          </>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: field }}>
            {pattern}
            {photo === undefined ? (
              <View style={[{ width: 148, height: 132, paddingTop: 16, alignItems: 'center', borderTopLeftRadius: 74, borderTopRightRadius: 74, backgroundColor: arch }, ring(16, 36)]}>
                <Pott mood={moodFor(score)} size={112} />
              </View>
            ) : (
              <View style={[{ flex: 1, width: 206, marginTop: 32, borderTopLeftRadius: 103, borderTopRightRadius: 103 }, ring(22, 42, 6)]}>
                <View style={{ flex: 1, borderTopLeftRadius: 103, borderTopRightRadius: 103, overflow: 'hidden' }}><Photo index={photo} /></View>
              </View>
            )}
          </View>
        )}
        <Col
          gap={6}
          style={[
            { paddingTop: 14, paddingHorizontal: 18, paddingBottom: story ? 85 : 20 },
            full && { paddingTop: 64, backgroundImage: 'linear-gradient(rgba(20,16,18,0), rgba(20,16,18,0.78) 56px, rgba(20,16,18,0.92))' },
          ]}
        >
          {content === 'plea' && <Text v="over" color={color} style={{ opacity: 0.8 }}>{t('Mein Plädoyer')}</Text>}
          <Name v="titleM" room={() => STORY_WIDTH - 36} color={color} maxFontSizeMultiplier={1}>{restaurant.name}</Name>
          {!story && <Text v="caption" color={color} maxFontSizeMultiplier={1} style={{ marginTop: -4, opacity: 0.8 }}>{[restaurant.city, restaurant.area].filter(Boolean).join(' · ')}</Text>}
          {content !== 'plea' && (
            <Row gap={8} accessible accessibilityLabel={t('{score} von 5 Sternen', { score: formatScore(score) })}>
              <Text v="numberL" color={accent} maxFontSizeMultiplier={1}>{formatScore(score)}</Text>
              <Stars value={score} gap={2} color={accent} line={accent} empty={accent} />
            </Row>
          )}
          {content === 'detail' ? (
            <Col gap={8} style={{ paddingTop: 4 }}>
              {categories.map((name, i) => (
                <Row key={name} gap={10}>
                  <Text v="caption" color={color} maxFontSizeMultiplier={1} style={{ width: 84 }}>{t(name)}</Text>
                  <View style={{ flex: 1, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: track }}>
                    <View style={{ width: `${scores[i] * 20}%`, height: 6, borderRadius: 3, backgroundColor: colors[accent] }} />
                  </View>
                  <Text v="caption" color={color} maxFontSizeMultiplier={1} style={{ width: 20, textAlign: 'right', fontFamily: 'Inter-SemiBold' }}>{formatScore(scores[i])}</Text>
                </Row>
              ))}
            </Col>
          ) : (
            <Text v={content === 'plea' ? 'voice' : 'voiceS'} color={color} maxFontSizeMultiplier={1} numberOfLines={6}>{t('„{text}“', { text })}</Text>
          )}
        </Col>
        {story && <Text v="tab" color={color} maxFontSizeMultiplier={1} center style={{ position: 'absolute', left: 0, right: 0, bottom: 30, fontFamily: 'Inter-Medium', opacity: 0.65 }}>Connoisseure</Text>}
      </View>
    </View>
  );
}

/** Die Karte in der gewünschten Breite. Schrift und Abstände wachsen mit. */
export function ScaledStory({ width, format = 'story', ...story }: Story & { width: number; format?: 'story' | 'feed' }) {
  const scale = width / STORY_WIDTH;
  return (
    <View style={{ width, height: storyHeight[format] * scale }}>
      <View style={{ width: STORY_WIDTH, transform: [{ scale }], transformOrigin: '0 0' }}>
        <ThemeContext value={light}><StoryCard {...story} format={format} /></ThemeContext>
      </View>
    </View>
  );
}
