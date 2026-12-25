import { useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/field';
import { closeOverlay, Sheet } from '@/components/overlay';

export function GuestSheet({ taken, onAdd }: { taken: string[]; onAdd: (name: string) => void }) {
  const [value, setValue] = useState('');
  const name = value.trim();
  const twice = taken.includes(name);
  const add = () => {
    closeOverlay();
    onAdd(name);
  };
  return (
    <Sheet title="Gast hinzufügen" footer={<Button size={48} label="Hinzufügen" disabled={!name || twice} onPress={add} />}>
      <TextField
        label="Name"
        hint="Nur der Vorname, damit ihr wisst, wer wie bewertet hat."
        error={twice ? `${name} ist schon dabei.` : undefined}
        value={value}
        onChangeText={setValue}
        autoFocus
        maxLength={20}
      />
    </Sheet>
  );
}
