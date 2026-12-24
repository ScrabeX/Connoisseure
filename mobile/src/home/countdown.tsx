import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Col, Row } from '@/components/layout';
import { Text } from '@/components/text';
import { colors } from '@/components/theme';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Zählt ab dem Öffnen herunter. Am letzten Tag in Kupfer und mit Sekunden. */
export function Countdown({ lastDay }: { lastDay: boolean }) {
  const [left, setLeft] = useState(lastDay ? 3 * HOUR + 12 * MINUTE + 40 : 2 * DAY + 14 * HOUR + 32 * MINUTE + 59);
  useEffect(() => {
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / MINUTE);
  const parts = lastDay
    ? [[two(hours), 'Stunden'], [two(minutes), 'Minuten'], [two(left % MINUTE), 'Sekunden']]
    : [[String(Math.floor(left / DAY)), 'Tage'], [String(hours % 24), 'Stunden'], [String(minutes), 'Minuten']];

  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: lastDay ? colors.accentFaint : colors.sunken }}>
      <Row gap={8}>
        <Text v="over" color="muted">Abgabe endet in</Text>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
      </Row>
      <Row gap={8} accessible accessibilityRole="timer" accessibilityLabel={parts.map((part) => part.join(' ')).join(', ')}>
        {parts.map(([value, unit]) => (
          <Col key={unit} gap={2} flex={1}>
            <Text v="numberXl" color={lastDay ? 'accent' : 'text'}>{value}</Text>
            <Text v="bodyS" color="muted">{unit}</Text>
          </Col>
        ))}
      </Row>
      <Text v="bodyS">{lastDay ? 'Heute' : 'Sonntag'}, 20:00 Uhr – dann ist der Topf zu.</Text>
    </View>
  );
}
