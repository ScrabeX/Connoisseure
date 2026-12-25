import { View } from 'react-native';

import { Row } from './layout';
import { Text, useFit } from './text';
import { useTheme } from './theme';

/** Drei große Zahlen nebeneinander. */
export function Facts({ items }: { items: [value: string, label: string][] }) {
  const { colors, shadows } = useTheme();
  // Die längsten Wörter („Gruppenschnitt“) füllen ihre Kachel.
  const fontSize = useFit('caption', 270, 120);
  return (
    <Row gap={8} align="stretch">
      {items.map(([value, label]) => (
        <View key={label} style={{ flex: 1, gap: 2, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, boxShadow: shadows.card }}>
          <Text v="numberL">{value}</Text>
          <Text v="caption" color="muted" style={{ fontSize }}>{label}</Text>
        </View>
      ))}
    </Row>
  );
}
