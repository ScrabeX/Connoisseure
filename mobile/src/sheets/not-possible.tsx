import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Row } from '@/components/layout';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME } from '@/demo/data';
import { findRestaurant, openVeto, putBack, useGroup, vetoNeeds } from '@/demo/store';

const reasons = [
  { id: 'table', title: 'Kein Tisch oder Ruhetag', text: 'Dein Los kommt zurück in den Topf und setzt bei der nächsten Auslosung aus. Dann wird neu ausgelost.' },
  { id: 'gone', title: 'Gibt es nicht mehr', text: 'Geschlossen oder umgezogen. Du nennst gleich ein anderes Restaurant und bleibst dran.' },
  { id: 'me', title: 'Ich kann nicht', text: 'Du sagst ab. Dein Los kommt zurück in den Topf, und es wird neu ausgelost.' },
];

/** „Geht nicht?“ für die ausgeloste Person: gilt sofort, ohne Abstimmung. */
export function NotPossibleSheet() {
  const router = useRouter();
  const { drawn } = useGroup();
  const [reason, setReason] = useState('table');
  if (!drawn) return null;

  const report = () => {
    closeOverlay();
    if (reason === 'gone') return router.push('/propose?replace=1');
    putBack(reason === 'table');
    router.dismissTo('/');
    showToast('Dein Los ist zurück im Topf.');
  };

  return (
    <Sheet title="Geht nicht?" footer={<Button size={48} label={reason === 'gone' ? 'Ersatz nennen' : 'Melden und neu auslosen'} onPress={report} />}>
      <Text color="muted">Was ist los mit {findRestaurant(drawn.restaurantId).name}? Du reservierst, deshalb gilt das sofort, ohne Abstimmung.</Text>
      {reasons.map(({ id, title, text }) => <RadioRow key={id} title={title} subtitle={text} selected={id === reason} onPress={() => setReason(id)} />)}
    </Sheet>
  );
}

function Point({ icon, text }: { icon: IconName; text: string }) {
  return (
    <Row align="flex-start" gap={10}>
      <Icon name={icon} color="primary" />
      <Text v="bodyS" style={{ flex: 1 }}>{text}</Text>
    </Row>
  );
}

/** „Geht nicht?“ für alle anderen: ein Veto, über das die Gruppe abstimmt. */
export function VetoSheet() {
  const { colors } = useTheme();
  const group = useGroup();
  const { drawn, members } = group;
  if (!drawn) return null;
  return (
    <Sheet
      title="Veto einlegen?"
      footer={
        <Button
          size={48}
          icon="flag"
          label="Veto einlegen"
          onPress={() => {
            openVeto(ME);
            closeOverlay();
          }}
        />
      }
    >
      <Text color="muted">
        Du willst wirklich nicht hin? {findRestaurant(drawn.restaurantId).name} war die Idee von {drawn.by}. Mit einem Veto bittet ihr um einen anderen Vorschlag, {drawn.by} bleibt dran.
      </Text>
      <View style={{ gap: 8, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.sunken }}>
        <Point icon="people" text={`Die Gruppe stimmt ab. Es gilt, wenn die Mehrheit zustimmt (${vetoNeeds(group)} von ${members.length}). Du kannst das Veto zurückziehen.`} />
        <Point icon="phone" text={`Kein Tisch oder geschlossen? Das meldet ${drawn.by}, denn von dort kommt die Reservierung.`} />
      </View>
    </Sheet>
  );
}
