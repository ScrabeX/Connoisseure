import { useRouter, type Href } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Badge } from '@/components/card';
import type { IconName } from '@/components/icon';
import { Col } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { phaseNames } from '@/demo/phases';
import { useGroup } from '@/demo/store';
import { groupSubtitle } from '@/home/group-header';
import { plural } from '@/lib/format';
import { LeaveDialog } from '@/sheets/leave-group';

export default function ManageGroupScreen() {
  const router = useRouter();
  const group = useGroup();
  const { name, members, admins, invites, round, phase } = group;
  const { minimum, tickets, days } = group.rules;
  const rows: [IconName, string, string, Href][] = [
    ['edit', 'Gruppe einrichten', 'Name und Bild', '/group/setup'],
    ['link', 'Einladungen', invites.length > 0 ? `${invites.length} aktiv` : 'Keine aktiv', '/group/invites'],
    ['people', 'Mitglieder', `${members.length} · ${plural(admins.length, 'Admin', 'Admins')}`, '/group/members'],
    ['settings', 'Regeln', `Mind. ${minimum} · ${plural(tickets, 'Goldenes Ticket', 'Goldene Tickets')} · ${plural(days, 'Tag', 'Tage')}`, '/group/rules'],
    ['lot', 'Runde verwalten', `Runde ${round} · ${phaseNames[phase]}`, '/round/manage'],
  ];
  return (
    <Screen title="Gruppe verwalten" gap={20}>
      <Col gap={8} align="center">
        <GroupBadge group={group} size={72} />
        <Name v="titleL" room={(screen) => screen - 32} center accessibilityRole="header">{name}</Name>
        <Text v="bodyS" color="muted">{groupSubtitle(group)}</Text>
        <Badge icon="crown" tone="primaryFull" label="Du bist Admin" />
      </Col>
      <List>
        {rows.map(([icon, title, subtitle, href]) => <ListRow key={title} icon={icon} tone="primary" title={title} subtitle={subtitle} onPress={() => router.push(href)} />)}
      </List>
      <List title="Für dich"><ListRow icon="person" tone="primary" title="Deine Einstellungen" subtitle="Sprache, Darstellung, Konto" onPress={() => router.push('/settings')} /></List>
      <List><ListRow icon="logout" danger title="Gruppe verlassen" onPress={() => openOverlay(<LeaveDialog />)} /></List>
    </Screen>
  );
}
