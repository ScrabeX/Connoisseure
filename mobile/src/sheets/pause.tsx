import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { pauseRound } from '@/demo/store';
import { t } from '@/lib/i18n';

export function PauseSheet() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [until, setUntil] = useState(new Date(2027, 0, 6));
  const when = useWhen([{ label: t('Bis'), kind: 'day', value: until, onChange: setUntil }]);
  const pause = () => {
    pauseRound(open ? null : until);
    closeOverlay();
    router.dismissTo('/');
    showToast(t('Die Runde macht Pause.'), { icon: 'pause' });
  };
  return (
    <Sheet title={t('Runde pausieren')} footer={<><Button size={48} icon="pause" label={t('Runde pausieren')} onPress={pause} />{!open && when.wheel}</>}>
      <RadioRow title={t('Bis zu einem Datum')} selected={!open} onPress={() => setOpen(false)} />
      {!open && when.fields}
      <RadioRow title={t('Bis ich fortsetze')} selected={open} onPress={() => setOpen(true)} />
      <Text v="bodyS" color="muted">{t('Frist und Erinnerungen stehen still. Lose bleiben im Topf.')}</Text>
    </Sheet>
  );
}
