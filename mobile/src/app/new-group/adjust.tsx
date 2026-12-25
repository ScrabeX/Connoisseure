import type { ReactNode } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Segments, Stepper } from '@/components/field';
import { Col } from '@/components/layout';
import { Screen } from '@/components/screen';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { useWhen } from '@/components/when';
import { clock, withTime } from '@/demo/dates';
import { changeNewGroup, useDemo, type Rules } from '@/demo/store';
import { found } from '@/groups/found';
import { inShort, WeightSteppers } from '@/groups/rules';
import { StepBar } from '@/groups/step-bar';

function Rule({ title, text, tip, children }: { title: string; text: string; tip: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card gap={14}>
      <Col gap={4}>
        <Text v="labelL" accessibilityRole="header">{title}</Text>
        <Text v="bodyS" color="muted">{text}</Text>
        <Text v="bodyS" style={{ marginTop: 4 }}><Bold style={{ color: colors.accent }}>Pott empfiehlt: </Bold>{tip}</Text>
      </Col>
      {children}
    </Card>
  );
}

export default function AdjustRulesScreen() {
  const { rules } = useDemo((state) => state.newGroup);
  const change = (patch: Partial<Rules>) => changeNewGroup({ rules: { ...rules, ...patch } });
  const [hour, minute] = rules.time.split(':');
  const when = useWhen([{ label: 'Uhrzeit', kind: 'time', value: withTime(new Date(), hour, minute), onChange: (time) => change({ time: clock(time) }) }]);
  return (
    <Screen title="Regeln anpassen" top={16} gap={16} footer={<><Button label="Fertig" onPress={found} />{when.wheel}</>}>
      <StepBar step={2} />
      <Rule title="Planung" text={rules.planned ? 'Erst zusagen, dann auslosen.' : 'Erst auslosen, dann einen Abend suchen.'} tip="„Mit Termin“ bei vollen Kalendern.">
        <Segments small options={[{ value: 'planned', label: 'Mit Termin' }, { value: 'spontaneous', label: 'Spontan' }]} value={rules.planned ? 'planned' : 'spontaneous'} onChange={(value) => change({ planned: value === 'planned' })} />
      </Rule>
      <Rule title="Start ab" text="So viele müssen dabei sein." tip="4 Leute. Dann ist der Tisch voll.">
        <Stepper label="Mindestens" hint={inShort(rules).minimum} min={2} max={30} value={rules.minimum} onChange={(minimum) => change({ minimum })} />
      </Rule>
      <Rule title="Goldene Tickets" text="Zum Tauschen oder Nachreichen." tip="1 Ticket. Das bleibt fair.">
        <Stepper label="Pro Person" min={0} max={5} value={rules.tickets} onChange={(tickets) => change({ tickets })} />
      </Rule>
      <Rule title="Frist zum Vorschlagen" text="So lange ist der Topf nach dem Start offen." tip="7 Tage. Kürzer wird es hektisch.">
        <Stepper label="Tage" max={30} value={rules.days} onChange={(days) => change({ days })} />
        {when.fields}
      </Rule>
      <Rule title="Gewichtung der Noten" text="So viel zählt jede Kategorie." tip="Essen dreifach. Darum geht es ja.">
        <Col gap={8}><WeightSteppers weights={rules.weights} onChange={(weights) => change({ weights })} /></Col>
      </Rule>
    </Screen>
  );
}
