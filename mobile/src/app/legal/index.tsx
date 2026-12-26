import { useRouter } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function LegalScreen() {
  const router = useRouter();
  return (
    <Screen title={t('Rechtliches')}>
      <List>
        <ListRow icon="document" title={t('Impressum')} onPress={() => router.push('/legal/imprint')} />
        <ListRow icon="lock" title={t('Datenschutz')} onPress={() => router.push('/legal/privacy')} />
        <ListRow icon="document" title={t('Nutzungsbedingungen')} onPress={() => router.push('/legal/terms')} />
        <ListRow icon="info" title={t('Lizenzen')} subtitle={t('Offene Software, die wir benutzen')} onPress={() => router.push('/legal/licenses')} />
      </List>
    </Screen>
  );
}
