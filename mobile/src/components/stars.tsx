import { View, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { haptic } from './button';
import { Icon } from './icon';
import { Row } from './layout';
import { Text } from './text';
import { colors, type Color } from './theme';
import { formatScore } from '@/lib/format';

const STAR = 'M12 2.8l2.8 5.7 6.3.9-4.55 4.45 1.07 6.25L12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9z';
/** Linke Hälfte, zur Mitte hin ohne Strich. */
const HALF = 'M12 17.1l-5.62 2.95 1.07-6.25L2.9 9.4l6.3-.9L12 2.8';

type StarsProps = { value: number; size?: number; gap?: number; color?: Color; line?: Color; empty?: Color };

/** Fünf Sterne in halben Schritten, abgerundet. */
export function Stars({ value, size = 16, gap = 0.7, color = 'star', line = 'starLine', empty = 'starEmpty' }: StarsProps) {
  const step = 24 + (gap / size) * 24;
  const outline = { strokeWidth: 1.4, strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size * 5 + gap * 4} height={size} viewBox={`0 0 ${step * 4 + 24} 24`}>
      {[0, 1, 2, 3, 4].map((i) => (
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

/** Fünf große Sterne in halben Schritten, zum Tippen und Wischen. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const set = (next: number) => {
    const stars = Math.min(5, Math.max(0.5, next));
    if (stars === value) return;
    haptic('select');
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
      <View pointerEvents="none"><Stars value={value} size={BIG} gap={GAP} /></View>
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
