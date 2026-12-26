import { View } from 'react-native';

import { Text } from './text';
import { useTheme } from './theme';
import { locale } from '@/lib/i18n';

/** Abreißkalender mit Wochentag und Tag. */
export function CalendarLeaf({ date, outlined = false }: { date: Date; outlined?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 52, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: outlined ? 1 : 0, borderColor: colors.line }}>
      <View style={{ height: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
        <Text v="over" color="onAccent" maxFontSizeMultiplier={1}>{date.toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '')}</Text>
      </View>
      <View style={{ height: 34, alignItems: 'center', justifyContent: 'center' }}>
        <Text v="numberL" maxFontSizeMultiplier={1}>{date.getDate()}</Text>
      </View>
    </View>
  );
}
