import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { CodeCard } from '@/components/code-card';
import { Col } from '@/components/layout';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { findRestaurant, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
import { ShareRow } from '@/sheets/share';

const codes = ['G3BH 7QPA', 'M8KD 2XRE', 'T5VN 9WCA'];

/** Ein Link pro Gast, einer nach dem anderen. */
export default function GuestLinkScreen() {
  const router = useRouter();
  const { drawn, done, guests } = useGroup();
  const [index, setIndex] = useState(0);
  const [guest, next] = guests.slice(index);
  if (!drawn || !guest) return null;
  const title = t('Gast-Link für {guest}', { guest });

  return (
    <Screen
      gap={20}
      footer={
        <Col gap={16}>
          <ShareRow title={title} />
          <Button variant="soft" label={next ? t('Weiter zu {next}', { next }) : t('Weiter zum Festmahl')} onPress={() => (next ? setIndex(index + 1) : router.dismissTo('/'))} />
        </Col>
      }
    >
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{title}</Text>
        <Text v="bodyL" color="muted">{t('{guest} scannt den Code oder bekommt den Link und bewertet im Browser, ohne App.', { guest })}</Text>
      </Col>
      <CodeCard
        title={t('Gast-Link · Festmahl {n}', { n: done.length + 1 })}
        subtitle={t('{name} · heute', { name: findRestaurant(drawn.restaurantId).name })}
        code={codes[index % codes.length]}
        note={t('Gilt bis morgen, 12:00 · einmal nutzbar')}
      />
    </Screen>
  );
}
