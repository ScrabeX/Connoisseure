import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { TabHeader } from './tab-header';
import { colors } from './theme';

type PlaceholderProps = {
  title: string;
  /** Was der Screen in der Web-App kann und hier noch nachgebaut werden muss. */
  description: string;
  inTabs?: boolean;
};

export function Placeholder({ title, description, inTabs = false }: PlaceholderProps) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {inTabs ? <TabHeader title={title} /> : <Stack.Screen options={{ title }} />}
      <Text style={styles.label}>Platzhalter</Text>
      <Text style={styles.description}>{description}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 20, gap: 8 },
  label: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.sand, color: colors.muted, fontWeight: '700', overflow: 'hidden' },
  description: { fontSize: 16, lineHeight: 23, color: colors.ink },
});
