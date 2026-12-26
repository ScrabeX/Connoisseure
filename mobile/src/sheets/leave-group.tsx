import { useRouter } from 'expo-router';

import { Dialog, showToast } from '@/components/overlay';
import { heirOf, ME } from '@/demo/data';
import { leaveGroup, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';

export function LeaveDialog() {
  const router = useRouter();
  const { name, admins, members } = useGroup();
  const onlyAdmin = admins.length === 1 && admins[0] === ME;
  const heir = heirOf(members);

  const leave = () => {
    leaveGroup();
    router.dismissTo('/');
    showToast(t('Du hast „{name}“ verlassen.', { name }), { icon: 'logout' });
  };

  if (onlyAdmin && heir) {
    return (
      <Dialog
        title={t('Gruppe verlassen?')}
        text={t('Du bist der einzige Admin von „{name}“. Wenn du gehst, wird {heir} automatisch Admin, denn niemand sonst ist so lange dabei. Deine Bewertungen bleiben in der Gruppe.', { name, heir })}
        confirm={{ label: t('Gruppe verlassen'), onPress: leave }}
      />
    );
  }
  return (
    <Dialog
      icon="logout"
      title={t('„{name}“ verlassen?', { name })}
      text={t('Dein Los verlässt den Topf. Deine Bewertungen bleiben für die anderen in der Historie. Zurück kommst du nur mit neuer Einladung.')}
      confirm={{ label: t('Verlassen'), onPress: leave }}
      cancel={t('Bleiben')}
    />
  );
}
