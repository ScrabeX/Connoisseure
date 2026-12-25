import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Badge } from '@/components/card';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { called, person } from '@/demo/data';
import { nextDeadline, nextRound, startRound, useGroup } from '@/demo/store';
import { plural } from '@/lib/format';

export default function NewRoundScreen() {
  const router = useRouter();
  const group = useGroup();
  const { rules, members, admins } = group;
  const [deadline, setDeadline] = useState(() => nextDeadline(group));
  const when = useWhen([
    { label: 'Topf schließt am', kind: 'day', value: deadline, onChange: setDeadline, hint: `Standard: ${plural(rules.days, 'Tag', 'Tage')} nach Start` },
    { label: 'Uhrzeit', kind: 'time', value: deadline, onChange: setDeadline },
  ]);
  const round = nextRound(group);
  const again = round > 1 ? 'wieder ' : '';
  const start = () => {
    startRound(deadline);
    router.dismissTo('/');
    showToast(`Runde ${round} läuft. Alle wissen Bescheid.`);
  };

  return (
    <Screen left="close" top={16} gap={20} footer={<><Button icon="play" label={`Runde ${round} starten`} onPress={start} />{when.wheel}</>}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">Runde {round} starten</Text>
        <Text v="bodyL" color="muted">
          Alle bekommen eine Nachricht und können sofort vorschlagen.
          {rules.tickets > 0 && ` Jede:r hat ${again}${plural(rules.tickets, 'Goldenes Ticket', 'Goldene Tickets')}.`}
        </Text>
      </Col>
      {when.fields}
      <List title={`Wer mitmacht · ${members.length} von ${members.length}`} inset={68}>
        {members.map((name) => (
          <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={called(name)} subtitle={admins.includes(name) ? 'Admin' : 'Mitglied'} trailing={<Badge tone="success" dot label="Dabei" />} />
        ))}
      </List>
    </Screen>
  );
}
