import { Dialog } from '@/components/overlay';
import { whoIsMissing } from '@/demo/data';

export function FinishDialog({ missing, onConfirm }: { missing: string[]; onConfirm: () => void }) {
  return (
    <Dialog
      icon="warning"
      tone="warning"
      title={`${whoIsMissing(missing)} noch`}
      text="Nach dem Abschluss kann niemand mehr bewerten. Die Noten werden für alle aufgedeckt."
      confirm={{ label: 'Trotzdem abschließen', variant: 'primary', onPress: onConfirm }}
      cancel="Noch warten"
    />
  );
}
