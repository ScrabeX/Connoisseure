import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { dayAndClock } from '@/demo/dates';
import { updateGroup, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';

export function DeadlineSheet() {
  const group = useGroup();
  const [deadline, setDeadline] = useState(group.deadline);
  const when = useWhen([
    { label: t('Topf schließt am'), kind: 'day', value: deadline, onChange: setDeadline },
    { label: t('Uhrzeit'), kind: 'time', value: deadline, onChange: setDeadline },
  ]);
  const save = () => {
    updateGroup({ deadline });
    closeOverlay();
    showToast(t('Der Topf schließt jetzt {when}.', { when: dayAndClock(deadline) }));
  };
  return (
    <Sheet title={t('Frist ändern')} footer={<><Button size={48} label={t('Frist ändern')} onPress={save} />{when.wheel}</>}>
      {when.fields}
      <Text v="bodyS" color="muted">{t('Alle bekommen Bescheid. Erinnerungen verschieben sich mit.')}</Text>
    </Sheet>
  );
}
