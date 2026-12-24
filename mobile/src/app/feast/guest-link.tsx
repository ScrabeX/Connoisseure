import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { CodeCard } from '@/components/code-card';
import { Col } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { findRestaurant, useGroup } from '@/demo/store';
import { ShareSheet } from '@/sheets/share';

const codes = ['G3BH 7QPA', 'M8KD 2XRE', 'T5VN 9WCA'];

/** Ein Link pro Gast, einer nach dem anderen. */
export default function GuestLinkScreen() {
  const router = useRouter();
  const { drawn, done, guests } = useGroup();
  const [index, setIndex] = useState(0);
  const [guest, next] = guests.slice(index);
  if (!drawn || !guest) return null;
  const title = `Gast-Link für ${guest}`;

  return (
    <Screen
      gap={20}
      top={16}
      footer={<Button variant="soft" label={next ? `Weiter zu ${next}` : 'Weiter zum Festmahl'} onPress={() => (next ? setIndex(index + 1) : router.dismissTo('/'))} />}
    >
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{title}</Text>
        <Text v="bodyL" color="muted">{guest} scannt den Code oder bekommt den Link und bewertet im Browser, ohne App.</Text>
      </Col>
      <CodeCard
        picture={<Tile icon="meal" tone="accent" size={40} />}
        title={`Gast-Link · Festmahl ${done.length + 1}`}
        subtitle={`${findRestaurant(drawn.restaurantId).name} · heute`}
        code={codes[index % codes.length]}
        note="Gilt bis morgen, 12:00 · einmal nutzbar"
      >
        <Button size={48} icon="share" label="Teilen" onPress={() => openOverlay(<ShareSheet title={title} />)} />
      </CodeCard>
    </Screen>
  );
}
