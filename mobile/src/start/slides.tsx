import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Row } from '@/components/layout';
import { Pott, type PottMood } from '@/components/pott';
import { Stars } from '@/components/stars';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { person } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Die Zettel liegen auf einer festen Bühne, so breit wie das Handy im Design. */
export const STAGE = { width: 390, height: 416 };

/** Weißer Zettel, der leise schwebt. */
function Slip({ left, top, turn = 0, late = false, look, children }: { left: number; top: number; turn?: number; late?: boolean; look?: ViewStyle; children: ReactNode }) {
  const { colors, shadows } = useTheme();
  const still = useReducedMotion();
  return (
    <Animated.View
      style={[
        { position: 'absolute', left, top },
        !still && {
          animationName: { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -8 }] } }, animationDuration: '2.6s', animationDelay: late ? '-1.3s' : '0s',
          animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out',
        },
      ]}
    >
      <View
        style={[
          { gap: 2, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surface, boxShadow: shadows.slip, transform: [{ rotate: `${turn}deg` }] },
          look,
        ]}
      >
        {children}
      </View>
    </Animated.View>
  );
}

function Lot({ name, by, ...place }: { name: string; by: string; left: number; top: number; turn: number; late?: boolean }) {
  return (
    <Slip {...place}>
      <Text v="labelL">{name}</Text>
      <Text v="caption" color="muted">{t('von {by}', { by })}</Text>
    </Slip>
  );
}

function Score({ by, score, ...place }: { by: string; score: number; left: number; top: number; turn: number; late?: boolean }) {
  return (
    <Slip {...place} look={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
      <Avatar person={person(by)} size={32} />
      <Text v="numberL">{formatScore(score)}</Text>
    </Slip>
  );
}

function Stage({ mood, size = 208, bottom, children }: { mood: PottMood; size?: number; bottom: number; children: ReactNode }) {
  return (
    <View accessible={false} style={STAGE}>
      {children}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center' }}><Pott mood={mood} size={size} /></View>
    </View>
  );
}

/** Eine Funktion, damit die Texte in der gewählten Sprache kommen. */
export const makeSlides = () => [
  {
    title: t('Alle werfen\nein Restaurant\nin den Topf.'),
    text: t('Jede:r schlägt eins vor, das die anderen noch nicht kennen. Mit einem kurzen Plädoyer, warum.'),
    picture: (
      <Stage mood="hungry" bottom={28}>
        <Lot name="Jante" by="Bea" left={28} top={92} turn={-9} />
        <Lot name="Saigon Kitchen" by="Lucas" left={230} top={78} turn={7} late />
        <Lot name="Clichy" by="Cerell" left={140} top={46} turn={-2} />
      </Stage>
    ),
  },
  {
    title: t('Dann wird ausgelost.'),
    text: t('Ist der Topf zu, rührt Pott um und lost ein Restaurant aus. Wer es vorgeschlagen hat, kümmert sich um den Tisch.'),
    picture: (
      <Stage mood="stirring" bottom={20}>
        <Slip left={65} top={74} turn={-3} look={{ width: 260, gap: 6, paddingVertical: 18, paddingHorizontal: 20, borderRadius: 20 }}>
          <Text v="over" color="onAccentSoft">{t('Ausgelost')}</Text>
          <Text v="titleL">Broyhan Haus</Text>
          <Row gap={8}>
            <Avatar person={person('Lucas')} size={24} />
            <Text v="bodyS" color="muted">{t('{by} ist dran', { by: 'Lucas' })}</Text>
          </Row>
        </Slip>
      </Stage>
    ),
  },
  {
    title: t('Essen, bewerten,\naufdecken.'),
    text: t('Alle bewerten verdeckt. Sobald deine Note steht, siehst du, was die anderen vergeben haben.'),
    picture: (
      <Stage mood="thrilled" size={176} bottom={22}>
        <Slip left={87} top={68} look={{ width: 216, alignItems: 'center', gap: 4, paddingTop: 16, paddingBottom: 18, paddingHorizontal: 20, borderRadius: 20 }}>
          <Text v="over" color="muted">{t('Note der Gruppe')}</Text>
          <Text v="numberXl" color="accent" style={{ fontSize: 64, lineHeight: 64 }}>{formatScore(4.6)}</Text>
          <Stars value={4.5} size={20} gap={4} line="star" empty="star" />
        </Slip>
        <Score by="Bea" score={4.8} left={22} top={172} turn={-8} late />
        <Score by="Tom" score={4.4} left={264} top={162} turn={7} />
      </Stage>
    ),
  },
];
