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
import { t } from '@/lib/i18n';
import { LeaveDialog } from '@/sheets/leave-group';

export default function ManageGroupScreen() {
  const router = useRouter();
  const group = useGroup();
  const { name, members, admins, invites, round, phase } = group;
  const { minimum, tickets, days } = group.rules;
  const rows: [IconName, string, string, Href][] = [
    ['edit', t('Gruppe einrichten'), t('Name und Bild'), '/group/setup'],
    ['link', t('Einladungen'), invites.length > 0 ? t('{count} aktiv', { count: invites.length }) : t('Keine aktiv'), '/group/invites'],
    ['people', t('Mitglieder'), `${members.length} · ${plural(admins.length, 'Admin', 'Admins')}`, '/group/members'],
    ['settings', t('Regeln'), t('Mind. {minimum} · {count} · {count2}', { minimum, count: plural(tickets, t('Goldenes Ticket'), t('Goldene Tickets')), count2: plural(days, t('Tag'), t('Tage')) }), '/group/rules'],
    ['lot', t('Runde verwalten'), t('Runde {round} · {v}', { round, v: t(phaseNames[phase]) }), '/round/manage'],
  ];
  return (
    <Screen title={t('Gruppe verwalten')} gap={20}>
      <Col gap={8} align="center">
        <GroupBadge group={group} size={72} />
        <Name v="titleL" room={(screen) => screen - 32} center accessibilityRole="header">{name}</Name>
        <Text v="bodyS" color="muted">{groupSubtitle(group)}</Text>
        <Badge icon="crown" tone="primaryFull" label={t('Du bist Admin')} />
      </Col>
      <List>
        {rows.map(([icon, title, subtitle, href]) => <ListRow key={title} icon={icon} tone="primary" title={title} subtitle={subtitle} onPress={() => router.push(href)} />)}
      </List>
      <List title={t('Für dich')}><ListRow icon="person" tone="primary" title={t('Deine Einstellungen')} subtitle={t('Sprache, Darstellung, Konto')} onPress={() => router.push('/settings')} /></List>
      <List><ListRow icon="logout" danger title={t('Gruppe verlassen')} onPress={() => openOverlay(<LeaveDialog />)} /></List>
    </Screen>
  );
}
