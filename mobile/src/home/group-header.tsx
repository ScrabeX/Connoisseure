import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { InboxButton } from '@/components/inbox-button';
import { Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Swap } from '@/components/swap';
import { Text, useFit } from '@/components/text';
import { useTheme } from '@/components/theme';
import { isAdmin, useGroup } from '@/demo/store';
import { plural } from '@/lib/format';
import { GroupMenuSheet } from '@/sheets/group-menu';
import { GroupsSheet } from '@/sheets/groups';

/** Gruppenname mit Wechsel, rechts Postfach und Verwalten. */
export function GroupHeader() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const group = useGroup();
  // Lange Namen werden kleiner, nicht gleich abgeschnitten.
  const title = group.name.length > 16 ? 'titleM' : 'titleL';
  const fontSize = useFit(title, 226, 164);
  return (
    <Row gap={12} style={{ minHeight: 44, paddingHorizontal: 16, paddingTop: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${group.name}, Gruppe wechseln`}
        onPress={() => openOverlay(<GroupsSheet />)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
      >
        <Swap id={group.id} style={{ flexShrink: 1 }}><Text v={title} numberOfLines={1} style={{ fontSize }}>{group.name}</Text></Swap>
        <View style={{ marginTop: 4 }}><Icon name="down" size={24} color="muted" /></View>
      </Pressable>
      <View style={{ flexDirection: 'row', borderRadius: 22, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.glass, boxShadow: shadows.button }}>
        <InboxButton plain />
        <RoundButton look="plain" icon="settings" label="Gruppe verwalten" onPress={() => (isAdmin(group) ? router.push('/group/manage') : openOverlay(<GroupMenuSheet />))} />
      </View>
    </Row>
  );
}

export function groupSubtitle({ members, phase, round }: ReturnType<typeof useGroup>) {
  return `${plural(members.length, 'Mitglied', 'Mitglieder')} · ${phase === 'new' ? 'noch keine Runde' : `Runde ${round}`}`;
}
