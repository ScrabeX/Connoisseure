import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/card';
import { Screen } from '@/components/screen';

export default function GoodbyeScreen() {
  const router = useRouter();
  return (
    <Screen header={null} centered contentStyle={{ paddingBottom: 64 }} footer={<Button label="Zum Start" onPress={() => router.replace('/welcome')} />}>
      <EmptyState bare mood="sleeping" title="Dein Konto ist gelöscht" text="Danke fürs Mitessen. Wenn du wiederkommst, legst du einfach ein neues Konto an." />
    </Screen>
  );
}
