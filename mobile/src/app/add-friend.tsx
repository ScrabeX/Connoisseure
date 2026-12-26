import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, haptic } from '@/components/button';
import { TextField } from '@/components/field';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { MY_CODE } from '@/demo/friends';
import { isUnknownCode } from '@/demo/only';
import { askFriend, useDemo } from '@/demo/store';
import { formatCode } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function AddFriendScreen() {
  const router = useRouter();
  const { code: start = '' } = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(start);
  const [unknown, setUnknown] = useState(false);
  const { groups, friends } = useDemo();

  const send = () => {
    if (isUnknownCode(code)) return setUnknown(true);
    haptic('success');
    askFriend('Nele');
    router.dismissTo('/my-friends');
    showToast(t('Anfrage an Nele gesendet.'), { bottom: 16 });
  };

  return (
    <Screen left="close" gap={20} top={16}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{t('Freund hinzufügen')}</Text>
        <Text v="bodyL" color="muted">{t('Gib den Code ein, den dein Freund im Profil findet.')}</Text>
      </Col>
      <TextField
        label={t('Freundescode')}
        icon="addFriend"
        placeholder="NEL3 21QX"
        autoCapitalize="characters"
        autoCorrect={false}
        value={code}
        error={unknown ? t('Diesen Code gibt es nicht. Vertippt?') : undefined}
        onChangeText={(text) => {
          setCode(formatCode(text));
          setUnknown(false);
        }}
      />
      <Button label={t('Anfrage senden')} disabled={code.length < 9} onPress={send} />
      <List title={t('Andere Wege')}>
        <ListRow icon="camera" tone="primary" title={t('Code scannen')} subtitle={t('QR-Code eines Freundes')} onPress={() => router.push('/scan')} />
        <ListRow icon="qr" tone="primary" title={t('Meinen Code zeigen')} subtitle={MY_CODE} onPress={() => router.push('/my-code')} />
        {groups.map(({ id, name, members }) => {
          // Man selbst zählt nicht mit.
          const others = members.filter((member) => !friends.includes(member)).length - 1;
          return others > 0 && (
            <ListRow
              key={id}
              icon="people"
              tone="primary"
              title={t('Aus „{name}“', { name })}
              subtitle={others === 1 ? t('1 Mitglied ist noch nicht mit dir befreundet') : t('{others} Mitglieder sind noch keine Freunde', { others })}
              onPress={() => router.push(`/from-group?group=${id}`)}
            />
          );
        })}
      </List>
    </Screen>
  );
}
