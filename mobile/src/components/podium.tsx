import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Icon } from './icon';
import { Col, Row } from './layout';
import { once, softCurve } from './motion';
import { Press } from './press';
import { Bold, Name, Text } from './text';
import { useTheme } from './theme';
import { byWhom, nameOf, type Feast } from '@/demo/data';
import { findRestaurant } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

const rising = { ...once({ from: { transform: [{ translateY: '100%' }] }, to: { transform: [{ translateY: '0%' }] } }, '0.7s'), animationTimingFunction: softCurve };

/** Siegertreppchen, steht unten bündig auf seiner Karte: groß auf Kupfer (Runde) oder klein auf Weiß (Statistik). Die Stufen fahren hoch, der Sieger zuletzt. */
export function Podium({ feasts, small = false, onOpen }: { feasts: Feast[]; small?: boolean; onOpen: (feast: Feast) => void }) {
  const still = useReducedMotion();
  const [first, second, third] = feasts;
  const Step = small ? SmallStep : BigStep;
  return (
    <Row align="flex-end" gap={small ? 6 : 8} style={{ overflow: 'hidden' }}>
      {[second, first, third].map((feast, i) => {
        if (!feast) return <View key={i} style={{ flex: 1 }} />;
        const rank = [2, 1, 3][i];
        const { name } = findRestaurant(feast.restaurantId);
        return (
          <Animated.View key={feast.id} style={[{ flex: 1 }, !still && { ...rising, animationDelay: (3 - rank) * 120 }]}>
            <Press accessibilityRole="button" accessibilityLabel={t('Platz {rank}: {name}, {score}, {by}', { rank, name, score: formatScore(feast.score), by: byWhom(feast.by) })} onPress={() => onOpen(feast)}>
              <Step name={name} feast={feast} rank={rank} />
            </Press>
          </Animated.View>
        );
      })}
    </Row>
  );
}

type StepProps = { name: string; feast: Feast; rank: number };

function BigStep({ name, feast, rank }: StepProps) {
  const { colors } = useTheme();
  const winner = rank === 1;
  return (
    <Col gap={10}>
      <Col gap={2} align="center">
        <Name v={winner ? 'titleS' : 'labelL'} room={(screen) => (screen - 88) / 3} color="onDark" center numberOfLines={2}>{name}</Name>
        <Text v="bodyS" color="onDark" center>{byWhom(feast.by)}</Text>
      </Col>
      <Col
        gap={2}
        align="center"
        style={{
          height: 156 * [1, 0.74, 0.55][rank - 1], paddingTop: 12, borderTopLeftRadius: 16, borderTopRightRadius: 16,
          backgroundColor: winner ? colors.surface : colors.heroCopperDeep,
        }}
      >
        <Text v="caption" color={winner ? 'onAccentSoft' : 'onDark'}>{t('Platz {rank}', { rank })}</Text>
        <Text v="numberL" color={winner ? 'onAccentSoft' : 'onDark'}>{formatScore(feast.score)}</Text>
      </Col>
    </Col>
  );
}

const smallSteps = [
  { height: 84, fontSize: 24, bg: 'accent', color: 'onAccent' },
  { height: 62, fontSize: 20, bg: 'primary', color: 'onPrimary' },
  { height: 44, fontSize: 17, bg: 'fill', color: 'muted' },
] as const;

function SmallStep({ name, feast, rank }: StepProps) {
  const { scheme, colors } = useTheme();
  const winner = rank === 1;
  const { height, fontSize, bg, color } = smallSteps[rank - 1];
  return (
    <Col gap={8}>
      <Col gap={2} align="center">
        <Name v={winner ? 'label' : 'labelS'} room={(screen) => (screen - 72) / 3} center numberOfLines={2}>{name}</Name>
        <Row gap={3}>
          <Icon name="star" size={11} color="star" filled />
          <Text v="caption" color="muted" center style={{ flexShrink: 1 }}><Bold style={{ color: colors.text }}>{formatScore(feast.score)}</Bold> · {nameOf(feast.by)}</Text>
        </Row>
      </Col>
      <Col gap={3} align="center" style={{ height, paddingTop: 8, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: colors[bg] }}>
        {winner && <Icon name="crown" size={16} color={scheme === 'dark' ? 'onAccent' : 'ticket'} filled />}
        <Text v="titleS" color={color} style={{ fontSize, lineHeight: fontSize }}>{rank}</Text>
      </Col>
    </Col>
  );
}
