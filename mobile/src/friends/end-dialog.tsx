import { Dialog, showToast } from '@/components/overlay';
import { useBack } from '@/components/screen';
import { endFriendship } from '@/demo/store';

export function EndFriendshipDialog({ name }: { name: string }) {
  const back = useBack();
  const end = () => {
    back();
    endFriendship(name);
    showToast(`Freundschaft mit ${name} beendet.`, { bottom: 16 });
  };
  return (
    <Dialog
      icon="removeFriend"
      title={`Freundschaft mit ${name} beenden?`}
      text="Ihr seht dann gegenseitig keine Sonderfestmahle und geteilten Bewertungen mehr. In der Gruppe bleibt alles, wie es ist."
      confirm={{ label: 'Beenden', onPress: end }}
    />
  );
}
