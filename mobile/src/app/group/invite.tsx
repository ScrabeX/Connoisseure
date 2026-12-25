import { Redirect, useLocalSearchParams } from 'expo-router';

import { EmptyState } from '@/components/card';
import { Screen } from '@/components/screen';
import { listNames } from '@/demo/data';
import { isAdmin, useGroup } from '@/demo/store';
import { InviteCard, ShareInvite } from '@/groups/invite-card';

/** Eine Einladung zum Teilen, ohne `code` die neueste. */
export default function InviteToGroupScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const group = useGroup();
  const invite = group.invites.find((other) => other.code === code) ?? group.invites[0];
  if (!invite && isAdmin(group)) return <Redirect href="/group/new-invite" />;
  return (
    <Screen title="Einladung" gap={20}>
      {invite ? <InviteCard invite={invite}><ShareInvite size={48} /></InviteCard> : <EmptyState mood="curious" title="Keine aktive Einladung" text={`Neue Einladungen erstellen nur Admins. Frag am besten ${listNames(group.admins)}.`} />}
    </Screen>
  );
}
