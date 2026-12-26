import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { changeRules, getGroup } from '@/demo/store';
import { t } from '@/lib/i18n';

export function PlanningSheet() {
  const [planned, setPlanned] = useState(getGroup().rules.planned);
  const save = () => {
    changeRules({ planned });
    closeOverlay();
    showToast(t('Gesichert. Alle bekommen Bescheid.'));
  };
  return (
    <Sheet title={t('Planung')} footer={<Button size={48} label={t('Sichern')} onPress={save} />}>
      <RadioRow title={t('Mit Termin')} subtitle={t('Du legst Datum und Uhrzeit fest, alle sagen zu oder ab. Ausgelost wird nur unter Zusagen.')} selected={planned} onPress={() => setPlanned(true)} />
      <RadioRow title={t('Spontan')} subtitle={t('Erst auslosen. Wer dran ist, sucht dann einen Abend, der passt.')} selected={!planned} onPress={() => setPlanned(false)} />
    </Sheet>
  );
}
