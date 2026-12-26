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
import { plural } from '@/lib/format';
import { t, type Key } from '@/lib/i18n';
import { DeleteAccountDialog } from '@/profile/delete-dialog';

const counts: Key[] = ['einer Gruppe', 'zwei Gruppen', 'drei Gruppen', 'vier Gruppen'];

/** Zwischenschritt für alle, ohne die eine Gruppe keinen Admin mehr hätte. */
export default function LastAdminScreen() {
  const router = useRouter();
  const groups = onlyAdminIn(useDemo());
  return (
    <Screen
      gap={16}
      footer={
        <>
          <Button variant="danger" label={t('Weiter zum Löschen')} onPress={() => openOverlay(<DeleteAccountDialog />)} />
          <Button size={48} variant="text" label={t('Abbrechen')} onPress={() => router.dismiss(2)} />
        </>
      }
    >
      <Col gap={8} style={{ paddingHorizontal: 4 }}>
        <Text v="titleM" accessibilityRole="header">{t('In {n} bist du der einzige Admin', { n: counts[groups.length - 1] ? t(counts[groups.length - 1]) : plural(groups.length, t('Gruppe'), t('Gruppen')) })}</Text>
        <Text color="muted">{t('Das hält dich nicht auf. Nach dem Löschen übernimmt dort automatisch das Mitglied, das am längsten dabei ist.')}</Text>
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
              subtitle={heir ? t('{heir} wird automatisch Admin und bekommt eine Nachricht', { heir }) : t('Du bist allein drin, die Gruppe wird mit gelöscht')}
            />
          );
        })}
      </List>
      <Text v="bodyS" color="muted" style={{ paddingHorizontal: 4 }}>{t('Willst du selbst bestimmen, wer übernimmt? Dann mach vorher jemanden in der Gruppe zum Admin.')}</Text>
    </Screen>
  );
}
