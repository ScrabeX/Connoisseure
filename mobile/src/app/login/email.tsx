import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/field';
import { Col } from '@/components/layout';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { initialDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

const isComplete = (email: string) => /^\S+@\S+\.\S{2,}$/.test(email);

export default function EmailScreen() {
  const router = useRouter();
  const { email: start = initialDemo.profile.email } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(start);
  const [invalid, setInvalid] = useState(!isComplete(start));
  const send = () => (isComplete(email) ? router.push({ pathname: '/login/code', params: { email } }) : setInvalid(true));

  return (
    <Screen gap={28} footer={<Button label={t('Code senden')} disabled={invalid || email === ''} onPress={send} />}>
      <Col gap={10}>
        <Text v="titleL" accessibilityRole="header">{t('Wie lautet deine E-Mail?')}</Text>
        <Text v="bodyL" color="muted">{t('Wir schicken dir einen 6-stelligen Code. Ein Passwort brauchst du nicht.')}</Text>
      </Col>
      <TextField
        label={t('E-Mail')}
        icon="mail"
        hint={t('Nur für den Anmeldecode. Sieht niemand sonst.')}
        error={invalid ? t('Da fehlt noch etwas, zum Beispiel „.de“.') : undefined}
        autoFocus
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        keyboardType="email-address"
        returnKeyType="send"
        onSubmitEditing={send}
        value={email}
        onChangeText={(text) => {
          setEmail(text.trim());
          setInvalid(false);
        }}
      />
    </Screen>
  );
}
