import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Row, Col } from './layout';
import { once, softCurve } from './motion';
import { Text } from './text';
import { type Color, useTheme } from './theme';
import { categories, defaultWeights, type Scores } from '@/demo/data';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

/** „×3“ oder „zählt ×3“ neben einer Kategorie, die mehr oder weniger zählt als die anderen. */
export function WeightBadge({ weight, long = false }: { weight: number; long?: boolean }) {
  const { colors } = useTheme();
  if (weight === 1) return null;
  return (
    <View style={{ height: 24, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.accentSoft }}>
      <Text v="labelS" color="onAccentSoft">{weight === 0 ? (long ? t('zählt nicht') : t('nicht')) : long ? t('zählt ×{weight}', { weight }) : `×${weight}`}</Text>
    </View>
  );
}

export function BigScore({ label, value, color = 'accentOnDark', muted = 'onDarkMuted', children }: { label: string; value: number; color?: Color; muted?: Color; children?: ReactNode }) {
  return (
    <Row align="flex-end" justify="space-between" gap={12}>
      <Col gap={4}>
        <Text v="over" color={muted}>{label}</Text>
        <Row align="baseline" gap={6} accessible accessibilityLabel={t('{score} von 5', { score: formatScore(value) })}>
          <Text v="number80" color={color} style={{ lineHeight: 72 }}>{formatScore(value)}</Text>
          <Text color={muted}>{t('von 5')}</Text>
        </Row>
      </Col>
      {children}
    </Row>
  );
}

/** „Deine Note 4,4“ neben der großen Zahl. */
export function OwnScore({ value }: { value: number }) {
  return (
    <Row gap={6} style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)' }}>
      <Text v="bodyS" color="onDarkMuted">{t('Deine Note')}</Text>
      <Text v="numberM" color="onDark">{formatScore(value)}</Text>
    </Row>
  );
}

/** Füllung eines Balkens. Sie wächst, wenn der Balken erscheint, einer nach dem anderen. */
export function Fill({ share, color, order = 0 }: { share: number; color: Color; /** Der wievielte Balken der Reihe. */ order?: number }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const width = `${share * 100}%` as const;
  return (
    <Animated.View
      style={[
        { width, height: '100%', borderRadius: 5, backgroundColor: colors[color] },
        !still && { ...once({ from: { width: '0%' }, to: { width } }, '0.7s', `${order * 0.06}s`), animationTimingFunction: softCurve },
      ]}
    />
  );
}

export function CategoryBars({ scores, weights = defaultWeights, onDark = false }: { scores: Scores; weights?: Scores; onDark?: boolean }) {
  const { colors } = useTheme();
  return (
    <Col gap={10}>
      {categories.map((name, i) => (
        <Row key={name} gap={12} style={{ minHeight: 28 }} accessible accessibilityLabel={t('{name}: {score} von 5', { name: t(name), score: formatScore(scores[i]) })}>
          <Row gap={6} style={{ width: 112 }}>
            <Text color={onDark ? 'onDark' : 'text'}>{t(name)}</Text>
            <WeightBadge weight={weights[i]} />
          </Row>
          <View style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : colors.fill }}>
            <Fill share={scores[i] / 5} order={i} color={onDark ? 'accentOnDark' : 'accent'} />
          </View>
          <Text v="numberM" color={onDark ? 'onDark' : 'text'} style={{ width: 30, textAlign: 'right' }}>{formatScore(scores[i])}</Text>
        </Row>
      ))}
    </Col>
  );
}
