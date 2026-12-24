import { Progress } from '@/components/card';
import { Col } from '@/components/layout';
import { Text } from '@/components/text';

const STEPS = 3;

/** Wie weit man beim Gründen einer Gruppe ist. */
export function StepBar({ step }: { step: number }) {
  return (
    <Col gap={6}>
      <Text v="caption" color="muted">Schritt {step} von {STEPS}</Text>
      <Progress value={step / STEPS} />
    </Col>
  );
}
