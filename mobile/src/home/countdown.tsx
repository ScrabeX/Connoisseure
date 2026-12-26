import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Col, Row } from '@/components/layout';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { clock, weekday } from '@/demo/dates';
import { isLastDay, type Group } from '@/demo/store';
import { t } from '@/lib/i18n';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Zählt ab dem Öffnen herunter. Am letzten Tag in Kupfer und mit Sekunden. */
export function Countdown({ group }: { group: Group }) {
  const { colors } = useTheme();
  const { deadline, now } = group;
  const lastDay = isLastDay(group);
  const [left, setLeft] = useState(Math.max(0, Math.floor((deadline.getTime() - now.getTime()) / 1000)));
  useEffect(() => {
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / MINUTE);
  const parts = lastDay
    ? [[two(hours), t('Stunden')], [two(minutes), t('Minuten')], [two(left % MINUTE), t('Sekunden')]]
    : [[String(Math.floor(left / DAY)), t('Tage')], [String(hours % 24), t('Stunden')], [String(minutes), t('Minuten')]];

  return (
    <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: lastDay ? colors.accentFaint : colors.sunken }}>
      <Row gap={8}>
        <Text v="over" color="muted">{t('Abgabe endet in')}</Text>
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
      <Text v="bodyS">{t('{x}, {time} Uhr – dann ist der Topf zu.', { x: lastDay ? t('Heute') : weekday(deadline), time: clock(deadline) })}</Text>
    </View>
  );
}
