import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion, type CSSAnimationKeyframes } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { haptic } from '@/components/button';
import { Row } from '@/components/layout';
import { LotPaper } from '@/components/lot-paper';
import { curve, once } from '@/components/motion';
import { Pott } from '@/components/pott';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, person } from '@/demo/data';
import { dayAndClock } from '@/demo/dates';
import { findRestaurant, useGroup, type Lot } from '@/demo/store';
import { t } from '@/lib/i18n';

const LIFTED = 500;
const LANDED = 975;
/** Nach dem Endbild bei 1,4 s bleibt noch Zeit zum Lesen. */
const HOME = 3000;

// Alle Bewegungen teilen sich eine Zeitleiste von fünf Sekunden, so stehen die Prozente auch im Design.
const move = (frames: CSSAnimationKeyframes) => once(frames, '5s');
const still = { transform: [{ translateY: 0 }] };

const paperY = move({
  '0%': { transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }], animationTimingFunction: curve(0.3, 0.1, 0.3, 1) },
  '10%': { transform: [{ translateY: -232 }, { scale: 0.36 }, { rotate: '-10deg' }], animationTimingFunction: curve(0.55, 0, 0.9, 0.55) },
  '19.5%': { transform: [{ translateY: -32 }, { scale: 0.13 }, { rotate: '26deg' }] },
  '100%': { transform: [{ translateY: -32 }, { scale: 0.13 }, { rotate: '26deg' }] },
});
const paperX = move({
  '0%': { transform: [{ translateX: 0 }], animationTimingFunction: curve(0.3, 0, 0.4, 1) },
  '10%': { transform: [{ translateX: 74 }], animationTimingFunction: curve(0.4, 0, 0.7, 1) },
  '19.5%': { transform: [{ translateX: 8 }] },
  '100%': { transform: [{ translateX: 8 }] },
});
const potRises = move({
  '0%': { transform: [{ translateY: 560 }], animationTimingFunction: curve(0.2, 0.8, 0.3, 1) },
  '9%': { transform: [{ translateY: -10 }], animationTimingFunction: 'ease-in-out' },
  '11.5%': still,
  '100%': still,
});
const potSquash = move({
  '0%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
  '18.5%': { transform: [{ scaleX: 1 }, { scaleY: 1 }], animationTimingFunction: 'ease-out' },
  '20.5%': { transform: [{ scaleX: 1.13 }, { scaleY: 0.84 }], animationTimingFunction: 'ease-in-out' },
  '23%': { transform: [{ scaleX: 0.95 }, { scaleY: 1.07 }] },
  '25.5%': { transform: [{ scaleX: 1.03 }, { scaleY: 0.98 }] },
  '28%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
  '100%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
});
const appear = (from: `${number}%`, to: `${number}%`, rise: number) =>
  move({
    '0%': { opacity: 0, transform: [{ translateY: rise }] },
    [from]: { opacity: 0, transform: [{ translateY: rise }], animationTimingFunction: curve(0.2, 0.9, 0.3, 1.2) },
    [to]: { opacity: 1, ...still },
    '100%': { opacity: 1, ...still },
  });
const title = appear('20%', '26%', 16);
const details = appear('22%', '28%', 12);
const joins = move({
  '0%': { transform: [{ scale: 0 }] },
  '24%': { transform: [{ scale: 0 }], animationTimingFunction: curve(0.2, 0.9, 0.3, 1.6) },
  '28.5%': { transform: [{ scale: 1 }] },
  '100%': { transform: [{ scale: 1 }] },
});
const splash = (x: number, y: number, turn: number) =>
  move({
    '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 14 }, { rotate: '0deg' }] },
    '19.5%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 14 }, { rotate: '0deg' }] },
    '21%': { opacity: 1, transform: [{ translateX: x * 0.3 }, { translateY: y * 0.5 }, { rotate: `${turn * 0.3}deg` }], animationTimingFunction: 'ease-out' },
    '30%': { opacity: 0, transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }] },
    '100%': { opacity: 0, transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }] },
  });
