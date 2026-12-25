import { useState } from 'react';

import { haptic } from '@/components/button';
import { Card } from '@/components/card';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { HeaderAction, Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { categories, totalScore, type Scores } from '@/demo/data';
import { changeRules, useGroup } from '@/demo/store';
import { WeightSteppers } from '@/groups/rules';
import { formatScore } from '@/lib/format';

const example: Scores = [5, 3, 4, 4];

export default function WeightsScreen() {
  const back = useBack();
  const [weights, setWeights] = useState(useGroup().rules.weights);
  const nothing = weights.every((weight) => weight === 0);
  const save = () => {
    haptic('light');
    changeRules({ weights });
    back();
    showToast('Gesichert. Alle bekommen Bescheid.');
  };
  return (
    <Screen left="close" title="Gewichte" top={16} gap={20} right={<HeaderAction label="Sichern" disabled={nothing} onPress={save} />}>
      <Text color="muted">Je höher die Zahl, desto mehr zählt es. 0 heißt: zählt nicht.</Text>
      <Card gap={12} style={{ paddingVertical: 12 }}><WeightSteppers weights={weights} onChange={setWeights} /></Card>
      <Card>
        <Col gap={4}>
          <Text v="over" color="muted">Beispiel</Text>
          <Text>{nothing ? 'Mindestens eine Kategorie muss zählen.' : `${categories.map((name, i) => `${name} ${example[i]}`).join(', ')} → Gesamtnote ${formatScore(totalScore(example, weights))}`}</Text>
        </Col>
      </Card>
      <Text v="bodyS" color="muted" style={{ marginTop: -8, paddingHorizontal: 16 }}>Gilt sofort, auch für ein laufendes Festmahl. Fertige Festmahle behalten ihre Note.</Text>
    </Screen>
  );
}
