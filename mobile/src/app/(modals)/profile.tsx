import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { colors } from '@/components/theme';
import { useMembers } from '@/hooks/use-group-data';
import { signOut } from '@/lib/api';
import { useCurrentMemberStore } from '@/store/current-member';

// Nach „Vorname wechseln“ oder „Abmelden“ schaltet das Root-Layout von selbst zum passenden Screen.
export default function ProfileScreen() {
  const queryClient = useQueryClient();
  const { memberId, setMemberId } = useCurrentMemberStore();
  const member = useMembers().data?.find(({ id }) => id === memberId);

  const signOutMutation = useMutation({ mutationFn: signOut, onSuccess: () => queryClient.clear() });

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Profil' }} />
      <View style={styles.identity}>
        <Avatar member={member} size={56} />
        <View>
          <Text style={styles.name}>{member?.display_name}</Text>
          <Text style={styles.muted}>Team Connoisseure</Text>
        </View>
      </View>
      <Text style={styles.muted}>Platzhalter: „Bin länger weg“ und „Pause einlegen“ kommen mit dem Fressung-Screen.</Text>
      <Link href="/notifications" style={styles.link}>
        Benachrichtigungen
      </Link>
      <Button title="Vorname wechseln" variant="ghost" onPress={() => setMemberId(null)} />
      {signOutMutation.error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {signOutMutation.error.message}
        </Text>
      ) : null}
      <Button title="Abmelden" onPress={() => signOutMutation.mutate()} disabled={signOutMutation.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 16 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 14, color: colors.muted },
  error: { color: colors.error, fontSize: 15 },
  link: { fontSize: 17, fontWeight: '600', color: colors.sageDark, paddingVertical: 12 },
});
