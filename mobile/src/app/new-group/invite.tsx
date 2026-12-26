import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { untilIn, updateGroup, useGroup } from '@/demo/store';
import { InviteCard } from '@/groups/invite-card';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { ChoiceSheet } from '@/sheets/choice';
import { ShareRow } from '@/sheets/share';

const validity = () => [1, 7, 30].map((days): [number, string] => [days, plural(days, t('Tag'), t('Tage'))]);
const uses = () => [0, 5, 10, 20].map((limit): [number, string] => [limit, limit === 0 ? t('Beliebig oft') : t('{limit}-mal', { limit })]);

/** Kommt erst, wenn die Gruppe fertig ist. */
export default function InvitePeopleScreen() {
  const router = useRouter();
  const { name, invites: [invite] } = useGroup();
  const [days, setDays] = useState(7);
  if (!invite) return null;
  return (
    <Screen
      header={null}
      gap={20}
      top={16}
      footer={
        <Col gap={16}>
          <ShareRow title={t('Einladung zu „{name}“', { name })} />
          <Button variant="soft" label={t('Zur Gruppe')} onPress={() => router.dismissTo('/')} />
        </Col>
      }
    >
      <PottTitle title={t('Eure Gruppe steht!')} text={t('Link schicken oder Code scannen lassen.')} mood="phoning" />
      <InviteCard invite={invite} qrSize={152} />
      <List>
        <ListRow
          icon="clock"
          title={t('Gültig')}
          value={plural(days, t('Tag'), t('Tage'))}
          onPress={() => openOverlay(<ChoiceSheet title={t('Wie lange gilt die Einladung?')} options={validity()} value={days} onPick={(next) => { setDays(next); updateGroup({ invites: [{ ...invite, until: untilIn(next) }] }); }} />)}
        />
        <ListRow
          icon="people"
          title={t('Wie oft')}
          value={uses().find(([limit]) => limit === invite.limit)?.[1]}
          onPress={() => openOverlay(<ChoiceSheet title={t('Wie oft gilt die Einladung?')} options={uses()} value={invite.limit} onPick={(limit) => updateGroup({ invites: [{ ...invite, limit }] })} />)}
        />
      </List>
    </Screen>
  );
}
