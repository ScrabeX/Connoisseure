import { Dialog, showToast } from '@/components/overlay';
import { revokeInvite } from '@/demo/store';

export function RevokeDialog({ code }: { code: string }) {
  return (
    <Dialog
      icon="link"
      title={`Einladung ${code} widerrufen?`}
      text="Link, Code und QR funktionieren dann sofort nicht mehr. Wer schon beigetreten ist, bleibt."
      confirm={{
        label: 'Widerrufen',
        onPress: () => {
          revokeInvite(code);
          showToast(`Einladung ${code} gilt nicht mehr.`, { bottom: 110 });
        },
      }}
    />
  );
}
