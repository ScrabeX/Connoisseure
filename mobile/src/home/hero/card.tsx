import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic, RoundButton } from '@/components/button';
import { Row } from '@/components/layout';
import { OverPill } from '@/components/over-pill';
import { colors, shadows, type Color } from '@/components/theme';

const looks = {
  light: { bg: 'surface', pill: 'accentSoft', pillText: 'onAccentSoft' },
  paused: { bg: 'surface', pill: 'fill', pillText: 'text' },
  green: { bg: 'primary', pill: 'accent', pillText: 'onAccent' },
  dark: { bg: 'dark', pill: 'liveSoft', pillText: 'accentOnDark' },
  copper: { bg: 'accent', pill: 'dark', pillText: 'accentOnDark' },
} satisfies Record<string, { bg: Color; pill: Color; pillText: Color }>;

export type HeroLook = keyof typeof looks;

type HeroCardProps = {
  look: HeroLook;
  pill: string;
  /** Pulsierender Punkt: Das Festmahl läuft gerade. */
  live?: boolean;
  /** Ohne Rückseite gibt es keinen Knopf zum Umdrehen. */
  back?: ReactNode;
  children: ReactNode;
};

const HALF_TURN = 190;

/** Hauptkarte der Gruppe. Farbe und Pille zeigen die Phase, hinten steht, was man seltener braucht. */
export function HeroCard({ look, pill, live = false, back, children }: HeroCardProps) {
  const [flipped, setFlipped] = useState(false);
  const still = useReducedMotion();
  const angle = useSharedValue(0);
  const { bg, pill: pillColor, pillText } = looks[look];
  const onDark = look !== 'light' && look !== 'paused';

  const turn = () => {
    haptic('light');
    if (still) return setFlipped(!flipped);
    // Bis zur Kante drehen, Inhalt tauschen, auf der anderen Seite weiterdrehen.
    angle.value = withTiming(90, { duration: HALF_TURN, easing: Easing.in(Easing.quad) }, () => {
      scheduleOnRN(setFlipped, !flipped);
      angle.value = -90;
      angle.value = withTiming(0, { duration: HALF_TURN + 90, easing: Easing.out(Easing.back(1.4)) });
    });
  };
  const turning = useAnimatedStyle(() => ({ transform: [{ perspective: 1400 }, { rotateY: `${angle.value}deg` }] }));

  return (
    <Animated.View style={[{ borderRadius: 28, boxShadow: shadows.hero, backgroundColor: flipped ? colors.paper : colors[bg] }, turning]}>
      {flipped && <View style={{ position: 'absolute', top: 8, bottom: 8, left: 8, right: 8, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(31,77,58,0.22)' }} />}
      <View style={{ gap: 20, padding: 24 }}>
        <Row justify="space-between" gap={6} style={{ minHeight: 44 }}>
          {flipped ? (
            <OverPill label="Rückseite" bg="primarySoft" color="onPrimarySoft" />
          ) : (
            <OverPill label={pill} bg={pillColor} color={pillText} leading={live && <LiveDot />} />
          )}
          {back && (
            <RoundButton
              icon="flip"
              iconSize={20}
              label={flipped ? 'Zurück zur Vorderseite' : 'Karte umdrehen'}
              look={onDark && !flipped ? 'dark' : 'glass'}
              color={onDark && !flipped ? 'onDark' : 'text'}
              onPress={turn}
            />
          )}
        </Row>
        {flipped ? back : children}
      </View>
    </Animated.View>
  );
}

function LiveDot() {
  return (
    <View style={{ width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(242,169,139,0.3)' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentOnDark }} />
    </View>
  );
}
