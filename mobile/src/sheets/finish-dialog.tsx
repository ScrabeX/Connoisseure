import { router } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { whoIsMissing } from '@/demo/data';
import { finishFeast } from '@/demo/store';
import { reveal } from '@/feast/reveal';

/** Fehlt niemand mehr, endet das Festmahl von selbst. Hier geht es nur ums frühere Abschließen. */
export function FinishDialog({ missing }: { missing: string[] }) {
  return (
    <Dialog
      icon="warning"
      tone="warning"
      title={`${whoIsMissing(missing)} noch`}
      text="Nach dem Abschluss kann niemand mehr bewerten. Die Noten werden für alle aufgedeckt."
      confirm={{ label: 'Trotzdem abschließen', variant: 'primary', onPress: () => router.push(reveal(finishFeast())) }}
      cancel="Noch warten"
    />
  );
}
