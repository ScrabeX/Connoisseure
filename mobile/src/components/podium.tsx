import { Pressable, View } from 'react-native';

import { Col, Row } from './layout';
import { Name, Text } from './text';
import { colors } from './theme';
import { byWhom, type Feast } from '@/demo/data';
import { findRestaurant } from '@/demo/store';
import { formatScore } from '@/lib/format';

/** Siegertreppchen, steht unten bündig auf einer Kupferkarte. */
export function Podium({ feasts, height, onOpen }: { feasts: Feast[]; /** Höhe von Platz 1. */ height: number; onOpen: (feast: Feast) => void }) {
  const [first, second, third] = feasts;
  return (
    <Row align="flex-end" gap={8}>
      {[second, first, third].map((feast, i) => {
        if (!feast) return <View key={i} style={{ flex: 1 }} />;
        const rank = [2, 1, 3][i];
        const winner = rank === 1;
        return (
          <Pressable key={feast.id} accessibilityRole="button" onPress={() => onOpen(feast)} style={{ flex: 1, gap: 10 }}>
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
          </Pressable>
        );
      })}
    </Row>
  );
}
