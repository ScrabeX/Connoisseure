import { useRouter } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Button } from '@/components/button';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { heirOf } from '@/demo/data';
import { onlyAdminIn, useDemo } from '@/demo/store';
import { DeleteAccountDialog } from '@/profile/delete-dialog';

const counts = ['einer Gruppe', 'zwei Gruppen', 'drei Gruppen', 'vier Gruppen'];

/** Zwischenschritt für alle, ohne die eine Gruppe keinen Admin mehr hätte. */
export default function LastAdminScreen() {
  const router = useRouter();
  const groups = onlyAdminIn(useDemo());
  return (
    <Screen
      gap={16}
      footer={
        <>
          <Button variant="danger" label="Weiter zum Löschen" onPress={() => openOverlay(<DeleteAccountDialog />)} />
          <Button size={48} variant="text" label="Abbrechen" onPress={() => router.dismiss(2)} />
        </>
      }
    >
      <Col gap={8} style={{ paddingHorizontal: 4 }}>
        <Text v="titleM" accessibilityRole="header">In {counts[groups.length - 1] ?? `${groups.length} Gruppen`} bist du der einzige Admin</Text>
        <Text color="muted">Das hält dich nicht auf. Nach dem Löschen übernimmt dort automatisch das Mitglied, das am längsten dabei ist.</Text>
      </Col>
      <List inset={68}>
        {groups.map((group) => {
          const heir = heirOf(group.members);
          return (
            <ListRow
              key={group.id}
              strong
              leading={<GroupBadge group={group} size={40} look={heir ? 'soft' : 'danger'} />}
              title={group.name}
              subtitleColor={heir ? 'muted' : 'danger'}
              subtitle={heir ? `${heir} wird automatisch Admin und bekommt eine Nachricht` : 'Du bist allein drin, die Gruppe wird mit gelöscht'}
            />
          );
        })}
      </List>
      <Text v="bodyS" color="muted" style={{ paddingHorizontal: 4 }}>Willst du selbst bestimmen, wer übernimmt? Dann mach vorher jemanden in der Gruppe zum Admin.</Text>
    </Screen>
  );
}
