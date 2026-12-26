import { useState } from 'react';
import { TextInput } from 'react-native';

import { Button } from '@/components/button';
import { Row } from '@/components/layout';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text, textStyles } from '@/components/text';
import { useTheme } from '@/components/theme';
import { setNote, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

const MAX = 140;

export function NoteCounter({ note }: { note: string }) {
  return <Text v="bodyS" color="muted" style={{ fontVariant: ['tabular-nums'] }}>{note.length} / {MAX}</Text>;
}

/** Feld für die eigene Notiz, in Potts Schrift. */
export function NoteInput({ value, onChange, tall = false, autoFocus }: { value: string; onChange: (note: string) => void; tall?: boolean; autoFocus?: boolean }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const thick = focused ? 2 : 1;
  return (
    <TextInput
      accessibilityLabel={t('Deine Notiz')}
      value={value}
      onChangeText={onChange}
      autoFocus={autoFocus}
      maxLength={MAX}
      multiline={tall}
      selectionColor={colors.primary}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        textStyles.voice,
        {
          minHeight: tall ? 96 : 48, paddingVertical: tall ? 16 - thick : 0, paddingHorizontal: 16 - thick, borderRadius: 16, borderWidth: thick,
          borderColor: focused ? colors.primary : colors.control, backgroundColor: colors.sunken, color: colors.text,
        },
        !tall && { lineHeight: undefined },
      ]}
    />
  );
}

/** Notiz zu einem gemerkten Restaurant ändern. */
export function NoteSheet({ restaurantId }: { restaurantId: string }) {
  const saved = useDemo((state) => state.saved.find((entry) => entry.restaurantId === restaurantId));
  const [note, setText] = useState(saved?.note ?? '');
  const save = () => {
    setNote(restaurantId, note.trim());
    closeOverlay();
  };
  return (
    <Sheet title={t('Deine Notiz')} footer={<Button label={t('Sichern')} onPress={save} />}>
      <NoteInput tall value={note} onChange={setText} />
      <Row gap={16} align="flex-start" style={{ marginTop: -8 }}>
        <Text v="bodyS" color="muted" style={{ flex: 1 }}>{t('Siehst nur du. Beim Vorschlagen steht sie schon drin.')}</Text>
        <NoteCounter note={note} />
      </Row>
    </Sheet>
  );
}
