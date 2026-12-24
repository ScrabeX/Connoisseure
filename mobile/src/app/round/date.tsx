import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { addDays, clock, shortDay, withTime } from '@/demo/dates';
import { setFeastDate, useGroup } from '@/demo/store';

export default function FeastDateScreen() {
  const router = useRouter();
  const group = useGroup();
  const [date, setDate] = useState(group.date);
  const [answerBy, setAnswerBy] = useState(group.answerBy);
  const pickDay = (day: Date) => {
    setDate(day);
    setAnswerBy(withTime(addDays(day, -1), '20', '00'));
  };
  const when = useWhen(
    [
      { label: 'Datum', kind: 'day', value: date, onChange: pickDay },
      { label: 'Uhrzeit', kind: 'time', value: date, onChange: setDate },
      {
        label: 'Antworten bis', kind: 'day', icon: 'bell', value: answerBy, onChange: setAnswerBy,
        text: `${answerBy.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'short' })}, ${clock(answerBy)}`, hint: 'Wer bis dahin nicht antwortet, wird nicht ausgelost.',
      },
    ],
    'Datum',
  );
  const save = () => {
    setFeastDate(date, answerBy);
    router.dismissTo('/');
    showToast(`Alle sind gefragt. Antwort bis ${shortDay(answerBy)}`);
  };

  return (
    <Screen left="close" top={16} gap={20} footer={<><Button icon="calendar" label="Termin festlegen" onPress={save} />{when.wheel}</>}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">Wann ist das Festmahl?</Text>
        <Text v="bodyL" color="muted">Danach sagen alle zu oder ab. Ausgelost wird nur unter denen, die können.</Text>
      </Col>
      {when.fields}
    </Screen>
  );
}
