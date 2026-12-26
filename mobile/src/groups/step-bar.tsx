import { Progress } from '@/components/card';
import { Col } from '@/components/layout';
import { Text } from '@/components/text';
import { t } from '@/lib/i18n';

const STEPS = 2;

/** Wie weit man beim Gründen einer Gruppe ist. Das Einladen kommt erst danach und zählt nicht mit. */
export function StepBar({ step }: { step: number }) {
  return (
    <Col gap={6}>
      <Text v="caption" color="muted">{t('Schritt {step} von {STEPS}', { step, STEPS })}</Text>
      <Progress value={step / STEPS} />
    </Col>
  );
}
