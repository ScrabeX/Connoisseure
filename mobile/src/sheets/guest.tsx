import { useState } from 'react';

import { Button } from '@/components/button';
import { TextField } from '@/components/field';
import { closeOverlay, Sheet } from '@/components/overlay';
import { t } from '@/lib/i18n';

export function GuestSheet({ taken, onAdd }: { taken: string[]; onAdd: (name: string) => void }) {
  const [value, setValue] = useState('');
  const name = value.trim();
  const twice = taken.includes(name);
  const add = () => {
    closeOverlay();
    onAdd(name);
  };
  return (
    <Sheet title={t('Gast hinzufügen')} footer={<Button size={48} label={t('Hinzufügen')} disabled={!name || twice} onPress={add} />}>
      <TextField
        label="Name"
        hint={t('Nur der Vorname, damit ihr wisst, wer wie bewertet hat.')}
        error={twice ? t('{name} ist schon dabei.', { name }) : undefined}
        value={value}
        onChangeText={setValue}
        autoFocus
        maxLength={20}
      />
    </Sheet>
  );
}
