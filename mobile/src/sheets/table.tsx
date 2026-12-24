import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, haptic } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { Text } from '@/components/text';
import { When } from '@/components/when';
import { bookTable, useGroup } from '@/demo/store';

/** Der Tisch ist reserviert. Mit Termin steht der Tag schon fest, spontan sucht man ihn hier aus. */
export function TableSheet() {
  const router = useRouter();
  const { date, rules } = useGroup();
  const [value, setValue] = useState(date);

  const confirm = () => {
    haptic('success');
    bookTable(value);
    closeOverlay();
    router.dismissTo('/');
    showToast('Der Tisch steht. Alle wissen Bescheid.');
  };

  return (
    <Sheet title="Tisch bestätigen" footer={<Button size={48} icon="table" label="Tisch bestätigen" onPress={confirm} />}>
      <When
        value={value}
        onChange={setValue}
        lockDate={rules.planned}
        dateHint={rules.planned ? 'Steht durch die Termin-Abstimmung fest.' : undefined}
        timeLabel={rules.planned ? 'Uhrzeit der Reservierung' : 'Uhrzeit'}
        start={rules.planned ? 'time' : 'day'}
      />
      <Text v="bodyS" color="muted">Alle bekommen sofort Bescheid und können den Termin in ihren Kalender holen.</Text>
    </Sheet>
  );
}
