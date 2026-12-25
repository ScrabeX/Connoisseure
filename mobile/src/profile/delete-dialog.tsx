import { useRouter } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { signOut } from '@/demo/store';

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
      title="Konto endgültig löschen?"
      text="Das kann niemand rückgängig machen. Deine Bewertungen bleiben ohne Namen in deinen Gruppen."
      confirm={{ label: 'Endgültig löschen', onPress: remove }}
    />
  );
}
