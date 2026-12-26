import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/card';
import { Screen } from '@/components/screen';
import { t } from '@/lib/i18n';

export default function GoodbyeScreen() {
  const router = useRouter();
  return (
    <Screen header={null} centered contentStyle={{ paddingBottom: 64 }} footer={<Button label={t('Zum Start')} onPress={() => router.replace('/welcome')} />}>
      <EmptyState bare mood="sleeping" title={t('Dein Konto ist gelöscht')} text={t('Danke fürs Mitessen. Wenn du wiederkommst, legst du einfach ein neues Konto an.')} />
    </Screen>
  );
}
