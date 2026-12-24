import { useRouter } from 'expo-router';

import { Dialog, showToast } from '@/components/overlay';
import { ME } from '@/demo/data';
import { leaveGroup, useDemo, useGroup } from '@/demo/store';

export function LeaveDialog() {
  const router = useRouter();
  const { name, admins, members } = useGroup();
  const onlyAdmin = admins.length === 1 && admins[0] === ME;
  const heir = members.find((member) => member !== ME);

  const leave = () => {
    leaveGroup();
    if (useDemo.getState().groupId) router.dismissTo('/');
    showToast(`Du hast „${name}“ verlassen.`, { icon: 'logout' });
  };

  if (onlyAdmin && heir) {
    return (
      <Dialog
        title="Gruppe verlassen?"
        text={`Du bist der einzige Admin von „${name}“. Wenn du gehst, wird ${heir} automatisch Admin, denn niemand sonst ist so lange dabei. Deine Bewertungen bleiben in der Gruppe.`}
        confirm={{ label: 'Gruppe verlassen', onPress: leave }}
      />
    );
  }
  return (
    <Dialog
      icon="logout"
      title={`„${name}“ verlassen?`}
      text="Dein Los verlässt den Topf. Deine Bewertungen bleiben für die anderen in der Historie. Zurück kommst du nur mit neuer Einladung."
      confirm={{ label: 'Verlassen', onPress: leave }}
      cancel="Bleiben"
    />
  );
}
