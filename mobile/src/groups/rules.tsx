import { Stepper } from '@/components/field';
import { categories, type Scores } from '@/demo/data';
import type { Rules } from '@/demo/store';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';

function weighting(weights: Scores) {
  const special = weights.flatMap((weight, i) => (weight === 1 ? [] : `${t(categories[i])} ×${weight}`));
  return special.length === 0 ? t('Alles gleich') : special.length === 1 ? special[0] : t('Angepasst');
}

/** Die Regeln in Kurzform, wie sie rechts in den Listen stehen. */
export const inShort = ({ planned, minimum, tickets, days, time, weights, reminders }: Rules) => ({
  planning: planned ? t('Mit Termin') : t('Spontan'),
  minimum: t('{minimum} Leute', { minimum }),
  tickets: String(tickets),
  deadline: `${plural(days, t('Tag'), t('Tage'))}, ${time}`,
  weights: weighting(weights),
  reminders: reminders.length === 0 ? t('Aus') : t('{limit}-mal', { limit: reminders.length }),
});

/** Ein Zähler je Kategorie. Null heißt: zählt nicht. */
export const WeightSteppers = ({ weights, onChange }: { weights: Scores; onChange: (weights: Scores) => void }) =>
  categories.map((name, i) => (
    <Stepper key={name} label={t(name)} min={0} max={5} value={weights[i]} onChange={(value) => onChange(weights.map((weight, other) => (other === i ? value : weight)) as Scores)} />
  ));
