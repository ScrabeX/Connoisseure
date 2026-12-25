import { useRouter } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';

export default function LegalScreen() {
  const router = useRouter();
  return (
    <Screen title="Rechtliches">
      <List>
        <ListRow icon="document" title="Impressum" onPress={() => router.push('/legal/imprint')} />
        <ListRow icon="lock" title="Datenschutz" onPress={() => router.push('/legal/privacy')} />
        <ListRow icon="document" title="Nutzungsbedingungen" onPress={() => router.push('/legal/terms')} />
        <ListRow icon="info" title="Lizenzen" subtitle="Offene Software, die wir benutzen" onPress={() => router.push('/legal/licenses')} />
      </List>
    </Screen>
  );
}
