import { Dialog, showToast } from '@/components/overlay';
import { useBack } from '@/components/screen';
import { endFriendship } from '@/demo/store';
import { t } from '@/lib/i18n';

export function EndFriendshipDialog({ name }: { name: string }) {
  const back = useBack();
  const end = () => {
    back();
    endFriendship(name);
    showToast(t('Freundschaft mit {name} beendet.', { name }), { bottom: 16 });
  };
  return (
    <Dialog
      icon="removeFriend"
      title={t('Freundschaft mit {name} beenden?', { name })}
      text={t('Ihr seht dann gegenseitig keine Sonderfestmahle und geteilten Bewertungen mehr. In der Gruppe bleibt alles, wie es ist.')}
      confirm={{ label: t('Beenden'), onPress: end }}
    />
  );
}
