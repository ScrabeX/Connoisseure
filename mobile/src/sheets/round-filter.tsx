import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import type { Feast } from '@/demo/data';
import { useGroup } from '@/demo/store';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';

/** `null` heißt alle Runden. */
export function RoundFilterSheet({ value, onApply }: { value: number | null; onApply: (round: number | null) => void }) {
  const group = useGroup();
  const [picked, setPicked] = useState(value);
  const apply = () => {
    onApply(picked);
    closeOverlay();
  };
  const count = (feasts: Feast[]) => plural(feasts.length, 'Restaurant', 'Restaurants');
  return (
    <Sheet title={t('Runde wählen')} footer={<Button size={48} label={t('Anzeigen')} onPress={apply} />}>
      <RadioRow title={t('Alle Runden')} selected={picked === null} onPress={() => setPicked(null)} />
      {group.done.length > 0 && (
        <RadioRow title={t('Runde {round} · läuft', { round: group.round })} subtitle={count(group.done)} selected={picked === group.round} onPress={() => setPicked(group.round)} />
      )}
      {group.rounds.map((round) => (
        <RadioRow key={round.no} title={t('Runde {no}', { no: round.no })} subtitle={count(round.feasts)} selected={picked === round.no} onPress={() => setPicked(round.no)} />
      ))}
    </Sheet>
  );
}
