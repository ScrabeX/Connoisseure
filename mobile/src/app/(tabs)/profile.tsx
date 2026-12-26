import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { Avatar, AvatarStack, GroupBadge } from '@/components/avatar';
import { Button, RoundButton } from '@/components/button';
import { Badge, Card, Skeleton, Tile } from '@/components/card';
import { Facts } from '@/components/fact';
import { Icon } from '@/components/icon';
import { InboxButton } from '@/components/inbox-button';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen, TabHeader } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, people, person } from '@/demo/data';
import { MY_CODE } from '@/demo/friends';
import { allFeasts } from '@/demo/history';
import { isAdmin, MAX_GROUPS, setDemo, useDemo } from '@/demo/store';
import { groupSubtitle } from '@/home/group-header';
import { plural } from '@/lib/format';
import { AddGroupSheet } from '@/sheets/add-group';
import { ShareSheet } from '@/sheets/share';

function Loading() {
  return (
    <>
      <Row gap={16}>
        <Skeleton width={80} height={80} radius={40} />
        <Col gap={8} flex={1}>
          <Skeleton width="50%" height={26} />
          <Skeleton width={128} height={36} radius={18} />
        </Col>
      </Row>
      <Skeleton width="100%" height={64} radius={20} />
      <Row gap={8}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1 }}><Skeleton width="100%" height={72} radius={16} /></View>)}</Row>
      <Skeleton width="30%" height={12} />
      <Skeleton width="100%" height={128} radius={20} />
    </>
  );
}

function FriendsCard() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const { friends, requests } = useDemo();
  const alone = friends.length + requests.length === 0;
  return (
    <View style={{ borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      {alone ? (
        <ListRow strong leading={<Tile icon="addFriend" tone="primary" size={40} />} title="Freund hinzufügen" subtitle="Dann seht ihr gegenseitig, wo ihr esst" onPress={() => router.push('/add-friend')} />
      ) : (
        <ListRow
          strong
          leading={friends.length > 0 && <AvatarStack people={people(friends)} size={32} max={4} />}
          title={plural(friends.length, 'Freund', 'Freunde')}
          trailing={
            <Row gap={12}>
              {requests.length > 0 && <Badge tone="accentFull" label={plural(requests.length, 'Anfrage', 'Anfragen')} />}
              <Icon name="chevron" color="muted" />
            </Row>
          }
          onPress={() => router.push('/my-friends')}
        />
      )}
      <Row gap={8} style={{ padding: 16, borderTopWidth: 1, borderColor: colors.line }}>
        <Col gap={2} flex={1}>
          <Text v="over" color="muted">Dein Freundescode</Text>
          <Text v="numberL" selectable maxFontSizeMultiplier={1.2} style={{ letterSpacing: 2.24 }}>{MY_CODE}</Text>
        </Col>
        <RoundButton icon="qr" look="fill" label="Freundescode als QR zeigen" onPress={() => router.push('/my-code')} />
        <RoundButton icon="share" look="fill" label="Freundescode teilen" onPress={() => openOverlay(<ShareSheet title={`Freundescode ${MY_CODE}`} />)} />
      </Row>
    </View>
  );
}

function Groups() {
  const router = useRouter();
  const groups = useDemo((state) => state.groups);
  const go = (href: Href) => () => router.push(href);
  if (groups.length === 0) {
    return (
      <List title="Meine Gruppen" note="Du bist noch in keiner Gruppe.">
        <ListRow icon="qr" tone="primary" title="Einladungscode eingeben" onPress={go('/join')} />
        <ListRow icon="plus" tone="primary" title="Gruppe gründen" onPress={go('/new-group')} />
      </List>
    );
  }
  return (
    <List title="Meine Gruppen" inset={72}>
      {groups.map((group, i) => (
        <ListRow
          key={group.id}
          strong
          leading={<GroupBadge group={group} look={i > 0 ? 'soft' : 'full'} />}
          title={group.name}
          subtitle={groupSubtitle(group)}
          trailing={isAdmin(group) ? <Badge tone="primaryFull" icon="crown" label="Admin" /> : undefined}
          onPress={() => {
            setDemo({ groupId: group.id });
            router.navigate('/');
          }}
        />
      ))}
      {groups.length < MAX_GROUPS ? (
        <ListRow icon="plus" tone="primary" title="Gruppe gründen oder beitreten" onPress={() => openOverlay(<AddGroupSheet />)} />
      ) : (
        <ListRow icon="plus" title="Gruppe gründen oder beitreten" subtitle={`Mehr als ${MAX_GROUPS} gehen nicht. Verlass erst eine.`} disabled />
      )}
    </List>
  );
}

export default function ProfileScreen() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const { profile, groups, condition } = useDemo();
  const capsule = (
    <Row style={{ borderRadius: 22, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.glass, boxShadow: shadows.button }}>
      <InboxButton plain />
      <RoundButton look="plain" icon="settings" label="Einstellungen" onPress={() => router.push('/settings')} />
    </Row>
  );
  return (
    <Screen tabs top={0} gap={20} header={<TabHeader title="Profil" right={capsule} />}>
      {condition === 'loading' ? (
        <Loading />
      ) : (
        <>
          <Row gap={16}>
            <Avatar person={person(ME)} size={80} />
            <Col gap={2} flex={1}>
              <Name v="titleM" room={(screen) => screen - 128} accessibilityRole="header">{profile.name}</Name>
              <Button size={36} variant="soft" icon="edit" label="Bearbeiten" hug onPress={() => router.push('/edit-profile')} style={{ marginTop: 6 }} />
            </Col>
          </Row>
          <FriendsCard />
          {groups.some((group) => allFeasts(group).length > 0) ? (
            <Col gap={8}>
              <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>Über alle Gruppen</Text>
              <Facts items={[['12', 'Besuche'], ['3,9', 'Deine Ø-Note'], ['3×', 'Dein Vorschlag ausgelost']]} />
            </Col>
          ) : (
            <Card gap={4}>
              <Text v="label">Deine Statistik</Text>
              <Text v="bodyS" color="muted">Nach deinem ersten Festmahl steht hier, wie oft du dabei warst und wie du bewertest.</Text>
            </Card>
          )}
          <Groups />
        </>
      )}
    </Screen>
  );
}
