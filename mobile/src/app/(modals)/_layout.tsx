import { Stack } from 'expo-router';

import { colors } from '@/components/theme';

// Alles in (modals) öffnet als Blatt von unten (siehe presentation: 'modal' im Root-Layout); die Klammern tauchen nicht in der URL auf.
export default function ModalsLayout() {
  return <Stack screenOptions={{ headerTintColor: colors.sageDark, contentStyle: { backgroundColor: colors.paper } }} />;
}
