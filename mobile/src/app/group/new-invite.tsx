import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, haptic } from '@/components/button';
import { Card } from '@/components/card';
import { Stepper } from '@/components/field';
import { Col } from '@/components/layout';
import { List, SwitchRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { addInvite, MAX_MEMBERS } from '@/demo/store';
import { t } from '@/lib/i18n';

export default function NewInviteScreen() {
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [limited, setLimited] = useState(true);
  const [limit, setLimit] = useState(10);
  const create = () => {
    haptic('success');
    router.replace(`/group/invite?code=${addInvite(days, limited ? limit : 0)}`);
  };
  return (
    <Screen left="close" top={16} gap={20} footer={<Button label={t('Einladung erstellen')} onPress={create} />}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{t('Neue Einladung')}</Text>
        <Text v="bodyL" color="muted">{t('Alle mit dem Link oder Code können beitreten, solange die Einladung gilt. In eine Gruppe passen höchstens {MAX_MEMBERS} Leute.', { MAX_MEMBERS })}</Text>
      </Col>
      <Card style={{ paddingVertical: 12 }}><Stepper label={t('Gültig für')} hint={t('Tage, 1 bis 90')} max={90} value={days} onChange={setDays} /></Card>
      <List inset={16}>
        <SwitchRow title={t('Nutzungen begrenzen')} value={limited} onChange={setLimited} />
        {limited && <View style={{ paddingTop: 8, paddingHorizontal: 16, paddingBottom: 12 }}><Stepper label={t('Höchstens')} hint={t('Mal')} max={99} value={limit} onChange={setLimit} /></View>}
      </List>
    </Screen>
  );
}
