import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { untilIn, updateGroup, useGroup } from '@/demo/store';
import { InviteCard } from '@/groups/invite-card';
import { plural } from '@/lib/format';
import { StepBar } from '@/groups/step-bar';
import { ChoiceSheet } from '@/sheets/choice';

const validity = [1, 7, 30].map((days): [number, string] => [days, plural(days, 'Tag', 'Tage')]);
const uses = [0, 5, 10, 20].map((limit): [number, string] => [limit, limit === 0 ? 'Beliebig oft' : `${limit}-mal`]);

export default function InvitePeopleScreen() {
  const router = useRouter();
  const [invite] = useGroup().invites;
  const [days, setDays] = useState(7);
  if (!invite) return null;
  return (
    <Screen title="Neue Gruppe" left="none" top={16} gap={20} footer={<Button variant="outline" label="Fertig" onPress={() => router.dismissTo('/')} />}>
      <StepBar step={3} />
      <PottTitle title="Leute einladen" text="Schick den Link in eure Chatgruppe oder lass den Code scannen." mood="phoning" />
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
