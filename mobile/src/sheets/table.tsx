import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, haptic } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { bookTable, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';

/** Der Tisch ist reserviert. Mit Termin steht der Tag schon fest, spontan sucht man ihn hier aus. */
export function TableSheet() {
  const router = useRouter();
  const { date, rules } = useGroup();
  const [value, setValue] = useState(date);
  const time = rules.planned ? t('Uhrzeit der Reservierung') : t('Uhrzeit');
  const when = useWhen(
    [
      { label: t('Datum'), kind: 'day', value, onChange: setValue, locked: rules.planned, hint: rules.planned ? t('Steht durch die Termin-Abstimmung fest.') : undefined },
      { label: time, kind: 'time', value, onChange: setValue },
    ],
    rules.planned ? time : t('Datum'),
  );

  const confirm = () => {
    haptic('success');
    bookTable(value);
    closeOverlay();
    router.dismissTo('/');
    showToast(t('Der Tisch steht. Alle wissen Bescheid.'));
  };

  return (
    <Sheet title={t('Tisch bestätigen')} footer={<><Button size={48} icon="table" label={t('Tisch bestätigen')} onPress={confirm} />{when.wheel}</>}>
      {when.fields}
      {rules.planned && <Text v="bodyS" color="muted">{t('Alle bekommen sofort Bescheid und können den Termin in ihren Kalender holen.')}</Text>}
    </Sheet>
  );
}
