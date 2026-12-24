import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { isAdmin, useDemo, useGroup } from '@/demo/store';
import { GroupMenuSheet } from '@/sheets/group-menu';
import { GroupsSheet } from '@/sheets/groups';

/** Gruppenname mit Wechsel, rechts Postfach und Verwalten. */
export function GroupHeader() {
  const router = useRouter();
  const group = useGroup();
  const unread = useDemo((state) => state.unread);
  return (
    <Row gap={12} style={{ minHeight: 44, paddingHorizontal: 16, paddingTop: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${group.name}, Gruppe wechseln`}
        onPress={() => openOverlay(<GroupsSheet />)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
      >
        <Text v="titleL" numberOfLines={1} style={{ flexShrink: 1 }}>{group.name}</Text>
        <View style={{ marginTop: 4 }}><Icon name="down" size={24} color="muted" /></View>
      </Pressable>
      <View style={{ flexDirection: 'row', borderRadius: 22, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.glass, boxShadow: shadows.card }}>
        <RoundButton look="plain" icon="bell" label="Benachrichtigungen" badge={unread} onPress={() => router.push('/inbox')} />
        <RoundButton look="plain" icon="settings" label="Gruppe verwalten" onPress={() => (isAdmin(group) ? router.push('/group/manage') : openOverlay(<GroupMenuSheet />))} />
      </View>
    </Row>
  );
}

export function groupSubtitle({ members, phase, round }: ReturnType<typeof useGroup>) {
  return `${members.length} ${members.length === 1 ? 'Mitglied' : 'Mitglieder'} · ${phase === 'new' ? 'noch keine Runde' : `Runde ${round}`}`;
}
