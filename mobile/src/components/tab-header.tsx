import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMembers } from '@/hooks/use-group-data';
import { useCurrentMemberStore } from '@/store/current-member';

import { Avatar } from './avatar';
import { colors } from './theme';

/** Titel eines Tabs; oben rechts öffnet der eigene Avatar das Profil (wie in der Web-App). */
export function TabHeader({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  const memberId = useCurrentMemberStore((state) => state.memberId);
  const member = useMembers().data?.find(({ id }) => id === memberId);
  return (
    <View style={[styles.row, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Link href="/profile" asChild>
        <Pressable accessibilityRole="button" accessibilityLabel="Profil öffnen" hitSlop={8}>
          <Avatar member={member} size={40} />
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16 },
  title: { fontSize: 32, fontWeight: '800', color: colors.ink },
});
