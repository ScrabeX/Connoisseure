import { useRouter } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { signOut } from '@/demo/store';
import { t } from '@/lib/i18n';

export function DeleteAccountDialog() {
  const router = useRouter();
  const remove = () => {
    router.dismissAll();
    router.replace('/goodbye');
    signOut();
  };
  return (
    <Dialog
      icon="trash"
      title={t('Konto endgültig löschen?')}
      text={t('Das kann niemand rückgängig machen. Deine Bewertungen bleiben ohne Namen in deinen Gruppen.')}
      confirm={{ label: t('Endgültig löschen'), onPress: remove }}
    />
  );
}
