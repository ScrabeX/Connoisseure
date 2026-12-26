import { useRouter } from 'expo-router';

import { Dialog, showToast } from '@/components/overlay';
import { removeSpecial } from '@/demo/store';
import { t } from '@/lib/i18n';

export function DeleteSpecialDialog({ id }: { id: string }) {
  const router = useRouter();
  const remove = () => {
    router.dismissTo('/friends');
    removeSpecial(id);
    showToast(t('Sonderfestmahl gelöscht.'), { icon: 'trash' });
  };
  return <Dialog icon="trash" title={t('Sonderfestmahl löschen?')} text={t('Note, Kommentar und Fotos sind dann weg, auch bei deinen Freunden.')} confirm={{ label: t('Löschen'), onPress: remove }} />;
}
