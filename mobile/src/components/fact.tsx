import { View } from 'react-native';

import { Row } from './layout';
import { Text } from './text';
import { colors, shadows } from './theme';

/** Zwei oder drei große Zahlen nebeneinander. */
export function Facts({ items }: { items: [value: string, label: string][] }) {
  return (
    <Row gap={8} align="stretch">
      {items.map(([value, label]) => (
        <View key={label} style={{ flex: 1, gap: 2, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, boxShadow: shadows.card }}>
          <Text v="numberL">{value}</Text>
          <Text v="caption" color="muted">{label}</Text>
        </View>
      ))}
    </Row>
  );
}
