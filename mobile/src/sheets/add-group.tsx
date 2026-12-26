import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { t } from '@/lib/i18n';

/** Noch eine Gruppe: selbst gründen oder mit einem Code dazukommen. */
export function AddGroupSheet() {
  const router = useRouter();
  const go = (href: Href) => () => {
    closeOverlay();
    router.push(href);
  };
  return (
    <Sheet title={t('Noch eine Gruppe')}>
      <List look="sunken">
        <ListRow icon="plus" tone="primary" title={t('Gruppe gründen')} subtitle={t('Du lädst ein und bist Admin')} onPress={go('/new-group')} />
        <ListRow icon="qr" tone="primary" title={t('Einladungscode eingeben')} subtitle={t('Aus der Einladung einer anderen Gruppe')} onPress={go('/join')} />
      </List>
    </Sheet>
  );
}
