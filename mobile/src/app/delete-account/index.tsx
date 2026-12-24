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
          <Button variant="dangerSoft" icon="trash" label="Konto löschen" onPress={() => (lonely ? router.push('/delete-account/admin') : openOverlay(<DeleteAccountDialog />))} />
          <Button variant="text" label="Abbrechen" onPress={back} />
        </>
      }
    >
      <PottTitle title="Bevor du gehst" text="Das Löschen kann niemand rückgängig machen. So sieht es danach aus:" mood="sad" size={80} />
      <Points
        title="Wird gelöscht"
        icon="close"
        color="danger"
        points={['Profil, Bild, E-Mail und Freundescode', 'Freundschaften und deine Merkliste', 'Sonderfestmahle und geteilte Beiträge im Feed', 'Deine Lose in laufenden Runden']}
      />
      <Points
        title="Bleibt in deinen Gruppen"
        icon="check"
        color="success"
        points={['Bewertungen und Fotos aus gemeinsamen Festmählern, ohne Namen und Bild, als „Ehemaliges Mitglied“', 'Die Noten der Restaurants bleiben, wie sie sind']}
      />
    </Screen>
  );
}
