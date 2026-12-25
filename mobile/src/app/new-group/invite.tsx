import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { untilIn, updateGroup, useGroup } from '@/demo/store';
import { InviteCard, ShareInvite } from '@/groups/invite-card';
import { plural } from '@/lib/format';
import { ChoiceSheet } from '@/sheets/choice';

const validity = [1, 7, 30].map((days): [number, string] => [days, plural(days, 'Tag', 'Tage')]);
const uses = [0, 5, 10, 20].map((limit): [number, string] => [limit, limit === 0 ? 'Beliebig oft' : `${limit}-mal`]);

/** Kommt erst, wenn die Gruppe fertig ist. */
export default function InvitePeopleScreen() {
  const router = useRouter();
  const [invite] = useGroup().invites;
  const [days, setDays] = useState(7);
  if (!invite) return null;
  return (
    <Screen
      title="Leute einladen"
      left="none"
      gap={20}
      footer={
        <>
          <ShareInvite />
          <Button variant="text" label="Zur Gruppe" onPress={() => router.dismissTo('/')} />
        </>
      }
    >
      <PottTitle title="Eure Gruppe steht!" text="Schick den Link in eure Chatgruppe oder lass den Code scannen." mood="phoning" />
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
