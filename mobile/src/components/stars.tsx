import { useState } from 'react';
import { View, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { haptic } from './button';
import { Icon } from './icon';
import { Row } from './layout';
import { curve, once } from './motion';
import { Text } from './text';
import { colors, type Color } from './theme';
import { formatScore } from '@/lib/format';

const STAR = 'M12 2.8l2.8 5.7 6.3.9-4.55 4.45 1.07 6.25L12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9z';
/** Linke Hälfte, zur Mitte hin ohne Strich. */
const HALF = 'M12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9L12 2.8';
const STARS = [0, 1, 2, 3, 4];

const outline = { strokeWidth: 1.4, strokeLinejoin: 'round' } as const;

type StarsProps = { value: number; size?: number; gap?: number; color?: Color; line?: Color; empty?: Color };

/** Fünf Sterne in halben Schritten, abgerundet. */
export function Stars({ value, size = 16, gap = 0.7, color = 'star', line = 'starLine', empty = 'starEmpty' }: StarsProps) {
  const step = 24 + (gap / size) * 24;
  return (
    <Svg width={size * 5 + gap * 4} height={size} viewBox={`0 0 ${step * 4 + 24} 24`}>
      {STARS.map((i) => (
        <G key={i} x={i * step}>
          {value >= i + 1 ? (
            <Path d={STAR} fill={colors[color]} stroke={colors[line]} {...outline} />
          ) : (
            <>
              <Path d={STAR} fill="none" stroke={colors[empty]} {...outline} />
              {value >= i + 0.5 && <Path d={HALF} fill={colors[color]} stroke={colors[line]} {...outline} />}
            </>
          )}
        </G>
      ))}
    </Svg>
  );
}

const BIG = 44;
const GAP = 6;

/** Wie voll dieser Stern ist: leer, halb oder ganz. */
const filled = (value: number, star: number) => Math.min(1, Math.max(0, value - star));

/** Aus dem leeren Stern wächst er ganz heraus, aus dem halben nur noch ein Stück. */
const jump = (wasHalf: boolean, delay: number) => once({
  '0%': { opacity: wasHalf ? 1 : 0, transform: [{ scale: wasHalf ? 0.8 : 0.4 }, { rotate: wasHalf ? '0deg' : '-24deg' }], animationTimingFunction: curve(0.2, 0.8, 0.3, 1) },
  '55%': { opacity: 1, transform: [{ scale: 1.3 }, { rotate: '6deg' }], animationTimingFunction: 'ease-in-out' },
  '100%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] },
}, '0.36s', `${delay}s`);
const shrink = once({ from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: 0, transform: [{ scale: 0.5 }] } }, '0.16s');

/** Füllung eines großen Sterns, über seinem leeren Umriss. Springt auf, wenn sie dazukommt, und schrumpft weg, wenn sie geht. */
function Filling({ part, left, delay }: { part: number; left: number; delay: number }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState<{ part: number; shape: number; motion?: ReturnType<typeof once> }>({ part, shape: part });
  if (shown.part !== part) setShown({ part, shape: part || shown.part, motion: part > shown.part ? jump(shown.part > 0, delay) : part ? undefined : shrink });
  if (!shown.shape || (still && !part)) return null;
  return (
    <Animated.View key={part} style={[{ position: 'absolute', left }, !still && shown.motion]}>
      <Svg width={BIG} height={BIG} viewBox="0 0 24 24"><Path d={shown.shape === 1 ? STAR : HALF} fill={colors.star} stroke={colors.starLine} {...outline} /></Svg>
    </Animated.View>
  );
}

/** Funke, der zwischen zwei Zacken des letzten Sterns herausfliegt. */
const spark = (angle: number) => once({
  '0%': { opacity: 0, transform: [{ rotate: `${angle}deg` }, { translateY: -14 }, { scale: 1 }], animationTimingFunction: curve(0.1, 0.8, 0.3, 1) },
  '20%': { opacity: 1, transform: [{ rotate: `${angle}deg` }, { translateY: -18 }, { scale: 1 }], animationTimingFunction: curve(0.1, 0.8, 0.3, 1) },
  '100%': { opacity: 0, transform: [{ rotate: `${angle}deg` }, { translateY: -34 }, { scale: 0.4 }] },
}, '0.6s', '0.18s');

/** Fünf große Sterne in halben Schritten, zum Tippen und Wischen. Neue springen der Reihe nach auf, beim fünften sprühen Funken. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const still = useReducedMotion();
  /** Wert vor der letzten Änderung. */
  const [before, setBefore] = useState(value);
  const set = (next: number) => {
    const stars = Math.min(5, Math.max(0.5, next));
    if (stars === value) return;
    haptic('select');
    setBefore(value);
    onChange(stars);
  };
  const pick = ({ nativeEvent }: GestureResponderEvent) => {
    const star = Math.floor(nativeEvent.locationX / (BIG + GAP));
    set(star + (nativeEvent.locationX - star * (BIG + GAP) < BIG / 2 ? 0.5 : 1));
  };
  const step = ({ nativeEvent }: AccessibilityActionEvent) => set(value + (nativeEvent.actionName === 'increment' ? 0.5 : -0.5));
  return (
    <View
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={pick}
      onResponderMove={pick}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value ? `${formatScore(value)} Sterne` : 'noch nicht bewertet' }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={step}
      style={{ alignSelf: 'flex-start', marginLeft: -4 }}
    >
      <View pointerEvents="none">
        <Stars value={0} size={BIG} gap={GAP} />
        {STARS.map((i) => <Filling key={i} part={filled(value, i)} left={i * (BIG + GAP)} delay={Math.max(0, i - Math.ceil(before)) * 0.05} />)}
        {value === 5 && before < 5 && !still && STARS.map((i) => (
          <Animated.View key={i} style={[{ position: 'absolute', left: 4 * (BIG + GAP) + BIG / 2 - 2, top: BIG / 2 - 5, width: 4, height: 10, borderRadius: 2, backgroundColor: colors.star }, spark(36 + i * 72)]} />
        ))}
      </View>
    </View>
  );
}

const scoreSizes = { S: { height: 24, icon: 12, pad: 8, font: 13 }, M: { height: 30, icon: 13, pad: 10, font: 15 }, L: { height: 40, icon: 16, pad: 14, font: 20 } };

/** Note als Pille: ab 4,5 grün, ab 3,5 zart, darunter Sand. */
export function Score({ value, size = 'M', plain = false }: { value: number; size?: keyof typeof scoreSizes; /** Ohne Stern. */ plain?: boolean }) {
  const s = scoreSizes[size];
  const [bg, text, star]: Color[] = value >= 4.5 ? ['primary', 'onPrimary', 'accentOnDark'] : value >= 3.5 ? ['primarySoft', 'onPrimarySoft', 'onPrimarySoft'] : ['fill', 'text', 'text'];
  return (
    <Row
      gap={4}
      accessible
      accessibilityLabel={`Note ${formatScore(value)}`}
      style={{ height: s.height, alignSelf: 'center', paddingHorizontal: s.pad, borderRadius: 999, backgroundColor: colors[bg] }}
    >
      {!plain && <Icon name="star" size={s.icon} color={star} filled />}
      <Text v="numberM" color={text} maxFontSizeMultiplier={1.3} style={{ fontSize: s.font }}>{formatScore(value)}</Text>
    </Row>
  );
}
