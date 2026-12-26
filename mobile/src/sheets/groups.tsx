import { usePathname, useRouter } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Button } from '@/components/button';
import { Badge } from '@/components/card';
import { Icon } from '@/components/icon';
import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text } from '@/components/text';
import { phaseLine } from '@/demo/phases';
import { isAdmin, MAX_GROUPS, setDemo, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

/** Wechselt zwischen den eigenen Gruppen. */
export function GroupsSheet() {
  const router = useRouter();
  const path = usePathname();
  const { groups, groupId } = useDemo();
  const full = groups.length >= MAX_GROUPS;
  const go = (action: () => void) => {
    closeOverlay();
    action();
  };
  return (
    <Sheet
      title={t('Deine Gruppen')}
      trailing={full && <Text v="bodyS" color="muted">{t('{count} von {MAX_GROUPS}', { count: groups.length, MAX_GROUPS })}</Text>}
      footer={
        <>
          {full && <Text v="bodyS" color="muted" center style={{ marginBottom: 4 }}>{t('Mehr als {MAX_GROUPS} Gruppen gehen nicht. Verlass erst eine, dann ist wieder Platz.', { MAX_GROUPS })}</Text>}
          <Button size={48} variant="soft" icon="plus" label={t('Gruppe gründen')} disabled={full} onPress={() => go(() => router.push('/new-group'))} />
          <Button size={48} variant="outline" icon="qr" label={t('Einladungscode eingeben')} disabled={full} onPress={() => go(() => router.push('/join'))} />
        </>
      }
    >
      <List look="plain" inset={72}>
        {groups.map((group) => {
          const { text, dot } = phaseLine(group);
          const current = group.id === groupId;
          return (
            <ListRow
              key={group.id}
              title={group.name}
              leading={<GroupBadge group={group} look={current ? 'full' : 'soft'} />}
              subtitle={text}
              dot={dot}
              trailing={current ? <Icon name="check" size={22} color="primary" /> : isAdmin(group) ? <Badge icon="crown" label="Admin" tone="primaryFull" /> : null}
              onPress={() => go(() => {
                setDemo({ groupId: group.id });
                if (path !== '/') router.navigate('/');
              })}
            />
          );
        })}
      </List>
    </Sheet>
  );
}
