import { useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { haptic } from '@/components/button';
import { Chip, Stepper } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { List } from '@/components/list';
import { showToast } from '@/components/overlay';
import { HeaderAction, Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { TimeWheel } from '@/components/when';
import { clock, withTime } from '@/demo/dates';
import { changeRules, useGroup, type Rules } from '@/demo/store';
import { t } from '@/lib/i18n';

const reminders: Rules['reminders'] = ['3 Tage', '2 Tage', '1 Tag', '6 Std.', '2 Std.', '1 Std.', '30 Min.'];
const cell: ViewStyle = { paddingVertical: 12, paddingHorizontal: 16 };

/** Mitmachen, Frist und Erinnerungen. */
export default function DeadlinesScreen() {
  const { colors } = useTheme();
  const back = useBack();
  const [rules, setRules] = useState(useGroup().rules);
  const [picking, setPicking] = useState(false);
  const change = (patch: Partial<Rules>) => setRules({ ...rules, ...patch });
  const [hour, minute] = rules.time.split(':');
  const save = () => {
    haptic('light');
    changeRules(rules);
    back();
    showToast(t('Gesichert. Alle bekommen Bescheid.'));
  };
  return (
    <Screen
      left="close"
      title={t('Fristen')}
      top={12}
      right={<HeaderAction label={t('Sichern')} onPress={save} />}
      footer={picking && <TimeWheel value={withTime(new Date(), hour, minute)} onChange={(time) => change({ time: clock(time) })} />}
    >
      <List title={t('Mitmachen')} inset={16}>
        <View style={cell}><Stepper strong label={t('Start ab')} hint={t('Leute, die dabei sind')} min={2} max={30} value={rules.minimum} onChange={(minimum) => change({ minimum })} /></View>
        <View style={cell}><Stepper strong label={t('Goldene Tickets')} hint={t('pro Person und Runde')} min={0} max={5} value={rules.tickets} onChange={(tickets) => change({ tickets })} /></View>
      </List>
      <List title={t('Frist')} inset={16}>
        <View style={cell}><Stepper strong label={t('Topf offen')} hint={rules.days === 1 ? t('Tag nach dem Start') : t('Tage nach dem Start')} max={30} value={rules.days} onChange={(days) => change({ days })} /></View>
        <Row justify="space-between" gap={16} style={[cell, { minHeight: 68 }]}>
          <Text v="labelL">{t('Uhrzeit')}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Uhrzeit ändern, jetzt {time}', { time: rules.time })}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking(!picking)}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: picking ? colors.primary : colors.fill, backgroundColor: picking ? colors.surface : colors.fill }}
          >
            <Text v="numberM">{rules.time}</Text>
          </Pressable>
        </Row>
      </List>
      <Col gap={12}>
        <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{t('Erinnern vor der Frist')}</Text>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {reminders.map((when) => {
            const selected = rules.reminders.includes(when);
            return <Chip key={when} big label={t(when)} selected={selected} onPress={() => change({ reminders: selected ? rules.reminders.filter((other) => other !== when) : [...rules.reminders, when] })} />;
          })}
        </Row>
        <Text v="bodyS" color="muted" style={{ paddingHorizontal: 16 }}>{t('Nur wer noch keinen Vorschlag hat, wird erinnert.')}</Text>
      </Col>
    </Screen>
  );
}
