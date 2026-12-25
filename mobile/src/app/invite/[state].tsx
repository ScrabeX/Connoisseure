import { useLocalSearchParams, useRouter } from 'expo-router';

import { AvatarStack, GroupBadge } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Badge, Message, Skeleton } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { Screen, useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { listNames, ME, people } from '@/demo/data';
import { getGroup, invitedTo, joinGroup, untilIn, useDemo, useGroup } from '@/demo/store';

type State = 'open' | 'loading' | 'expired' | 'revoked' | 'used' | 'member';

/** Wohin ein Einladungslink oder -code führt. */
export default function InviteScreen() {
  const router = useRouter();
  const back = useBack();
  const { state } = useLocalSearchParams<{ state: State }>();
  // Im Prototyp führt jede Einladung in die nächste Gruppe, in der man noch nicht ist.
  const group = useDemo(invitedTo);
  const own = useGroup();
  const members = group.members.filter((name) => name !== ME);
  const inviter = group.admins.find((name) => name !== ME);

  const join = () => {
    haptic('success');
    joinGroup();
    router.dismissTo('/');
    showToast(`Willkommen in „${getGroup().name}“.`);
  };

  if (state === 'loading') {
    return (
      <Screen left="close" centered gap={20} footer={<Button label="Beitreten" disabled />} contentStyle={{ alignItems: 'center' }}>
        <Pott mood="simmering" size={96} />
        <Skeleton width="40%" height={14} />
        <Skeleton width="70%" height={36} />
        <Row gap={6}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} width={40} height={40} radius={20} />)}</Row>
        <Skeleton width="60%" height={16} />
      </Screen>
    );
  }

  if (state === 'open') {
    return (
      <Screen left="close" centered gap={20} contentStyle={{ alignItems: 'center', paddingBottom: 0 }} footer={<><Button label="Beitreten" onPress={join} /><Button variant="text" label="Nicht jetzt" onPress={() => router.dismissTo('/')} /></>}>
        <GroupBadge group={group} size={96} />
        <Col gap={6} align="center">
          <Text v="over" color="muted">Einladung von {inviter}</Text>
          <Name v="display" room={(screen) => screen - 32} center accessibilityRole="header">{group.name}</Name>
        </Col>
        <AvatarStack people={people(members)} size={40} />
        <Text color="muted" center>{listNames(members)}</Text>
        <Badge icon="clock" label={`Gilt bis ${untilIn(7)}`} />
      </Screen>
    );
  }

  const messages = {
    expired: { title: 'Diese Einladung\nist abgelaufen', text: `Die Einladung zu „${group.name}“ galt bis ${untilIn(-7)} Frag in der Gruppe nach einem neuen Link.` },
    revoked: { title: 'Diese Einladung\ngilt nicht mehr', text: 'Ein Admin hat sie zurückgezogen. Frag in der Gruppe nach einem neuen Link.' },
    used: { title: 'Diese Einladung\nist aufgebraucht', text: 'Sie war für 5 Leute gedacht, und alle Plätze sind vergeben. Frag nach einem neuen Link.' },
    member: { title: 'Du bist schon dabei', text: `Du bist bereits Mitglied in „${own.name}“.` },
  };
  const member = state === 'member';
  return (
    <Screen left="close" centered footer={member ? <Button label="Zur Gruppe" onPress={() => router.dismissTo('/')} /> : <Button label="Anderen Code eingeben" onPress={back} />}>
      <Message mood={member ? 'content' : 'skeptical'} {...messages[state]} />
    </Screen>
  );
}
