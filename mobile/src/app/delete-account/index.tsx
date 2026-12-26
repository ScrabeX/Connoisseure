import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { PottTitle } from '@/components/pott-title';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import type { Color } from '@/components/theme';
import { onlyAdminIn, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { DeleteAccountDialog } from '@/profile/delete-dialog';

function Points({ title, icon, color, points }: { title: string; icon: IconName; color: Color; points: string[] }) {
  return (
    <Card gap={12}>
      <Text v="labelL" accessibilityRole="header">{title}</Text>
      <Col gap={10}>
        {points.map((point) => (
          <Row key={point} gap={10} align="flex-start">
            <Icon name={icon} color={color} />
            <Text style={{ flex: 1 }}>{point}</Text>
          </Row>
        ))}
      </Col>
    </Card>
  );
}

export default function DeleteAccountScreen() {
  const router = useRouter();
  const back = useBack();
  const lonely = useDemo((state) => onlyAdminIn(state).length > 0);
  return (
    <Screen
      gap={20}
      footer={
        <>
          <Button variant="dangerSoft" icon="trash" label={t('Konto löschen')} onPress={() => (lonely ? router.push('/delete-account/admin') : openOverlay(<DeleteAccountDialog />))} />
          <Button variant="text" label={t('Abbrechen')} onPress={back} />
        </>
      }
    >
      <PottTitle title={t('Bevor du gehst')} text={t('Das Löschen kann niemand rückgängig machen. So sieht es danach aus:')} mood="sad" size={80} />
      <Points
        title={t('Wird gelöscht')}
        icon="close"
        color="danger"
        points={[t('Profil, Bild, E-Mail und Freundescode'), t('Freundschaften und deine Merkliste'), t('Sonderfestmahle und geteilte Beiträge im Feed'), t('Deine Lose in laufenden Runden')]}
      />
      <Points
        title={t('Bleibt in deinen Gruppen')}
        icon="check"
        color="success"
        points={[t('Bewertungen und Fotos aus gemeinsamen Festmählern, ohne Namen und Bild, als „Ehemaliges Mitglied“'), t('Die Noten der Restaurants bleiben, wie sie sind')]}
      />
    </Screen>
  );
}
