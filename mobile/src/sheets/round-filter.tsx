import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import type { Feast } from '@/demo/data';
import { useGroup } from '@/demo/store';
import { plural } from '@/lib/format';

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
    <Sheet title="Runde wählen" footer={<Button size={48} label="Anzeigen" onPress={apply} />}>
      <RadioRow title="Alle Runden" selected={picked === null} onPress={() => setPicked(null)} />
      {group.done.length > 0 && (
        <RadioRow title={`Runde ${group.round} · läuft`} subtitle={count(group.done)} selected={picked === group.round} onPress={() => setPicked(group.round)} />
      )}
      {group.rounds.map((round) => (
        <RadioRow key={round.no} title={`Runde ${round.no}`} subtitle={count(round.feasts)} selected={picked === round.no} onPress={() => setPicked(round.no)} />
      ))}
    </Sheet>
  );
}
