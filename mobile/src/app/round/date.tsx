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
import { locale, t } from '@/lib/i18n';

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
      { label: t('Datum'), kind: 'day', value: date, onChange: pickDay },
      { label: t('Uhrzeit'), kind: 'time', value: date, onChange: setDate },
      {
        label: t('Antworten bis'), kind: 'day', icon: 'bell', value: answerBy, onChange: setAnswerBy,
        text: `${answerBy.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' })}, ${clock(answerBy)}`, hint: t('Wer bis dahin nicht antwortet, wird nicht ausgelost.'),
      },
    ],
    t('Datum'),
  );
  const save = () => {
    if (change) {
      changeFeastDate(date, answerBy);
      router.back();
      showToast(t('Alle wissen Bescheid.'));
    } else {
      setFeastDate(date, answerBy);
      router.dismissTo('/');
      showToast(t('Alle sind gefragt. Antwort bis {day}', { day: shortDay(answerBy) }));
    }
  };

  const label = change ? t('Termin ändern') : t('Termin festlegen');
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
                title={t('Alle müssen neu zusagen')}
                text={t('{x}Alle bekommen Bescheid.', { x: lost === 0 ? '' : lost === 1 ? t('Die Zusage von bisher zählt dann nicht mehr. ') : t('Die {lost} Zusagen von bisher zählen dann nicht mehr. ', { lost }) })}
              />
            </Slot>
          )}
          <Button icon="calendar" label={label} disabled={change && !moved && answerBy.getTime() === before.answerBy.getTime()} onPress={save} />
          {when.wheel}
        </>
      }
    >
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{change ? label : t('Wann ist das Festmahl?')}</Text>
        <Text v="bodyL" color="muted">{change ? t('Bisher {day}, {time}.', { day: wheelDay(before.date), time: clock(before.date) }) : t('Danach sagen alle zu oder ab. Ausgelost wird nur unter denen, die können.')}</Text>
      </Col>
      {when.fields}
    </Screen>
  );
}
