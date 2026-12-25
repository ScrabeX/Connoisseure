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
import { ChoiceSheet } from '@/sheets/choice';
import { ShareRow } from '@/sheets/share';

const validity = [1, 7, 30].map((days): [number, string] => [days, plural(days, 'Tag', 'Tage')]);
const uses = [0, 5, 10, 20].map((limit): [number, string] => [limit, limit === 0 ? 'Beliebig oft' : `${limit}-mal`]);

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
          <ShareRow title={`Einladung zu „${name}“`} />
          <Button variant="soft" label="Zur Gruppe" onPress={() => router.dismissTo('/')} />
        </Col>
      }
    >
      <PottTitle title="Eure Gruppe steht!" text="Link schicken oder Code scannen lassen." mood="phoning" />
      <InviteCard invite={invite} qrSize={152} />
      <List>
        <ListRow
          icon="clock"
          title="Gültig"
          value={plural(days, 'Tag', 'Tage')}
          onPress={() => openOverlay(<ChoiceSheet title="Wie lange gilt die Einladung?" options={validity} value={days} onPick={(next) => { setDays(next); updateGroup({ invites: [{ ...invite, until: untilIn(next) }] }); }} />)}
        />
        <ListRow
          icon="people"
          title="Wie oft"
          value={uses.find(([limit]) => limit === invite.limit)?.[1]}
          onPress={() => openOverlay(<ChoiceSheet title="Wie oft gilt die Einladung?" options={uses} value={invite.limit} onPick={(limit) => updateGroup({ invites: [{ ...invite, limit }] })} />)}
        />
      </List>
    </Screen>
  );
}
