import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { Button, haptic, RoundButton } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { curve, once } from '@/components/motion';
import { Pott } from '@/components/pott';
import { useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { listNames, ME, person } from '@/demo/data';
import { drawLot, findRestaurant, finishDraw, getGroup, inPlay, isAdmin } from '@/demo/store';
import { plural } from '@/lib/format';

const ROW = 96;
/** So viele Namen laufen vorbei, dann steht die Walze. */
const TURNS = 17;

const reel = { ...once({ from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -TURNS * ROW }] } }, '2.6s'), animationTimingFunction: curve(0.15, 0.55, 0.1, 1) };
const stir = {
  animationName: { '0%': { transform: [{ rotate: '-6deg' }] }, '50%': { transform: [{ rotate: '6deg' }] }, '100%': { transform: [{ rotate: '-6deg' }] } },
  animationDuration: '0.5s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out',
} as const;
const flip = {
  ...once({
    '0%': { opacity: 0, transform: [{ scale: 0.55 }, { rotate: '-14deg' }] },
    '70%': { opacity: 1, transform: [{ scale: 1.04 }, { rotate: '-1deg' }] },
    '100%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '-2deg' }] },
  }, '0.7s'),
  animationTimingFunction: curve(0.2, 0.8, 0.3, 1),
};
const stamp = {
  ...once({ from: { opacity: 0, transform: [{ rotate: '10deg' }, { scale: 1.8 }] }, to: { opacity: 1, transform: [{ rotate: '10deg' }, { scale: 1 }] } }, '0.35s', '0.55s'),
  animationTimingFunction: curve(0.3, 1.4, 0.5, 1),
};
const rise = { ...once({ from: { opacity: 0, transform: [{ translateY: 10 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, '0.5s', '0.8s'), animationTimingFunction: 'ease-out' } as const;
const confetti = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2 + 0.3;
  const far = 120 + (i % 4) * 28;
  const flight = once({
    from: { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }] },
    to: { opacity: 0, transform: [{ translateX: Math.cos(angle) * far }, { translateY: Math.sin(angle) * far * 0.9 }, { rotate: `${(i % 2 ? 1 : -1) * (180 + i * 25)}deg` }] },
  }, '1.3s', '0.25s');
  return { color: [colors.accent, colors.accentSoft, colors.surface, colors.accentOnDark, colors.ticket][i % 5], flight: { ...flight, animationTimingFunction: curve(0.1, 0.7, 0.3, 1) } };
});

/** Was sich während der Ziehung nicht ändern soll, auch wenn die Gruppe dahinter schon weiter ist. */
function prepare() {
  const group = getGroup();
  const drawn = drawLot();
  const players = inPlay(group);
  const by = group.cancelled?.by;
  const waiting = group.lots.filter((name) => !players.includes(name));
  const paused = by && waiting.includes(by) ? `${by === ME ? 'Dein Los' : `Das Los von ${by}`} setzt diesmal aus. ` : '';
  const start = players.indexOf(drawn.by) - TURNS + players.length * TURNS;
  return {
    drawn,
    names: Array.from({ length: TURNS + 1 }, (_, i) => players[(start + i) % players.length]),
    title: `Runde ${group.round} · Festmahl ${group.done.length + 1}`,
    lots: group.lots.length,
    text: `${whoWaits(waiting.filter((name) => name !== by), group.date)}${paused}Im Spiel: ${players.map((name) => (name === ME ? 'du' : name)).join(', ')}.`,
    live: !isAdmin(group),
  };
}

function whoWaits(names: string[], date: Date) {
  if (names.length === 0) return '';
  const me = names.includes(ME);
  const verb = names.length > 1 ? (me ? 'könnt' : 'können') : me ? 'kannst' : 'kann';
  const who = me && names.length === 1 ? 'Du' : listNames([...names.filter((name) => name !== ME), ...(me ? ['du'] : [])]);
  return `${who} ${verb} am ${date.getDate()}. nicht, ${names.length > 1 ? 'die Lose warten' : `${me ? 'dein' : 'das'} Los wartet`}. `;
}

