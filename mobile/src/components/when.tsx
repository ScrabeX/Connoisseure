import { useState } from 'react';
import { Pressable } from 'react-native';

import { Icon, type IconName } from './icon';
import { Col } from './layout';
import { Text } from './text';
import { useTheme } from './theme';
import { Wheel } from './wheel';
import { clock, daysAround, hours, longDay, minutes, wheelDay, withTime } from '@/demo/dates';

type Field = {
  label: string;
  kind: 'day' | 'time';
  value: Date;
  onChange: (value: Date) => void;
  icon?: IconName;
  /** Andere Schreibweise als „Freitag, 18. Dezember“. */
  text?: string;
  hint?: string;
  locked?: boolean;
  /** Eigene Auswahl statt der Wochen rund um den Tag. Das Rad steht dann im Formular, nicht im Fuß. */
  days?: Date[];
};

/** Sieht aus wie ein Textfeld, öffnet aber das Datumsrad. */
function DateField({ label, kind, value, icon = kind === 'day' ? 'calendar' : 'clock', text = kind === 'day' ? longDay(value) : clock(value), hint, locked = false, active, onPress }: Field & { active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Col gap={6}>
      <Text v="labelS" color={locked ? 'disabled' : 'text'}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        accessibilityState={{ selected: active, disabled: locked }}
        disabled={locked}
        onPress={onPress}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: active ? 15 : 16, borderRadius: 16,
          borderWidth: active ? 2 : 1, borderColor: active ? colors.primary : locked ? colors.line : colors.control, backgroundColor: locked ? colors.fill : colors.surface,
        }}
      >
        <Icon name={icon} color="muted" />
        <Text v="bodyL" color={locked ? 'disabled' : 'text'} style={{ flex: 1 }}>{text}</Text>
      </Pressable>
      {hint && <Text v="bodyS" color="muted">{hint}</Text>}
    </Col>
  );
}

function DayWheel({ value, onChange, ...field }: Pick<Field, 'value' | 'onChange' | 'days'>) {
  const [days] = useState(() => field.days ?? daysAround(value));
  const [hour, minute] = clock(value).split(':');
  return <Wheel inline={!!field.days} columns={[{ options: days.map(wheelDay), value: wheelDay(value), onChange: (picked) => onChange(withTime(days.find((day) => wheelDay(day) === picked) ?? value, hour, minute)) }]} />;
}

export function TimeWheel({ value, onChange }: Pick<Field, 'value' | 'onChange' | 'days'>) {
  const [hour, minute] = clock(value).split(':');
  return (
    <Wheel
      columns={[
        { options: hours, value: hour, onChange: (picked) => onChange(withTime(value, picked, minute)) },
        { options: minutes, value: minute, onChange: (picked) => onChange(withTime(value, hour, picked)) },
      ]}
    />
  );
}

/** Felder für Datum und Uhrzeit. Das Rad zum aktiven Feld gehört wie eine Tastatur ganz nach unten, also als Letztes in den Fuß, außer bei Feldern mit `days`. */
export function useWhen(fields: Field[], start?: string) {
  const [active, setActive] = useState(start);
  const field = fields.find(({ label }) => label === active);
  const FieldWheel = field?.kind === 'time' ? TimeWheel : DayWheel;
  return {
    fields: fields.map((item) => <DateField key={item.label} {...item} active={item === field} onPress={() => setActive(item === field ? undefined : item.label)} />),
    wheel: field && <FieldWheel key={field.label} value={field.value} onChange={field.onChange} days={field.days} />,
  };
}
