import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type CSSAnimationKeyframes } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { haptic } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { curve, once, startOf } from '@/components/motion';
import { Text } from '@/components/text';
import { light } from '@/components/theme';
import { t } from '@/lib/i18n';

const { colors } = light;

const WIDTH = 320;
const HEIGHT = 190;
/** Hier verläuft der Riss. */
const TEAR = 228;
/** So weit muss der Finger ziehen. */
const PULL = 140;
const LINE = 'rgba(35,26,29,0.35)';

const zigzag = Array.from({ length: 21 }, (_, i) => `L${TEAR + (i % 2 ? 5 : 0)} ${i * 9.5}`).join('');
const parts = {
  left: {
    shape: `M0 0${zigzag}H0V109A14 14 0 0 0 0 81Z`,
    line: 'M232 10.5H22.5a12 12 0 0 0-12 12v145a12 12 0 0 0 12 12H232',
    gradient: { x1: -15.5, y1: 33, x2: 249.5, y2: 157 },
    stops: [['0', '#DE9F33'], ['0.42', '#F2C870'], ['0.58', colors.ticket], ['1', '#D3922A']],
  },
  right: {
    shape: `M${WIDTH} 0${zigzag}H${WIDTH}V109A14 14 0 0 1 ${WIDTH} 81Z`,
    line: 'M233 10.5H297.5a12 12 0 0 1 12 12v145a12 12 0 0 1-12 12H233',
    gradient: { x1: 194, y1: 59, x2: 348, y2: 131 },
    stops: [['0', '#E8B14C'], ['0.5', colors.ticket], ['1', '#D3922A']],
  },
};

function Paper({ side, children }: { side: keyof typeof parts; children: ReactNode }) {
  const { shape, line, gradient, stops } = parts[side];
  return (
    <>
      <Svg width={WIDTH} height={HEIGHT}>
        <Defs>
          <LinearGradient id={`ticket-${side}`} gradientUnits="userSpaceOnUse" {...gradient}>
            {stops.map(([offset, color]) => <Stop key={offset} offset={offset} stopColor={color} />)}
          </LinearGradient>
        </Defs>
        <Path d={shape} fill={`url(#ticket-${side})`} />
        <Path d={line} fill="none" stroke={LINE} />
        {side === 'right' && <Path d={`M${zigzag.slice(1)}`} fill="none" stroke={LINE} strokeWidth={1.5} strokeDasharray="3 8" />}
      </Svg>
      {children}
    </>
  );
}

const flyIn = {
  ...once({
    '0%': { opacity: 0, transform: [{ translateX: 170 }, { translateY: -280 }, { rotate: '30deg' }, { scale: 0.45 }] },
    '65%': { opacity: 1, transform: [{ translateX: -6 }, { translateY: 8 }, { rotate: '-6deg' }, { scale: 1.03 }] },
    '100%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '-4deg' }, { scale: 1 }] },
  }, '0.95s'),
  animationTimingFunction: curve(0.2, 0.9, 0.3, 1),
};
const loop = (animationName: CSSAnimationKeyframes, animationDuration: `${number}s`, animationDelay: `${number}s`) =>
  ({ ...startOf(animationName), animationName, animationDuration, animationDelay, animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' }) as const;
const float = { ...loop({ from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -6 }] } }, '2.4s', '1.1s'), animationDirection: 'alternate' } as const;
const shine = loop({
  '0%': { transform: [{ translateX: -84 }, { skewX: '-18deg' }] },
  '60%': { transform: [{ translateX: 200 }, { skewX: '-18deg' }] },
  '100%': { transform: [{ translateX: 200 }, { skewX: '-18deg' }] },
}, '3.2s', '1s');
const finger = loop({
  '0%': { opacity: 0, transform: [{ translateY: -6 }, { scale: 0.8 }] },
  '12%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
  '70%': { opacity: 1, transform: [{ translateY: 152 }, { scale: 1 }] },
  '85%': { opacity: 0, transform: [{ translateY: 158 }, { scale: 0.9 }] },
  '100%': { opacity: 0, transform: [{ translateY: 158 }, { scale: 0.9 }] },
}, '1.8s', '0.2s');
const track = loop({
  '0%': { opacity: 0.9, transform: [{ scaleY: 0 }] },
  '10%': { opacity: 0.9, transform: [{ scaleY: 0 }] },
  '70%': { opacity: 0.9, transform: [{ scaleY: 1 }] },
  '100%': { opacity: 0, transform: [{ scaleY: 1 }] },
}, '1.8s', '0.2s');
const fadeIn = once({ from: { opacity: 0 }, to: { opacity: 1 } }, '0.4s');

const scraps = Array.from({ length: 14 }, (_, i) => {
  const angle = -Math.PI / 2 + (i - 6.5) * 0.32;
  const x = Math.cos(angle) * (60 + (i % 3) * 30);
  const y = Math.sin(angle) * 50 + 80 + (i % 4) * 14;
  const turn = (i % 2 ? 1 : -1) * (120 + i * 30);
  return {
    color: ['#E2A63B', '#F2C870', '#D3922A', '#F6E3B8'][i % 4],
    motion: {
      ...once({
        '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }] },
        '10%': { opacity: 1 },
        '100%': { opacity: 0, transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }] },
      }, '1.4s', '0.3s'),
      animationTimingFunction: curve(0.2, 0.6, 0.4, 1),
    },
  };
});

