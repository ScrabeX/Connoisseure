import { haptic } from '@/components/button';
import { ChoiceRow, List } from '@/components/list';
import { Screen } from '@/components/screen';
import { appearances, chooseAppearance, useAppearance, type Appearance } from '@/settings/appearance';

const notes: Partial<Record<Appearance, string>> = { auto: 'Wie dein Handy, auch wenn es abends von selbst wechselt' };

export default function AppearanceScreen() {
  const choice = useAppearance((state) => state.choice);
  return (
    <Screen title="Darstellung">
      <List inset={16} note="Gilt nur auf diesem Handy. Bilder, die du teilst, sehen immer gleich aus.">
        {(Object.keys(appearances) as Appearance[]).map((option) => (
          <ChoiceRow
            key={option}
            title={appearances[option]}
            subtitle={notes[option]}
            selected={option === choice}
            onPress={() => {
              haptic('select');
              chooseAppearance(option);
            }}
          />
        ))}
      </List>
    </Screen>
  );
}
