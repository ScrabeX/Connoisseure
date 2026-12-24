import { Stepper } from '@/components/field';
import { categories, type Scores } from '@/demo/data';
import type { Rules } from '@/demo/store';

export const dayCount = (days: number) => (days === 1 ? '1 Tag' : `${days} Tage`);
export const adminCount = (admins: string[]) => (admins.length === 1 ? '1 Admin' : `${admins.length} Admins`);

function weighting(weights: Scores) {
  const special = weights.flatMap((weight, i) => (weight === 1 ? [] : `${categories[i]} ×${weight}`));
  return special.length === 0 ? 'Alles gleich' : special.length === 1 ? special[0] : 'Angepasst';
}

/** Die Regeln in Kurzform, wie sie rechts in den Listen stehen. */
export const inShort = ({ planned, minimum, tickets, days, time, weights, reminders }: Rules) => ({
  planning: planned ? 'Mit Termin' : 'Spontan',
  minimum: `${minimum} Leute`,
  tickets: String(tickets),
  deadline: `${dayCount(days)}, ${time}`,
  weights: weighting(weights),
  reminders: reminders.length === 0 ? 'Aus' : `${reminders.length}-mal`,
});

/** Ein Zähler je Kategorie. Null heißt: zählt nicht. */
export const WeightSteppers = ({ weights, onChange }: { weights: Scores; onChange: (weights: Scores) => void }) =>
  categories.map((name, i) => (
    <Stepper key={name} label={name} min={0} max={5} value={weights[i]} onChange={(value) => onChange(weights.map((weight, other) => (other === i ? value : weight)) as Scores)} />
  ));
