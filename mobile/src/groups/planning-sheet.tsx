import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet, showToast } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { changeRules, getGroup } from '@/demo/store';

export function PlanningSheet() {
  const [planned, setPlanned] = useState(getGroup().rules.planned);
  const save = () => {
    changeRules({ planned });
    closeOverlay();
    showToast('Gesichert. Alle bekommen Bescheid.');
  };
  return (
    <Sheet title="Planung" footer={<Button size={48} label="Sichern" onPress={save} />}>
      <RadioRow title="Mit Termin" subtitle="Du legst Datum und Uhrzeit fest, alle sagen zu oder ab. Ausgelost wird nur unter Zusagen." selected={planned} onPress={() => setPlanned(true)} />
      <RadioRow title="Spontan" subtitle="Erst auslosen. Wer dran ist, sucht dann einen Abend, der passt." selected={!planned} onPress={() => setPlanned(false)} />
    </Sheet>
  );
}
