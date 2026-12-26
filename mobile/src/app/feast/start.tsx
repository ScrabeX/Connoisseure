import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Avatar } from '@/components/avatar';
import { Button, haptic, RoundButton } from '@/components/button';
import { Tile } from '@/components/card';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Checkbox } from '@/components/radio';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { person } from '@/demo/data';
import { clock } from '@/demo/dates';
import { findRestaurant, startFeast, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
import { GuestSheet } from '@/sheets/guest';

export default function StartFeastScreen() {
  const router = useRouter();
  const { drawn, members, admins, yes, no, rules, date, done } = useGroup();
  const [there, setThere] = useState(yes.length > 0 ? yes : members);
  const [guests, setGuests] = useState<string[]>([]);
  if (!drawn) return null;

  // Oben, wer organisiert, unten, wer abgesagt hat.
  const rank = (name: string) => (name === drawn.by ? 0 : no.includes(name) ? 2 : 1);
  const sorted = [...members].sort((a, b) => rank(a) - rank(b));
  const lacking = rules.minimum - there.length;
  const toggle = (name: string) => {
    haptic('select');
    setThere(there.includes(name) ? there.filter((other) => other !== name) : [...there, name]);
  };
  const start = () => {
    startFeast(members.filter((name) => there.includes(name)), guests);
    if (guests.length > 0) router.replace('/feast/guest-link');
    else router.dismissTo('/');
  };

  return (
    <Screen
      left="close"
      gap={20}
      top={16}
      footer={
        <>
          {lacking > 0 && <Text v="bodyS" color="muted" center>{t('Noch {lacking} mehr aus der Gruppe, dann kann es losgehen.', { lacking })}</Text>}
          <Button icon="meal" label={t('Festmahl beginnen')} disabled={lacking > 0} onPress={start} />
        </>
      }
    >
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{t('Festmahl {n} beginnen', { n: done.length + 1 })}</Text>
        <Text v="bodyL" color="muted">{t('{name} · heute, {time}. Mindestens {minimum} aus der Gruppe müssen dabei sein.', { name: findRestaurant(drawn.restaurantId).name, time: clock(date), minimum: rules.minimum })}</Text>
      </Col>
      <List title={t('Wer ist dabei? · {count} von {count2}', { count: there.length, count2: members.length })} inset={68} note={t('Wer nicht dabei ist, sieht die Noten erst nach dem Abschluss.')}>
        {sorted.map((name) => (
          <ListRow
            key={name}
            strong
            leading={<Avatar person={person(name)} />}
            title={name}
            subtitle={name === drawn.by ? t('Ausgelost · organisiert') : no.includes(name) ? t('Hat abgesagt') : admins.includes(name) ? 'Admin' : undefined}
            trailing={<Checkbox checked={there.includes(name)} />}
            onPress={() => toggle(name)}
          />
        ))}
      </List>
      <List title={t('Gäste')} inset={guests.length > 0 ? 68 : 56} note={t('Gäste brauchen kein Konto. Ihre Note zählt fürs Restaurant, nicht in eurer Statistik.')}>
        {guests.map((name) => (
          <ListRow
            key={name}
            strong
            leading={<Tile icon="person" tone="quiet" size={40} round />}
            title={name}
            subtitle={t('Gast · bewertet per Link')}
            trailing={<RoundButton icon="close" look="plain" label={t('{name} entfernen', { name })} onPress={() => setGuests(guests.filter((other) => other !== name))} />}
          />
        ))}
        <ListRow icon="plus" tone="primary" title={t('Gast hinzufügen')} trailing={null} onPress={() => openOverlay(<GuestSheet taken={[...members, ...guests]} onAdd={(name) => setGuests([...guests, name])} />)} />
      </List>
    </Screen>
  );
}
