import { Dialog, showToast } from '@/components/overlay';
import { ME, possessive } from '@/demo/data';
import { removeLot } from '@/demo/store';
import { t } from '@/lib/i18n';

export function RemoveLotDialog({ name }: { name: string }) {
  const mine = name === ME;
  return (
    <Dialog
      icon="lot"
      tone="warning"
      title={t('{x} Los aus dem Topf nehmen?', { x: mine ? t('Dein') : possessive(name) })}
      text={mine ? t('Bis zur Frist kannst du neu vorschlagen.') : t('{name} bekommt Bescheid und kann bis zur Frist neu vorschlagen. Das Restaurant bleibt für dich verdeckt.', { name })}
      confirm={{
        label: t('Aus dem Topf nehmen'),
        variant: 'primary',
        onPress: () => {
          removeLot(name);
          showToast(t('{x} Los ist raus.', { x: mine ? t('Dein') : possessive(name) }));
        },
      }}
    />
  );
}
