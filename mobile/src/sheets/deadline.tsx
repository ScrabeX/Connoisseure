import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { dayAndClock } from '@/demo/dates';
import { updateGroup, useGroup } from '@/demo/store';

export function DeadlineSheet() {
  const group = useGroup();
  const [deadline, setDeadline] = useState(group.deadline);
  const when = useWhen([
    { label: 'Topf schließt am', kind: 'day', value: deadline, onChange: setDeadline },
    { label: 'Uhrzeit', kind: 'time', value: deadline, onChange: setDeadline },
  ]);
  const save = () => {
    updateGroup({ deadline });
    closeOverlay();
    showToast(`Der Topf schließt jetzt ${dayAndClock(deadline)}.`);
  };
  return (
    <Sheet title="Frist ändern" footer={<><Button size={48} label="Frist ändern" onPress={save} />{when.wheel}</>}>
      {when.fields}
      <Text v="bodyS" color="muted">Alle bekommen Bescheid. Erinnerungen verschieben sich mit.</Text>
    </Sheet>
  );
}
