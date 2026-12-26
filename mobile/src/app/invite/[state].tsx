import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { AvatarStack, GroupBadge } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Badge, Message, Skeleton } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { Screen, useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { listNames, ME, people } from '@/demo/data';
import { sampleText } from '@/demo/sample-text';
import { getGroup, invitedTo, joinGroup, MAX_GROUPS, MAX_MEMBERS, untilIn, useDemo, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
import { GroupsSheet } from '@/sheets/groups';

type State = 'open' | 'loading' | 'expired' | 'revoked' | 'used' | 'member' | 'full';

/** Wohin ein Einladungslink oder -code führt. */
export default function InviteScreen() {
  const router = useRouter();
  const back = useBack();
  const { state } = useLocalSearchParams<{ state: State }>();
  // Bleibt so, während der Screen nach dem Beitreten hinausgleitet.
  const [before] = useState(useDemo.getState);
  // Im Prototyp führt jede Einladung in die nächste Gruppe, in der man noch nicht ist.
  const group = invitedTo(before);
  const own = useGroup();
  const members = group.members.filter((name) => name !== ME);
  const inviter = group.admins.find((name) => name !== ME);

  const join = () => {
    haptic('success');
    joinGroup();
    router.dismissTo('/');
    showToast(t('Willkommen in „{name}“.', { name: getGroup().name }));
  };

  if (state === 'loading') {
    return (
      <Screen left="close" centered gap={20} footer={<Button label={t('Beitreten')} disabled />} contentStyle={{ alignItems: 'center' }}>
        <Pott mood="simmering" size={96} />
        <Skeleton width="40%" height={14} />
        <Skeleton width="70%" height={36} />
        <Row gap={6}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} width={40} height={40} radius={20} />)}</Row>
        <Skeleton width="60%" height={16} />
      </Screen>
    );
  }

  if (state === 'open' && before.groups.length >= MAX_GROUPS) {
    const showGroups = () => {
      router.dismissTo('/');
      openOverlay(<GroupsSheet />);
    };
    return (
      <Screen left="close" centered footer={<Button label={t('Meine Gruppen ansehen')} onPress={showGroups} />}>
        <Message mood="skeptical" title={t('Du bist schon\nin {MAX_GROUPS} Gruppen', { MAX_GROUPS })} text={t('Mehr gehen nicht. Verlass erst eine Gruppe, dann kannst du hier beitreten.')} />
      </Screen>
    );
  }

  if (state === 'open') {
    return (
      <Screen left="close" centered gap={20} contentStyle={{ alignItems: 'center', paddingBottom: 0 }} footer={<><Button label={t('Beitreten')} onPress={join} /><Button variant="text" label={t('Nicht jetzt')} onPress={() => router.dismissTo('/')} /></>}>
        <GroupBadge group={group} size={96} />
        <Col gap={6} align="center">
          <Text v="over" color="muted">{t('Einladung von {inviter}', { inviter: inviter ?? '' })}</Text>
          <Name v="display" room={(screen) => screen - 32} center accessibilityRole="header">{group.name}</Name>
        </Col>
        <AvatarStack people={people(members)} size={40} />
        <Text color="muted" center>{listNames(members)}</Text>
        <Badge icon="clock" label={t('Gilt bis {day}', { day: sampleText(untilIn(7)) })} />
      </Screen>
    );
  }

  const messages = {
    expired: { title: t('Diese Einladung\nist abgelaufen'), text: t('Die Einladung zu „{name}“ galt bis {day} Frag in der Gruppe nach einem neuen Link.', { name: group.name, day: sampleText(untilIn(-7)) }) },
    revoked: { title: t('Diese Einladung\ngilt nicht mehr'), text: t('Ein Admin hat sie zurückgezogen. Frag in der Gruppe nach einem neuen Link.') },
    used: { title: t('Diese Einladung\nist aufgebraucht'), text: t('Sie war für 5 Leute gedacht, und alle Plätze sind vergeben. Frag nach einem neuen Link.') },
    full: { title: t('Diese Gruppe ist voll'), text: t('„{name}“ hat schon {MAX_MEMBERS} Mitglieder, mehr gehen nicht. Wird ein Platz frei, versuch es noch mal mit dem Link.', { name: group.name, MAX_MEMBERS }) },
    member: { title: t('Du bist schon dabei'), text: t('Du bist bereits Mitglied in „{name}“.', { name: own.name }) },
  };
  const member = state === 'member';
  return (
    <Screen left="close" centered footer={member ? <Button label={t('Zur Gruppe')} onPress={() => router.dismissTo('/')} /> : <Button label={t('Anderen Code eingeben')} onPress={back} />}>
      <Message mood={member ? 'content' : 'skeptical'} {...messages[state]} />
    </Screen>
  );
}
