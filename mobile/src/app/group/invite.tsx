import { Redirect, useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/card';
import { Screen } from '@/components/screen';
import { isAdmin, isFull, useGroup } from '@/demo/store';
import { InviteCard, ShareInvite } from '@/groups/invite-card';

/** Eine Einladung zum Teilen, ohne `code` die neueste. */
export default function InviteToGroupScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const group = useGroup();
  const invite = group.invites.find((other) => other.code === code) ?? group.invites[0];
  if (!invite && isAdmin(group)) return <Redirect href={isFull(group) ? '/group/invites' : '/group/new-invite'} />;
  return (
    <Screen title="Einladung" gap={20}>
      {invite ? <InviteCard invite={invite}><ShareInvite size={48} /></InviteCard> : <EmptyState mood="curious" title="Gerade gilt keine Einladung" text={`Neue legen nur Admins an. Frag ${group.admins[0]}, dann kannst du Link und Code hier teilen.`} />}
    </Screen>
  );
}