export default function DrawScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [{ drawn, names, title, lots, text, live }] = useState(prepare);
  const [step, setStep] = useState<'ready' | 'turning' | 'drawn'>(live ? 'turning' : 'ready');
  const mine = drawn.by === ME;

  useEffect(() => {
    if (step === 'turning') {
      const timer = setTimeout(() => setStep('drawn'), reduced ? 50 : 2900);
      return () => clearTimeout(timer);
    }
    if (step === 'drawn') {
      haptic('success');
      finishDraw(drawn);
    }
  }, [step, reduced, drawn]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16), overflow: 'hidden', backgroundColor: colors.dark, backgroundImage: 'radial-gradient(70% 40% at 50% 42%, rgba(242,169,139,0.16) 0%, rgba(242,169,139,0) 70%)' }}>
      <StatusBar style="light" />
      {step === 'ready' && <RoundButton icon="close" label="Schließen" look="dark" color="onDark" onPress={back} style={{ position: 'absolute', zIndex: 1, top: insets.top, left: 16 }} />}
      <Col flex={1} gap={24} align="center" justify="center" style={{ paddingHorizontal: 24 }}>
        {step === 'ready' && (
          <>
            <Pott mood="curious" size={180} />
            <Text v="over" color="accentOnDark">{title}</Text>
            <Text v="display" color="onDark" center accessibilityRole="header">{plural(lots, 'Los', 'Lose')} im Topf.</Text>
            <Text color="onDark" center style={{ opacity: 0.85 }}>{text}</Text>
          </>
        )}
        {step === 'turning' && (
          <Col gap={20} align="center" style={{ alignSelf: 'stretch' }}>
            <Text v="over" color="accentOnDark">{title}</Text>
            <Text v="display" color="onDark" center accessibilityRole="header">Wer ist dran?</Text>
            <View accessible accessibilityLabel="Die Lose drehen sich" style={{ alignSelf: 'stretch', height: ROW, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: '#382F31', overflow: 'hidden' }}>
              <Animated.View style={!reduced && reel}>
                {names.map((name, i) => (
                  <Row key={i} gap={14} justify="center" style={{ height: ROW }}>
                    <Avatar person={person(name)} size={48} />
                    <Text v="display" color="onDark">{name === ME ? 'Du' : name}</Text>
                  </Row>
                ))}
              </Animated.View>
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 25, backgroundImage: 'linear-gradient(#382F31, rgba(56,47,49,0))' }} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 25, backgroundImage: 'linear-gradient(rgba(56,47,49,0), #382F31)' }} />
            </View>
            <Animated.View style={!reduced && stir}><Pott mood="stirring" size={160} /></Animated.View>
            <Text v="voice" color="onDark" style={{ opacity: 0.85 }}>Es wird gerührt …</Text>
          </Col>
        )}
        {step === 'drawn' && (
          <Col gap={28} align="center" style={{ alignSelf: 'stretch' }}>
            {!reduced && confetti.map(({ color, flight }, i) => (
              <Animated.View key={i} style={[{ position: 'absolute', left: '50%', top: 92, width: 10, height: 16, marginLeft: -5, borderRadius: 2, backgroundColor: color }, flight]} />
            ))}
            <Animated.View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={mine ? 'Du bist dran!' : `${drawn.by} ist dran!`}
              style={[{ width: 272, gap: 10, paddingTop: 28, paddingBottom: 26, paddingHorizontal: 24, alignItems: 'center', borderRadius: 24, backgroundColor: colors.surface, boxShadow: '0 30px 60px -20px rgba(0,0,0,0.6)' }, reduced ? { transform: [{ rotate: '-2deg' }] } : flip]}
            >
              <Avatar person={person(drawn.by)} size={64} />
              <Text v="display" center numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 56, lineHeight: 58 }}>{mine ? 'Du' : drawn.by}</Text>
              <Text v="voiceL" color="primary">{mine ? 'bist dran!' : 'ist dran!'}</Text>
              <Animated.View style={[{ position: 'absolute', top: 18, right: -14, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 6, backgroundColor: colors.accent, boxShadow: shadows.pin }, reduced ? { transform: [{ rotate: '10deg' }] } : stamp]}>
                <Text v="titleS" color="onAccent" style={{ fontSize: 14, lineHeight: 17, letterSpacing: 2 }}>AUSGELOST</Text>
              </Animated.View>
            </Animated.View>
            <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'stretch', maxWidth: 330 }, !reduced && rise]}>
              <View style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.liveSoft }}><Pott mood="thrilled" size={76} /></View>
              <Col gap={4} flex={1}>
                <Text v="over" color="accentOnDark">{mine ? 'Dein' : 'Der'} Vorschlag</Text>
                <Name v="titleM" room={(screen) => Math.min(330, screen - 48) - 102} color="onDark">{findRestaurant(drawn.restaurantId).name}</Name>
                <Text v="voiceS" color="onDark" style={{ opacity: 0.85 }}>„{drawn.plea}“</Text>
              </Col>
            </Animated.View>
          </Col>
        )}
      </Col>
      <View style={{ paddingTop: 12, paddingHorizontal: 16 }}>
        {step === 'ready' && <Button variant="accent" icon="shuffle" label="Jetzt auslosen" onPress={() => setStep('turning')} />}
        {step === 'turning' && <Button size={48} variant="textLight" label="Überspringen" onPress={() => setStep('drawn')} />}
        {step === 'drawn' && <Button variant="accent" label="Weiter" onPress={() => router.dismissTo('/')} />}
      </View>
    </View>
  );
}
