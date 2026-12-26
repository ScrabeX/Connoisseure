import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { haptic } from '@/components/button';
import { Row } from '@/components/layout';
import { curve, once } from '@/components/motion';
import { Pott } from '@/components/pott';
import { Text } from '@/components/text';
import { light, MAX_WIDTH, ThemeContext } from '@/components/theme';
import { howManyRated, ME, person, totalScore } from '@/demo/data';
import { feastDetails } from '@/demo/history';
import { findRestaurant, useGroup } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

// Eine dunkle Bühne, in beiden Darstellungen dieselbe.
const { colors } = light;

// Gezeichnet auf 390 × 844. Pott steht unten in der Mitte, aus seiner Öffnung fliegen die Noten der anderen an ihre Plätze.
const WIDTH = 390, HEIGHT = 844;
const OPENING = [195, 470];
const places = [[68, 372], [195, 318], [322, 372]];

const appear = once({ from: { opacity: 0 }, to: { opacity: 1 } }, '0.4s');
const vanish = once({ from: { opacity: 1 }, to: { opacity: 0 } }, '0.4s');
const pottIn = once({
  from: { opacity: 0, transform: [{ translateY: 240 }, { scale: 0.6 }], animationTimingFunction: curve(0.2, 0.9, 0.3, 1.2) },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
}, '0.42s');
const pottOut = once({
  from: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], animationTimingFunction: curve(0.5, 0, 0.75, 0) },
  to: { opacity: 0, transform: [{ translateY: 60 }, { scale: 0.6 }] },
}, '0.35s');
const rise = once({
  from: { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.7 }], animationTimingFunction: curve(0.2, 0.8, 0.3, 1) },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
}, '0.55s');
const pop = once({
  '0%': { opacity: 0, transform: [{ scale: 0.6 }] },
  '70%': { opacity: 1, transform: [{ scale: 1.05 }] },
  '100%': { opacity: 1, transform: [{ scale: 1 }] },
}, '0.3s');
const flyOut = ([x, y]: number[], order: number) =>
  once({
    '0%': { opacity: 0, transform: [{ translateX: OPENING[0] - x }, { translateY: OPENING[1] - y }, { scale: 0.3 }], animationTimingFunction: curve(0.2, 0.9, 0.3, 1.25) },
    '55%': { opacity: 1 },
    '100%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
  }, '0.6s', `${order * 0.08}s`);

type Step = 'enter' | 'open' | 'score' | 'leave';

/** Nach dem Bewerten: Pott deckt auf, was die anderen vergeben haben. Läuft von selbst, ein Tipp kürzt ab. Mit `feast` ist das Festmahl zu Ende, dann geht es danach auf seine Seite. */
export default function RevealScreen() {
  const router = useRouter();
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const { feast: id } = useLocalSearchParams<{ feast?: string }>();
  const feast = feastDetails(useGroup(), id);
  const [step, setStep] = useState<Step>(still ? 'leave' : 'enter');

  useEffect(() => {
    if (step === 'leave') {
      const timer = setTimeout(() => (id ? router.replace(`/feast/${id}`) : router.dismissTo('/')), still ? 0 : 400);
      return () => clearTimeout(timer);
    }
    const next = { enter: ['open', 500], open: ['score', 650], score: ['leave', 1350] } as const;
    const [to, wait] = next[step];
    const timer = setTimeout(() => {
      if (to === 'open') haptic('success');
      setStep(to);
    }, wait);
    return () => clearTimeout(timer);
  }, [router, step, id, still]);

  if (!feast || still) return null;
  const members = feast.reviews.filter((review) => !review.guest);
  const others = members.filter((review) => review.by !== ME).slice(-places.length);
  const first = others.length === 0;
  const spots = others.length === 2 ? [places[0], places[2]] : others.length === 1 ? [places[1]] : places;
  const open = step !== 'enter';
  const leaving = step === 'leave';
  const width = Math.min(window.width, MAX_WIDTH);
  const scale = Math.min(1, width / WIDTH, window.height / HEIGHT);

  return (
    <ThemeContext value={light}>
      <Pressable accessibilityLabel={t('Überspringen')} onPress={() => setStep('leave')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <StatusBar style="light" />
        <Animated.View style={[{ position: 'absolute', width: '100%', height: '100%', backgroundColor: '#121A16' }, leaving ? vanish : appear]} />
        <View style={{ width: WIDTH, height: HEIGHT, transform: [{ scale }] }}>
          <Animated.View style={[{ position: 'absolute', width: WIDTH, height: HEIGHT }, leaving ? vanish : appear]}>
            <View style={{ position: 'absolute', left: 55, top: 360, width: 280, height: 280, backgroundImage: 'radial-gradient(140px 140px at 50% 50%, rgba(242,169,139,0.26), rgba(242,169,139,0))' }} />
            {(step === 'score' || leaving) && (
              <Animated.View accessibilityRole="alert" style={[{ position: 'absolute', left: 16, right: 16, top: first ? 180 : 100, gap: 4, alignItems: 'center' }, rise]}>
                <Text v="over" color="onDarkMuted" center>{findRestaurant(feast.restaurantId).name} · {id ? t('Gruppennote') : t('Zwischenstand')}</Text>
                <Text v="number80" color="accentOnDark" maxFontSizeMultiplier={1} style={{ fontSize: 104, lineHeight: 94 }}>{formatScore(feast.score)}</Text>
                <Text color="onDarkMuted">{howManyRated(members.length, feast.attending?.length ?? members.length)}</Text>
              </Animated.View>
            )}
            {open && others.map((review, i) => (
              <Animated.View key={review.by} style={[{ position: 'absolute', left: spots[i][0] - 52, top: spots[i][1] - 22, width: 104, gap: 6, alignItems: 'center' }, flyOut(spots[i], i)]}>
                <Row gap={8} style={{ height: 44, paddingLeft: 6, paddingRight: 14, borderRadius: 22, backgroundColor: colors.surface, boxShadow: '0 10px 24px -8px rgba(0,0,0,0.5)' }}>
                  <Avatar person={person(review.by)} size={32} />
                  <Text v="numberL" maxFontSizeMultiplier={1}>{formatScore(totalScore(review.scores, feast.weights))}</Text>
                </Row>
                <Text v="labelS" color="onDarkMuted">{review.by}</Text>
              </Animated.View>
            ))}
            {open && (
              <Animated.View style={[{ position: 'absolute', left: 286, top: 500, maxWidth: 96, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, transformOrigin: '12px 100%' }, pop]}>
                <View style={{ position: 'absolute', left: -4, top: 14, width: 10, height: 10, backgroundColor: colors.surface, transform: [{ rotate: '45deg' }] }} />
                <Text v="voiceS">{first ? t('„Du legst vor!“') : t('„Voilà!“')}</Text>
              </Animated.View>
            )}
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 95, top: 400 }, leaving ? pottOut : pottIn]}><Pott mood={open ? 'revealing' : 'curious'} size={200} /></Animated.View>
        </View>
      </Pressable>
    </ThemeContext>
  );
}