const scraps = [
  { left: -45, color: 'accent', motion: splash(-54, -62, -70) },
  { left: -13, color: 'lineStrong', motion: splash(-18, -92, 40) },
  { left: 17, color: 'accentSoft', motion: splash(26, -84, -30) },
  { left: 45, color: 'primary', motion: splash(62, -54, 80) },
] as const;

/** Einwurf: Der Zettel hebt ab und fällt in den Topf, der Deckel geht zu, dann geht es von selbst nach Hause. */
export function Drop({ lot }: { lot: Lot }) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const group = useGroup();
  const reduced = useReducedMotion();
  const [step, setStep] = useState<'lifting' | 'falling' | 'done'>(reduced ? 'done' : 'lifting');
  const shut = step === 'done';
  const animated = <T,>(motion: T) => (reduced ? undefined : motion);
  const inside = group.members.filter((name) => group.lots.includes(name));

  useEffect(() => {
    const timers = [
      setTimeout(() => setStep((now) => (now === 'done' ? now : 'falling')), LIFTED),
      setTimeout(() => {
        setStep('done');
        haptic('light');
      }, LANDED),
      setTimeout(() => router.dismissTo('/'), HOME),
    ];
    return () => timers.forEach(clearTimeout);
  }, [router]);

  return (
    <Pressable accessibilityLabel={t('Zur Startseite')} onPress={() => router.dismissTo('/')} style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.bg }}>
      <Animated.View style={[{ position: 'absolute', top: insets.top + 150, alignSelf: 'center' }, animated(potRises)]}>
        <Animated.View style={[{ transformOrigin: '50% 100%' }, animated(potSquash)]}>
          <Pott mood={shut ? 'full' : 'expecting'} size={250} />
        </Animated.View>
        {!reduced && scraps.map(({ left, color, motion }) => (
          <Animated.View key={left} style={[{ position: 'absolute', top: 84, left: 125 + left, width: 9, height: 12, borderRadius: 2, backgroundColor: colors[color] }, motion]} />
        ))}
      </Animated.View>

      {/* Beim Fallen endet der Ausschnitt am Topfrand, dahinter verschwindet der Zettel. */}
      {!shut && (
        <View style={[StyleSheet.absoluteFill, step === 'falling' && { bottom: undefined, height: insets.top + 250, overflow: 'hidden' }]}>
          <Animated.View style={[{ position: 'absolute', top: insets.top + 126, left: 16, right: 16 }, paperX]}>
            <Animated.View style={paperY}>
              <LotPaper round={group.round} restaurant={findRestaurant(lot.restaurantId)} plea={lot.plea} />
            </Animated.View>
          </Animated.View>
        </View>
      )}

      <View style={{ position: 'absolute', top: insets.top + 434, left: 16, right: 16, gap: 24, alignItems: 'center' }}>
        <Animated.View style={animated(title)}><Text v="display" center accessibilityRole="header">{t('Dein Los ist drin.')}</Text></Animated.View>
        <Animated.View style={[{ gap: 16, alignItems: 'center' }, animated(details)]}>
          <Row gap={8} style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            {[...inside, ...group.members.filter((name) => !inside.includes(name))].map((name) =>
              name === ME ? (
                <Animated.View key={name} style={animated(joins)}><Avatar person={person(name)} ring style={{ margin: -4 }} /></Animated.View>
              ) : (
                <Avatar key={name} person={person(name)} missing={!inside.includes(name)} />
              ),
            )}
          </Row>
          <Text v="bodyL"><Bold>{t('{count} von {count2}', { count: inside.length, count2: group.members.length })}</Bold>{t(' sind drin')}</Text>
          <Text v="bodyS" color="muted">{group.phase === 'collecting' ? t('Ändern kannst du es noch bis {when}.', { when: dayAndClock(group.deadline) }) : t('Dein Goldenes Ticket ist eingelöst.')}</Text>
        </Animated.View>
      </View>
    </Pressable>
  );
}
