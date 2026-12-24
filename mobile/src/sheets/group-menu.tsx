import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { closeOverlay, openOverlay, Sheet } from '@/components/overlay';
import { isAdmin, useGroup } from '@/demo/store';
import { LeaveDialog } from './leave-group';

/** Was Mitglieder mit der Gruppe tun können. Admins haben dafür den Screen „Gruppe verwalten“. */
export function GroupMenuSheet() {
  const router = useRouter();
  const group = useGroup();
  const admin = isAdmin(group);
  const go = (href: Href) => () => {
    closeOverlay();
    router.push(href);
  };
  return (
    <Sheet title={group.name} subtitle={`${group.members.length} Mitglieder · du bist ${admin ? 'Admin' : 'Mitglied'}`}>
      <List look="sunken">
        <ListRow icon="link" tone="primary" title="Leute einladen" onPress={go('/group/invitation')} />
        {admin && <ListRow icon="crown" tone="primary" title="Gruppe verwalten" onPress={go('/group/manage')} />}
        <ListRow icon="bell" tone="primary" title="Benachrichtigungen der Gruppe" onPress={go(`/settings/notifications/${group.id}`)} />
        <ListRow icon="logout" danger title="Gruppe verlassen" onPress={() => openOverlay(<LeaveDialog />)} />
      </List>
    </Sheet>
  );
}
