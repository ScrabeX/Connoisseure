import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { closeOverlay, openOverlay, Sheet } from '@/components/overlay';
import { isAdmin, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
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
    <Sheet title={group.name} subtitle={t('{count} Mitglieder · du bist {x}', { count: group.members.length, x: admin ? 'Admin' : t('Mitglied') })}>
      <List look="sunken">
        <ListRow icon="link" tone="primary" title={t('Leute einladen')} onPress={go('/group/invite')} />
        {admin && <ListRow icon="crown" tone="primary" title={t('Gruppe verwalten')} onPress={go('/group/manage')} />}
        <ListRow icon="bell" tone="primary" title={t('Benachrichtigungen der Gruppe')} onPress={go(`/settings/notifications/${group.id}`)} />
        <ListRow icon="person" tone="primary" title={t('Deine Einstellungen')} subtitle={t('Sprache, Darstellung, Konto')} onPress={go('/settings')} />
        <ListRow icon="logout" danger title={t('Gruppe verlassen')} onPress={() => openOverlay(<LeaveDialog />)} />
      </List>
    </Sheet>
  );
}
