import { View } from 'react-native';

import { Button } from './button';
import { Col } from './layout';
import { Pott, type PottMood } from './pott';
import { Ribbon } from './ribbon';
import { Text } from './text';
import { useTheme } from './theme';

type EmptyListProps = { shape: 'place' | 'person'; mood: PottMood; title: string; text: string; action?: { label: string; onPress: () => void } };

/** Leere Liste: Pott sitzt auf dem gestrichelten Platz für den ersten Eintrag. */
export function EmptyList({ shape, mood, title, text, action }: EmptyListProps) {
  const { colors } = useTheme();
  const place = shape === 'place';
  const bar = { borderRadius: 999, backgroundColor: colors.fill };
  return (
    <Col flex={1} align="center" justify="center" gap={24} style={{ paddingHorizontal: 16 }}>
      <Col align="center" style={{ alignSelf: 'stretch' }}>
        <View style={{ zIndex: 1, marginBottom: -20 }}><Pott mood={mood} size={132} /></View>
        <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 16, height: 104, paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.lineStrong }}>
          <View style={place ? { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.fill } : { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.fill }} />
          <Col gap={10}>
            <View style={[bar, { width: 132, height: 14 }]} />
            <View style={[bar, { width: 92, height: 10 }]} />
          </Col>
          {place && <View style={{ position: 'absolute', right: 19, top: -2 }}><Ribbon color="lineStrong" /></View>}
        </View>
      </Col>
      <Col gap={8}>
        <Text v="titleM" center accessibilityRole="header">{title}</Text>
        <Text color="muted" center>{text}</Text>
      </Col>
      {action && <Button icon="plus" {...action} />}
    </Col>
  );
}
