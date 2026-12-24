import { useRouter } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Button } from '@/components/button';
import { Badge } from '@/components/card';
import { Icon } from '@/components/icon';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { phaseLine } from '@/demo/phases';
import { isAdmin, setDemo, useDemo } from '@/demo/store';

/** Wechselt zwischen den eigenen Gruppen. */
export function GroupsSheet() {
  const router = useRouter();
  const { groups, groupId } = useDemo();
  const go = (action: () => void) => {
    closeOverlay();
    action();
  };
  return (
    <Sheet title="Deine Gruppen">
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
              onPress={() => go(() => setDemo({ groupId: group.id }))}
            />
          );
        })}
      </List>
      <Col gap={8}>
        <Button size={48} variant="soft" icon="plus" label="Gruppe gründen" onPress={() => go(() => router.push('/new-group'))} />
        <Button size={48} variant="outline" icon="qr" label="Einladungscode eingeben" onPress={() => go(() => router.push('/join'))} />
      </Col>
    </Sheet>
  );
}
