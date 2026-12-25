import { ChoiceRow, List } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';

/** Eine von wenigen Möglichkeiten, gilt sofort beim Antippen. */
export function ChoiceSheet<T>({ title, options, value, onPick }: { title: string; options: [value: T, label: string][]; value: T; onPick: (value: T) => void }) {
  return (
    <Sheet title={title}>
      <List look="sunken" inset={16}>
        {options.map(([option, label]) => (
          <ChoiceRow
            key={label}
            title={label}
            selected={option === value}
            onPress={() => {
              closeOverlay();
              onPick(option);
            }}
          />
        ))}
      </List>
    </Sheet>
  );
}
