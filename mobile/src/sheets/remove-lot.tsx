import { Dialog, showToast } from '@/components/overlay';
import { ME, possessive } from '@/demo/data';
import { removeLot } from '@/demo/store';

export function RemoveLotDialog({ name }: { name: string }) {
  const mine = name === ME;
  return (
    <Dialog
      icon="lot"
      tone="warning"
      title={`${mine ? 'Dein' : possessive(name)} Los aus dem Topf nehmen?`}
      text={mine ? 'Bis zur Frist kannst du neu vorschlagen.' : `${name} bekommt Bescheid und kann bis zur Frist neu vorschlagen. Das Restaurant bleibt für dich verdeckt.`}
      confirm={{
        label: 'Aus dem Topf nehmen',
        variant: 'primary',
        onPress: () => {
          removeLot(name);
          showToast(`${mine ? 'Dein' : possessive(name)} Los ist raus.`);
        },
      }}
    />
  );
}
