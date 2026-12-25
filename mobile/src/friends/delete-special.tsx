import { useRouter } from 'expo-router';

import { Dialog, showToast } from '@/components/overlay';
import { removeSpecial } from '@/demo/store';

export function DeleteSpecialDialog({ id }: { id: string }) {
  const router = useRouter();
  const remove = () => {
    router.dismissTo('/friends');
    removeSpecial(id);
    showToast('Sonderfestmahl gelöscht.', { icon: 'trash' });
  };
  return <Dialog icon="trash" title="Sonderfestmahl löschen?" text="Note, Kommentar und Fotos sind dann weg, auch bei deinen Freunden." confirm={{ label: 'Löschen', onPress: remove }} />;
}
