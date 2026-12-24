import { useRouter } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { listNames } from '@/demo/data';
import { closePot, useGroup, waitingFor } from '@/demo/store';

export function ClosePotDialog() {
  const router = useRouter();
  const missing = waitingFor(useGroup());
  const late = missing.length === 0
    ? 'Danach lassen sich die Vorschläge nicht mehr ändern.'
    : `${listNames(missing)} ${missing.length === 1 ? 'fehlt' : 'fehlen'} noch. Danach geht nachreichen nur noch mit einem Goldenen Ticket.`;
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
