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
import { t } from '@/lib/i18n';

export default function NewRoundScreen() {
  const router = useRouter();
  const group = useGroup();
  const { rules, members, admins } = group;
  const [deadline, setDeadline] = useState(() => nextDeadline(group));
  const when = useWhen([
    { label: t('Topf schließt am'), kind: 'day', value: deadline, onChange: setDeadline, hint: t('Standard: {count} nach Start', { count: plural(rules.days, t('Tag'), t('Tage')) }) },
    { label: t('Uhrzeit'), kind: 'time', value: deadline, onChange: setDeadline },
  ]);
  const round = nextRound(group);
  const tickets = { count: plural(rules.tickets, t('Goldenes Ticket'), t('Goldene Tickets')) };
  const start = () => {
    startRound(deadline);
    router.dismissTo('/');
    showToast(t('Runde {round} läuft. Alle wissen Bescheid.', { round }));
  };

  return (
    <Screen left="close" top={16} gap={20} footer={<><Button icon="play" label={t('Runde {round} starten', { round })} onPress={start} />{when.wheel}</>}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{t('Runde {round} starten', { round })}</Text>
        <Text v="bodyL" color="muted">
          {t('Alle bekommen eine Nachricht und können sofort vorschlagen.')}
          {rules.tickets > 0 && (round > 1 ? t(' Jede:r hat wieder {count}.', tickets) : t(' Jede:r hat {count}.', tickets))}
        </Text>
      </Col>
      {when.fields}
      <List title={t('Wer mitmacht · {count} von {count}', { count: members.length })} inset={68}>
        {members.map((name) => (
          <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={called(name)} subtitle={admins.includes(name) ? 'Admin' : t('Mitglied')} trailing={<Badge tone="success" dot label={t('Dabei')} />} />
        ))}
      </List>
    </Screen>
  );
}
