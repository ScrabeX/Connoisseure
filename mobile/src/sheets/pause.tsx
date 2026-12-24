import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { pauseRound } from '@/demo/store';

export function PauseSheet() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [until, setUntil] = useState(new Date(2027, 0, 6));
  const when = useWhen([{ label: 'Bis', kind: 'day', value: until, onChange: setUntil }]);
  const pause = () => {
    pauseRound(open ? null : until);
    closeOverlay();
    router.dismissTo('/');
    showToast('Die Runde macht Pause.', { icon: 'pause' });
  };
  return (
    <Sheet title="Runde pausieren" footer={<><Button size={48} icon="pause" label="Runde pausieren" onPress={pause} />{!open && when.wheel}</>}>
      <RadioRow title="Bis zu einem Datum" selected={!open} onPress={() => setOpen(false)} />
      {!open && when.fields}
      <RadioRow title="Bis ich fortsetze" selected={open} onPress={() => setOpen(true)} />
      <Text v="bodyS" color="muted">Frist und Erinnerungen stehen still. Lose bleiben im Topf.</Text>
    </Sheet>
  );
}
