import { View, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';

import { haptic } from './button';
import { Icon } from './icon';
import { Row } from './layout';
import { Text } from './text';
import { colors, type Color } from './theme';
import { formatScore } from '@/lib/format';

function Star({ fill, size, color, empty }: { fill: number; size: number; color: Color; empty: Color }) {
  return (
    <View style={{ width: size, height: size }}>
      <Icon name="star" size={size} color={empty} />
      <View style={{ position: 'absolute', width: size * fill, height: size, overflow: 'hidden' }}>
        <Icon name="star" size={size} color={color} filled />
      </View>
    </View>
  );
}

const fillOf = (value: number, index: number) => Math.min(1, Math.max(0, value - index));

export function Stars({ value, size = 16, gap = 2, color = 'star', empty = 'starEmpty' }: { value: number; size?: number; gap?: number; color?: Color; empty?: Color }) {
  return (
    <Row gap={gap} accessible accessibilityLabel={`${formatScore(value)} von 5 Sternen`}>
      {[0, 1, 2, 3, 4].map((i) => <Star key={i} fill={fillOf(value, i)} size={size} color={color} empty={empty} />)}
    </Row>
  );
}

const STAR = 44;

/** Fünf große Sterne in halben Schritten, zum Tippen und Wischen. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const pick = (event: GestureResponderEvent) => {
    const next = Math.min(5, Math.max(0.5, Math.ceil((event.nativeEvent.locationX / STAR) * 2) / 2));
    if (next !== value) {
      haptic('select');
      onChange(next);
    }
  };
  const step = (event: AccessibilityActionEvent) => {
    const change = event.nativeEvent.actionName === 'increment' ? 0.5 : -0.5;
    onChange(Math.min(5, Math.max(0.5, value + change)));
  };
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
      style={{ flexDirection: 'row', width: STAR * 5, height: STAR }}
    >
      <Row pointerEvents="none">
        {[0, 1, 2, 3, 4].map((i) => <Star key={i} fill={fillOf(value, i)} size={STAR} color="star" empty="starEmpty" />)}
      </Row>
    </View>
  );
}

const scoreSizes = { S: { height: 24, icon: 12, pad: 8, font: 13 }, M: { height: 30, icon: 13, pad: 10, font: 15 }, L: { height: 40, icon: 16, pad: 14, font: 20 } };

/** Note als Pille: ab 4,5 grün, ab 3,5 zart, darunter Sand. */
export function Score({ value, size = 'M' }: { value: number; size?: keyof typeof scoreSizes }) {
  const s = scoreSizes[size];
  const [bg, text, star]: Color[] = value >= 4.5 ? ['primary', 'onPrimary', 'accentOnDark'] : value >= 3.5 ? ['primarySoft', 'onPrimarySoft', 'onPrimarySoft'] : ['fill', 'text', 'text'];
  return (
    <Row
      gap={4}
      accessible
      accessibilityLabel={`Note ${formatScore(value)}`}
      style={{ height: s.height, alignSelf: 'center', paddingHorizontal: s.pad, borderRadius: 999, backgroundColor: colors[bg] }}
    >
      <Icon name="star" size={s.icon} color={star} filled />
      <Text v="numberM" color={text} maxFontSizeMultiplier={1.3} style={{ fontSize: s.font }}>{formatScore(value)}</Text>
    </Row>
  );
}
