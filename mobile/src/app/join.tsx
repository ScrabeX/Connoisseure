import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/field';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { isUnknownCode } from '@/demo/only';
import { useDemo } from '@/demo/store';
import { formatCode } from '@/lib/format';

export default function JoinScreen() {
  const router = useRouter();
  const { code: start = '' } = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(start);
  const [unknown, setUnknown] = useState(false);
  const member = useDemo((state) => state.groups.some(({ invites }) => invites.some((invite) => invite.code === code)));
  const next = () => (isUnknownCode(code) ? setUnknown(true) : router.push(member ? '/invite/member' : '/invite/open'));

  return (
    <Screen left="close" footer={<Button label="Weiter" disabled={code.length < 9 || unknown} onPress={next} />}>
      <PottTitle title="Hast du einen Einladungscode?" text="Er steht in deiner Einladung. Mit einem Link geht es auch direkt." mood={unknown ? 'skeptical' : 'expecting'} />
      <TextField
        label="Code aus der Einladung"
        placeholder="K7M2 Q9XA"
        hint="8 Zeichen. Groß- und Kleinschreibung ist egal."
        error={unknown ? 'Diesen Code gibt es nicht. Prüf die Schreibweise oder frag nach einem neuen Link.' : undefined}
        autoFocus
        autoCapitalize="characters"
        autoCorrect={false}
        value={code}
        onChangeText={(text) => {
          setCode(formatCode(text));
          setUnknown(false);
        }}
      />
      <Button size={48} variant="outline" icon="qr" label="QR-Code scannen" onPress={() => router.push('/scan?for=group')} />
    </Screen>
  );
}
