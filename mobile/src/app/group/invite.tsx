import { Redirect, useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/card';
import { Screen } from '@/components/screen';
import { isAdmin, isFull, useGroup } from '@/demo/store';
import { InviteCard } from '@/groups/invite-card';
import { t } from '@/lib/i18n';
import { ShareRow } from '@/sheets/share';

/** Eine Einladung zum Teilen, ohne `code` die neueste. */
export default function InviteToGroupScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const group = useGroup();
  const invite = group.invites.find((other) => other.code === code) ?? group.invites[0];
  if (!invite && isAdmin(group)) return <Redirect href={isFull(group) ? '/group/invites' : '/group/new-invite'} />;
  return (
    <Screen title={t('Einladung')} footer={invite && <ShareRow title={t('Einladung zu „{name}“', { name: group.name })} />}>
      {invite ? <InviteCard invite={invite} /> : <EmptyState mood="curious" title={t('Gerade gilt keine Einladung')} text={t('Neue legen nur Admins an. Frag {v}, dann kannst du Link und Code hier teilen.', { v: group.admins[0] })} />}
    </Screen>
  );
}
