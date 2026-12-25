import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Banner } from '@/components/card';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Slot } from '@/components/swap';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { addDays, clock, shortDay, wheelDay, withTime } from '@/demo/dates';
import { changeFeastDate, setFeastDate, useGroup } from '@/demo/store';

/** Legt den Termin fest. Wird schon darüber abgestimmt, ändert er sich hier, und alle sind noch mal gefragt. */
export default function FeastDateScreen() {
  const router = useRouter();
  const group = useGroup();
  // Bleibt so, während der Screen nach dem Sichern hinausgleitet.
  const [before] = useState(group);
  const [date, setDate] = useState(group.date);
  const [answerBy, setAnswerBy] = useState(group.answerBy);
  const change = before.phase === 'voting';
  const moved = change && date.getTime() !== before.date.getTime();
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
    if (change) {
      changeFeastDate(date, answerBy);
      router.back();
      showToast('Alle wissen Bescheid.');
    } else {
      setFeastDate(date, answerBy);
      router.dismissTo('/');
      showToast(`Alle sind gefragt. Antwort bis ${shortDay(answerBy)}`);
    }
  };

  const label = change ? 'Termin ändern' : 'Termin festlegen';
  const lost = before.yes.length;
  return (
    <Screen
      left="close"
      top={16}
      gap={20}
      footer={
        <>
          {moved && (
            <Slot style={{ marginBottom: 8 }}>
              <Banner
                tone="warning"
                icon="warning"
                title="Alle müssen neu zusagen"
                text={`${lost === 0 ? '' : lost === 1 ? 'Die Zusage von bisher zählt dann nicht mehr. ' : `Die ${lost} Zusagen von bisher zählen dann nicht mehr. `}Alle bekommen Bescheid.`}
              />
            </Slot>
          )}
          <Button icon="calendar" label={label} disabled={change && !moved && answerBy.getTime() === before.answerBy.getTime()} onPress={save} />
          {when.wheel}
        </>
      }
    >
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{change ? label : 'Wann ist das Festmahl?'}</Text>
        <Text v="bodyL" color="muted">{change ? `Bisher ${wheelDay(before.date)}, ${clock(before.date)}.` : 'Danach sagen alle zu oder ab. Ausgelost wird nur unter denen, die können.'}</Text>
      </Col>
      {when.fields}
    </Screen>
  );
}
