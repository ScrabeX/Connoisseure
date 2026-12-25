import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text, useFit } from './text';
import { type Color, useTheme } from './theme';

/** Kleine Pille in Großbuchstaben: oben auf der Hauptkarte und bei „Dran“. */
export function OverPill({ label, bg = 'accentSoft', color = 'onAccentSoft', leading }: { label: string; bg?: Color; color?: Color; leading?: ReactNode }) {
  const { colors } = useTheme();
  // Am längsten ist „Runde 4 · Gleich wird ausgelost“, neben dem Knopf zum Umdrehen.
  const fontSize = useFit('over', 240, 154);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28, flexShrink: 1, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors[bg] }}>
      {leading}
      <Text v="over" color={color} numberOfLines={1} style={{ flexShrink: 1, fontSize, letterSpacing: fontSize * 0.06 }}>{label}</Text>
    </View>
  );
}