/** Das Ticket reißt, sobald der Finger weit genug gezogen hat. `torn` von außen geht auch, für alle, die nicht wischen können. */
export function GoldenTicket({ round, purpose, torn, onTear }: { round: number; purpose: string; torn: boolean; onTear: () => void }) {
  const reduced = useReducedMotion();
  const start = useRef<{ x: number; y: number }>(undefined);
  const [touched, setTouched] = useState(false);
  const [cue, setCue] = useState(false);
  const pull = useSharedValue(0);
  const fall = useSharedValue(0);

  // Wer nichts tut, sieht nach kurzer Zeit, wie es geht.
  useEffect(() => {
    if (torn || touched) return;
    const timer = setTimeout(() => {
      setCue(true);
      if (!reduced) pull.set(withDelay(200, withRepeat(withSequence(withTiming(0.3, { duration: 150 }), withTiming(0, { duration: 350 })), 2)));
    }, 2800);
    return () => clearTimeout(timer);
  }, [torn, touched, reduced, pull]);

  useEffect(() => {
    if (!torn) return;
    haptic('success');
    const timing = { duration: 900, easing: Easing.bezier(0.5, 0, 0.3, 1) };
    pull.set(withTiming(1, timing));
    fall.set(withTiming(1, timing));
  }, [torn, pull, fall]);

  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -30 * fall.get() }, { translateY: 40 * fall.get() }, { rotate: `${-7 * (pull.get() + fall.get())}deg` }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: 44 * fall.get() }, { translateY: 56 * fall.get() }, { rotate: `${9 * (pull.get() + fall.get())}deg` }] }));

  const grab = ({ nativeEvent }: GestureResponderEvent) => {
    start.current = { x: nativeEvent.pageX, y: nativeEvent.pageY };
    pull.set(0);
    setCue(false);
    setTouched(true);
  };
  const tug = ({ nativeEvent }: GestureResponderEvent) => {
    if (!start.current) return;
    const far = Math.max(Math.abs(nativeEvent.pageX - start.current.x), Math.abs(nativeEvent.pageY - start.current.y)) / PULL;
    pull.set(Math.min(1, far));
    if (far >= 1) {
      start.current = undefined;
      onTear();
    }
  };
  const release = () => {
    if (!start.current) return;
    start.current = undefined;
    if (pull.get() >= 0.7) return onTear();
    pull.set(withTiming(0, { duration: 350, easing: Easing.bezier(0.3, 1.4, 0.5, 1) }));
    setTouched(false);
  };

  return (
    <View style={{ width: WIDTH, height: HEIGHT }}>
      {torn && !reduced && scraps.map(({ color, motion }, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: TEAR - 4, top: 91, width: 8, height: 8, borderRadius: 1, backgroundColor: color }, motion]} />
      ))}
      <Animated.View
        accessibilityLabel={t('Goldenes Ticket, Runde {round}, gilt einmal', { round })}
        onStartShouldSetResponder={() => !torn}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grab}
        onResponderMove={tug}
        onResponderRelease={release}
        onResponderTerminate={release}
        style={[StyleSheet.absoluteFill, !reduced && !touched && !torn && float]}
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, reduced ? { transform: [{ rotate: '-4deg' }] } : flyIn]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [TEAR, HEIGHT, 0] }, left]}>
            <Paper side="left">
              {!reduced && (
                <View style={{ position: 'absolute', left: 14, top: 0, bottom: 0, width: TEAR - 14, overflow: 'hidden' }}>
                  <Animated.View style={[{ position: 'absolute', top: -20, bottom: -20, left: 0, width: 60, backgroundImage: 'linear-gradient(90deg, rgba(255,250,235,0), rgba(255,250,235,0.55), rgba(255,250,235,0))' }, shine]} />
                </View>
              )}
              <Col justify="space-between" style={{ position: 'absolute', left: 30, top: 28, width: 190, bottom: 26 }}>
                <Text v="over" style={{ fontSize: 10, letterSpacing: 2.2 }}>{t('Runde {round}', { round })}</Text>
                <Text v="voiceL" maxFontSizeMultiplier={1} style={{ fontSize: 36, lineHeight: 36, letterSpacing: -0.36 }}>{t('Goldenes\nTicket')}</Text>
                <Text v="caption" maxFontSizeMultiplier={1}>{t('Gilt einmal: {purpose}', { purpose })}</Text>
              </Col>
            </Paper>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [TEAR, HEIGHT, 0] }, right]}>
            <Paper side="right">
              <Col gap={6} align="center" justify="center" style={{ position: 'absolute', left: TEAR + 8, right: 18, top: 0, bottom: 0 }}>
                <Icon name="star" size={34} filled />
                <Text v="titleM" maxFontSizeMultiplier={1} style={{ fontSize: 26, lineHeight: 28 }}>1×</Text>
              </Col>
            </Paper>
          </Animated.View>
          {cue && !torn && (
            <View style={{ position: 'absolute', left: TEAR - 11, top: 12, width: 24, height: 176 }}>
              <Animated.View style={[{ position: 'absolute', left: 11, top: 12, width: 2, height: 152, borderRadius: 2, backgroundColor: colors.onDark, boxShadow: '0 0 8px rgba(255,255,255,0.9)', transformOrigin: '50% 0%' }, !reduced && track]} />
              <Animated.View
                style={[
                  { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.dark, backgroundColor: 'rgba(255,255,255,0.95)', boxShadow: '0 0 0 7px rgba(255,255,255,0.28), 0 8px 16px rgba(0,0,0,0.45)' },
                  !reduced && finger,
                ]}
              />
            </View>
          )}
        </Animated.View>
      </Animated.View>
      {cue && !torn && (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -20, right: -20, top: HEIGHT + 24, alignItems: 'center' }, !reduced && fadeIn]}>
          <Row gap={8} style={{ minHeight: 34, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 17, backgroundColor: '#33261F' }}>
            <Icon name="down" size={16} color="accentOnDark" />
            <Text v="labelS" color="accentOnDark">{t('Mit dem Finger am Riss entlang wischen')}</Text>
          </Row>
        </Animated.View>
      )}
    </View>
  );
}
