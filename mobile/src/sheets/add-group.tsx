import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';

/** Noch eine Gruppe: selbst gründen oder mit einem Code dazukommen. */
export function AddGroupSheet() {
  const router = useRouter();
  const go = (href: Href) => () => {
    closeOverlay();
    router.push(href);
  };
  return (
    <Sheet title="Noch eine Gruppe">
      <List look="sunken">
        <ListRow icon="plus" tone="primary" title="Gruppe gründen" subtitle="Du lädst ein und bist Admin" onPress={go('/new-group')} />
        <ListRow icon="qr" tone="primary" title="Einladungscode eingeben" subtitle="Aus der Einladung einer anderen Gruppe" onPress={go('/join')} />
      </List>
    </Sheet>
  );
}
