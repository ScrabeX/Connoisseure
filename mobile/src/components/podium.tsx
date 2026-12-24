import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Col, Row } from './layout';
import { softCurve } from './motion';
import { Press } from './press';
import { Name, Text } from './text';
import { colors } from './theme';
import { byWhom, type Feast } from '@/demo/data';
import { findRestaurant } from '@/demo/store';
import { formatScore } from '@/lib/format';

const rising = { animationName: { from: { transform: [{ translateY: '100%' }] }, to: { transform: [{ translateY: '0%' }] } }, animationDuration: '0.7s', animationFillMode: 'backwards', animationTimingFunction: softCurve } as const;

/** Siegertreppchen, steht unten bündig auf einer Kupferkarte. Die Stufen fahren hoch, der Sieger zuletzt. */
export function Podium({ feasts, height, onOpen }: { feasts: Feast[]; /** Höhe von Platz 1. */ height: number; onOpen: (feast: Feast) => void }) {
  const still = useReducedMotion();
  const [first, second, third] = feasts;
  return (
    <Row align="flex-end" gap={8} style={{ overflow: 'hidden' }}>
      {[second, first, third].map((feast, i) => {
        if (!feast) return <View key={i} style={{ flex: 1 }} />;
        const rank = [2, 1, 3][i];
        const winner = rank === 1;
        return (
          <Animated.View key={feast.id} style={[{ flex: 1 }, !still && { ...rising, animationDelay: (3 - rank) * 120 }]}>
            <Press accessibilityRole="button" onPress={() => onOpen(feast)} style={{ gap: 10 }}>
              <Col gap={2} align="center">
                <Name v={winner ? 'titleS' : 'labelL'} room={(screen) => (screen - 88) / 3} color="onAccent" center numberOfLines={2}>{findRestaurant(feast.restaurantId).name}</Name>
                <Text v="bodyS" color="onAccent" center>{byWhom(feast.by)}</Text>
              </Col>
              <Col
                gap={2}
                align="center"
                style={{
                  height: height * [1, 0.74, 0.55][rank - 1], paddingTop: 12, borderTopLeftRadius: 16, borderTopRightRadius: 16,
                  backgroundColor: winner ? colors.surface : colors.accentPressed,
                }}
              >
                <Text v="caption" color={winner ? 'onAccentSoft' : 'onAccent'}>Platz {rank}</Text>
                <Text v="numberL" color={winner ? 'onAccentSoft' : 'onAccent'}>{formatScore(feast.score)}</Text>
              </Col>
            </Press>
          </Animated.View>
        );
      })}
    </Row>
  );
}
