import { useState } from 'react';

import { Button } from '@/components/button';
import { closeOverlay, Sheet } from '@/components/overlay';
import { RadioRow } from '@/components/radio';
import { useGroup } from '@/demo/store';

/** `null` heißt alle Runden. */
export function RoundFilterSheet({ value, onApply }: { value: number | null; onApply: (round: number | null) => void }) {
  const group = useGroup();
  const [picked, setPicked] = useState(value);
  const apply = () => {
    onApply(picked);
    closeOverlay();
  };
  const count = (n: number) => `${n} ${n === 1 ? 'Restaurant' : 'Restaurants'}`;
  return (
    <Sheet title="Runde wählen" footer={<Button size={48} label="Anzeigen" onPress={apply} />}>
      <RadioRow title="Alle Runden" selected={picked === null} onPress={() => setPicked(null)} />
      {group.done.length > 0 && (
        <RadioRow title={`Runde ${group.round}${group.phase === 'finished' ? '' : ' · läuft'}`} subtitle={count(group.done.length)} selected={picked === group.round} onPress={() => setPicked(group.round)} />
      )}
      {group.rounds.map((round) => (
        <RadioRow key={round.no} title={`Runde ${round.no}`} subtitle={count(round.feasts.length)} selected={picked === round.no} onPress={() => setPicked(round.no)} />
      ))}
    </Sheet>
  );
}
