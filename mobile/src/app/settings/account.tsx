import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { BrandLogo } from '@/components/brand-logo';
import { Icon } from '@/components/icon';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { useTheme } from '@/components/theme';
import { signOut, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

export default function AccountScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { email, via } = useDemo((state) => state.profile);
  const leave = () => {
    signOut();
    router.dismissTo('/');
    showToast(t('Du bist abgemeldet.'), { icon: 'logout' });
  };
  return (
    <Screen title={t('Konto')}>
      <List title={via ? t('Anmeldung mit {via}', { via }) : t('Anmeldung per E-Mail')}>
        <ListRow
          icon="mail"
          leading={via && <View style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}><BrandLogo brand={via} /></View>}
          title={email}
          subtitle={via ? t('Wird über {via} verwaltet.', { via }) : t('Hier kommt dein Anmeldecode an.')}
        />
      </List>
      <List><ListRow icon="logout" title={t('Auf diesem Handy abmelden')} subtitle={t('Auf anderen Geräten bleibst du angemeldet.')} trailing={null} onPress={leave} /></List>
      <List><ListRow icon="trash" danger title={t('Konto löschen')} trailing={<Icon name="chevron" color="muted" />} onPress={() => router.push('/delete-account')} /></List>
    </Screen>
  );
}
