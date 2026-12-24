import { useRouter } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { whoIsMissing } from '@/demo/data';
import { closePot, useGroup, waitingFor } from '@/demo/store';

export function ClosePotDialog() {
  const router = useRouter();
  const group = useGroup();
  const missing = waitingFor(group);
  const late = missing.length === 0
    ? 'Danach lassen sich die Vorschläge nicht mehr ändern.'
    : `${whoIsMissing(missing)} noch. ${group.rules.tickets > 0 ? 'Danach geht nachreichen nur noch mit einem Goldenen Ticket.' : 'Danach kann niemand mehr nachreichen.'}`;
  return (
    <Dialog
      picture={<Pott mood="sealed" size={80} />}
      title="Topf jetzt schließen?"
      text={`${late} Alle bekommen Bescheid.`}
      confirm={{
        label: 'Topf schließen',
        variant: 'primary',
        onPress: () => {
          closePot();
          router.dismissTo('/');
        },
      }}
    />
  );
}
