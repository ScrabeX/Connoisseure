import { useMutation } from '@tanstack/react-query';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { colors } from '@/components/theme';
import { useMembers } from '@/hooks/use-group-data';
import { signOut } from '@/lib/api';
import { useCurrentMemberStore } from '@/store/current-member';

// shortcut: Neue Mitglieder lassen sich hier noch nicht eintragen (die Web-App kann das), nachrüsten mit createMember() in lib/api.
export default function MemberScreen() {
  const insets = useSafeAreaInsets();
  const members = useMembers();
  const setMemberId = useCurrentMemberStore((state) => state.setMemberId);
  const signOutMutation = useMutation({ mutationFn: signOut });
  const activeMembers = members.data?.filter((member) => member.is_active) ?? [];

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 12 }]}>
      <Text style={styles.title} accessibilityRole="header">
        Wer bist du?
      </Text>
      <Text style={styles.intro}>Wähle deinen Vornamen. Das merkt sich nur dieses Gerät.</Text>
      {members.isPending ? <ActivityIndicator color={colors.sageDark} /> : null}
      {members.error || signOutMutation.error ? (
        <>
          <Text style={styles.error} accessibilityRole="alert">
            {(members.error ?? signOutMutation.error)?.message}
          </Text>
          {members.error ? <Button title="Erneut versuchen" onPress={() => members.refetch()} /> : null}
        </>
      ) : null}
      <FlatList
        data={activeMembers}
        keyExtractor={(member) => member.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" onPress={() => setMemberId(item.id)}>
            <Avatar member={item} size={40} />
            <Text style={styles.name}>{item.display_name}</Text>
          </Pressable>
        )}
      />
      <Button title="Abmelden" variant="ghost" onPress={() => signOutMutation.mutate()} disabled={signOutMutation.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, gap: 8, backgroundColor: colors.paper },
  title: { fontSize: 32, fontWeight: '800', color: colors.ink },
  intro: { fontSize: 16, color: colors.muted, marginBottom: 8 },
  error: { color: colors.error, fontSize: 15 },
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, minHeight: 56, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.8 },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink },
});
