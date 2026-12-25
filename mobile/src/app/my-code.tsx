import { useRouter } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { CodeCard } from '@/components/code-card';
import { Screen } from '@/components/screen';
import { ME, person } from '@/demo/data';
import { MY_CODE } from '@/demo/friends';
import { useDemo } from '@/demo/store';
import { ShareRow } from '@/sheets/share';

export default function MyCodeScreen() {
  const router = useRouter();
  const { name } = useDemo((state) => state.profile);
  return (
    <Screen title="Mein Freundescode" footer={<ShareRow title={`Freundescode ${MY_CODE}`} />}>
      <CodeCard picture={<Avatar person={{ ...person(ME), name }} size={56} />} title={name} subtitle="Dein Freundescode" code={MY_CODE} note="Wer den Code scannt, schickt dir eine Anfrage.">
        <Button size={48} variant="outline" icon="camera" label="Code scannen" onPress={() => router.push('/scan')} />
      </CodeCard>
    </Screen>
  );
}
