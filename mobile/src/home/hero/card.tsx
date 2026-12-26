import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptic, RoundButton } from '@/components/button';
import { Row } from '@/components/layout';
import { OverPill } from '@/components/over-pill';
import { type Color, useTheme } from '@/components/theme';
import { t } from '@/lib/i18n';

const looks = {
  light: { bg: 'surface', pill: 'accentSoft', pillText: 'onAccentSoft' },
  paused: { bg: 'surface', pill: 'fill', pillText: 'text' },
  green: { bg: 'heroGreen', pill: 'accent', pillText: 'onAccent' },
  dark: { bg: 'live', pill: 'liveSoft', pillText: 'accentOnDark' },
  copper: { bg: 'heroCopper', pill: 'dark', pillText: 'accentOnDark' },
} satisfies Record<string, { bg: Color; pill: Color; pillText: Color }>;

const card: ViewStyle = { gap: 20, padding: 24, borderRadius: 28 };

type HeroCardProps = {
  look: keyof typeof looks;
  pill: string;
  /** Pulsierender Punkt: Das Festmahl läuft gerade. */
  live?: boolean;
  /** Ohne Rückseite gibt es keinen Knopf zum Umdrehen. */
  back?: ReactNode;
  children: ReactNode;
};

/** Unterwegs weicht die Karte etwas zurück, sonst käme ihre vordere Kante über das, was daneben steht. */
const turned = (angle: number, side: number) => {
  'worklet';
  return [{ perspective: 1400 }, { scale: 1 - 0.1 * Math.sin((angle * Math.PI) / 180) }, { rotateY: `${angle - side}deg` }];
};

/** Hauptkarte der Gruppe. Farbe und Pille zeigen die Phase, hinten steht, was man seltener braucht. Die Vorderseite gibt die Größe vor. */
export function HeroCard({ look, pill, live = false, back, children }: HeroCardProps) {
  const { colors, shadows } = useTheme();
  const [flipped, setFlipped] = useState(false);
  const still = useReducedMotion();
  const angle = useSharedValue(0);
  const { bg, pill: pillColor, pillText } = looks[look];
  const onDark = look !== 'light' && look !== 'paused';

  const turn = () => {
    haptic('light');
    setFlipped(!flipped);
    const to = flipped ? 0 : 180;
    angle.set(still ? to : withTiming(to, { duration: 600, easing: Easing.bezier(0.45, 0, 0.2, 1) }));
  };
  // Beide Seiten sind immer da und drehen sich zusammen. An der Kante wechselt, welche man sieht.
  const front = useAnimatedStyle(() => ({ opacity: angle.value < 90 ? 1 : 0, transform: turned(angle.value, 0) }));
  const rear = useAnimatedStyle(() => ({ opacity: angle.value < 90 ? 0 : 1, transform: turned(angle.value, 180) }));
  const side = (shown: boolean) => ({ 'aria-hidden': !shown, pointerEvents: shown ? 'auto' : 'none' }) as const;

  return (
    <View>
      <Animated.View {...side(!flipped)} style={[card, { backgroundColor: colors[bg], boxShadow: shadows[look === 'dark' ? 'live' : 'hero'] }, front]}>
        <Row justify="space-between" gap={6} style={{ minHeight: 44 }}>
          <OverPill label={pill} bg={pillColor} color={pillText} leading={live && <LiveDot />} />
          {back && <RoundButton icon="flip" iconSize={20} label={t('Karte umdrehen')} look={onDark ? 'dark' : 'glass'} color={onDark ? 'onDark' : 'text'} onPress={turn} />}
        </Row>
        {children}
      </Animated.View>
      {back && (
        <Animated.View {...side(flipped)} style={[card, StyleSheet.absoluteFill, { gap: 16, backgroundColor: colors.paper, boxShadow: shadows.hero }, rear]}>
          <View style={{ position: 'absolute', top: 8, bottom: 8, left: 8, right: 8, borderRadius: 22, borderWidth: 1, borderColor: colors.primary, opacity: 0.22 }} />
          <Row justify="space-between" gap={6} style={{ minHeight: 44 }}>
            <OverPill label={t('Rückseite')} bg="primarySoft" color="onPrimarySoft" />
            <RoundButton icon="flip" iconSize={20} label={t('Zurück zur Vorderseite')} look="glass" color="text" onPress={turn} />
          </Row>
          {back}
        </Animated.View>
      )}
    </View>
  );
}

function LiveDot() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(242,169,139,0.3)' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentOnDark }} />
    </View>
  );
}
