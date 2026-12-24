import { useRouter } from 'expo-router';

import { Icon } from '@/components/icon';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { signOut, useDemo } from '@/demo/store';

export default function AccountScreen() {
  const router = useRouter();
  const { email } = useDemo((state) => state.profile);
  const leave = () => {
    signOut();
    router.dismissTo('/');
    showToast('Du bist abgemeldet.', { icon: 'logout' });
  };
  return (
    <Screen title="Konto">
      <List title="Anmeldung per E-Mail"><ListRow icon="mail" title={email} subtitle="Hier kommt dein Anmeldecode an." /></List>
      <List><ListRow icon="logout" title="Auf diesem Handy abmelden" subtitle="Auf anderen Geräten bleibst du angemeldet." trailing={null} onPress={leave} /></List>
      <List><ListRow icon="trash" danger title="Konto löschen" trailing={<Icon name="chevron" color="muted" />} onPress={() => router.push('/delete-account')} /></List>
    </Screen>
  );
}
