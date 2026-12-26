import { haptic } from '@/components/button';
import { ChoiceRow, List } from '@/components/list';
import { Screen } from '@/components/screen';
import { t, type Key } from '@/lib/i18n';
import { appearances, chooseAppearance, useAppearance, type Appearance } from '@/settings/appearance';

const notes: Partial<Record<Appearance, Key>> = { auto: 'Wie dein Handy, auch wenn es abends von selbst wechselt' };

export default function AppearanceScreen() {
  const choice = useAppearance((state) => state.choice);
  return (
    <Screen title={t('Darstellung')}>
      <List inset={16} note={t('Gilt nur auf diesem Handy. Bilder, die du teilst, sehen immer gleich aus.')}>
        {(Object.keys(appearances) as Appearance[]).map((option) => {
          const note = notes[option];
          return (
            <ChoiceRow
              key={option}
              title={t(appearances[option])}
              subtitle={note && t(note)}
              selected={option === choice}
              onPress={() => {
                haptic('select');
                chooseAppearance(option);
              }}
            />
          );
        })}
      </List>
    </Screen>
  );
}
