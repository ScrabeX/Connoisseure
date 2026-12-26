import { useRouter } from 'expo-router';

import { Dialog } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { whoIsMissing } from '@/demo/data';
import { closePot, useGroup, waitingFor } from '@/demo/store';
import { t } from '@/lib/i18n';

export function ClosePotDialog() {
  const router = useRouter();
  const group = useGroup();
  const missing = waitingFor(group);
  const late = missing.length === 0
    ? t('Danach lassen sich die Vorschläge nicht mehr ändern.')
    : t('{who} noch. {x}', { who: whoIsMissing(missing), x: group.rules.tickets > 0 ? t('Danach geht nachreichen nur noch mit einem Goldenen Ticket.') : t('Danach kann niemand mehr nachreichen.') });
  return (
    <Dialog
      picture={<Pott mood="sealed" size={80} />}
      title={t('Topf jetzt schließen?')}
      text={t('{late} Alle bekommen Bescheid.', { late })}
      confirm={{
        label: t('Topf schließen'),
        variant: 'primary',
        onPress: () => {
          closePot();
          router.dismissTo('/');
        },
      }}
    />
  );
}
