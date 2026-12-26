import { Dialog, showToast } from '@/components/overlay';
import { revokeInvite } from '@/demo/store';
import { t } from '@/lib/i18n';

export function RevokeDialog({ code }: { code: string }) {
  return (
    <Dialog
      icon="link"
      title={t('Einladung {code} widerrufen?', { code })}
      text={t('Link, Code und QR funktionieren dann sofort nicht mehr. Wer schon beigetreten ist, bleibt.')}
      confirm={{
        label: t('Widerrufen'),
        onPress: () => {
          revokeInvite(code);
          showToast(t('Einladung {code} gilt nicht mehr.', { code }), { bottom: 110 });
        },
      }}
    />
  );
}
