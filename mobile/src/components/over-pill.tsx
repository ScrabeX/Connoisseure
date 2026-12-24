import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from './text';
import { colors, type Color } from './theme';

/** Kleine Pille in Großbuchstaben: oben auf der Hauptkarte und bei „Dran“. */
export function OverPill({ label, bg = 'accentSoft', color = 'onAccentSoft', leading }: { label: string; bg?: Color; color?: Color; leading?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28, flexShrink: 1, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors[bg] }}>
      {leading}
      <Text v="over" color={color} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
    </View>
  );
}
