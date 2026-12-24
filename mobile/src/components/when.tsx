import { useState } from 'react';

import { DateField } from './date-field';
import { Wheel } from './wheel';
import { clock, days, hours, longDay, minutes, wheelDay, withTime } from '@/demo/dates';

type WhenProps = { value: Date; onChange: (value: Date) => void; dateLabel?: string; timeLabel?: string; dateHint?: string; lockDate?: boolean; start?: 'day' | 'time' | 'none' };

/** Datum und Uhrzeit. Ein Tipp auf das Feld klappt das Rad darunter auf. */
export function When({ value, onChange, dateLabel = 'Datum', timeLabel = 'Uhrzeit', dateHint, lockDate = false, start = 'none' }: WhenProps) {
  const [open, setOpen] = useState(start);
  const [hour, minute] = clock(value).split(':');
  const wheel = {
    day: <Wheel key="day" columns={[{ options: days.map(wheelDay), value: wheelDay(value), onChange: (picked) => onChange(withTime(days.find((day) => wheelDay(day) === picked) ?? value, hour, minute)) }]} />,
    time: (
      <Wheel
        key="time"
        columns={[
          { options: hours, value: hour, onChange: (picked) => onChange(withTime(value, picked, minute)) },
          { options: minutes, value: minute, onChange: (picked) => onChange(withTime(value, hour, picked)) },
        ]}
      />
    ),
    none: null,
  };
  const toggle = (field: 'day' | 'time') => setOpen(open === field ? 'none' : field);
  return (
    <>
      <DateField label={dateLabel} icon="calendar" value={longDay(value)} hint={dateHint} active={open === 'day'} locked={lockDate} onPress={() => toggle('day')} />
      {open === 'day' && wheel.day}
      <DateField label={timeLabel} icon="clock" value={clock(value)} active={open === 'time'} onPress={() => toggle('time')} />
      {open === 'time' && wheel.time}
    </>
  );
}
