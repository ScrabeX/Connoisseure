import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Card } from '@/components/card';
import { FloatingButton } from '@/components/floating-button';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Slot } from '@/components/swap';
import { Text } from '@/components/text';
import { person } from '@/demo/data';
import { cityOf, sharedCount } from '@/demo/friends';
import { acceptFriend, declineFriend, setDemo, unblockPerson, useDemo } from '@/demo/store';
import { plural } from '@/lib/format';

const BOTTOM = 16;

function Request({ name }: { name: string }) {
  const group = useDemo((state) => state.groups.find(({ members }) => members.includes(name)));
  const requests = useDemo((state) => state.requests);
  const accept = () => {
    haptic('success');
    acceptFriend(name);
    showToast(`Du und ${name} seid jetzt Freunde.`, { bottom: BOTTOM });
  };
  // Die andere Person erfährt davon nichts, deshalb lässt es sich einfach zurücknehmen.
  const decline = () => {
    declineFriend(name);
    showToast('Anfrage abgelehnt.', { bottom: BOTTOM, action: { label: 'Rückgängig', onPress: () => setDemo({ requests }) } });
  };
  return (
    <Card>
      <Row gap={12}>
        <Avatar person={person(name)} size={56} />
        <Col gap={2} flex={1}>
          <Text v="titleS">{name}</Text>
          <Text v="bodyS" color="muted">{cityOf(name)}{group && ` · aus „${group.name}“`}</Text>
        </Col>
      </Row>
      <Row gap={8}>
        <Button size={48} label="Annehmen" onPress={accept} style={{ flex: 1 }} />
        <Button size={48} variant="fill" label="Ablehnen" onPress={decline} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}

export default function MyFriendsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { friends, requests, blocked } = useDemo();
  const add = () => router.push('/add-friend');
  return (
    <Screen
      title="Meine Freunde"
      top={12}
      contentStyle={{ paddingBottom: insets.bottom + 88 }}
      floating={<FloatingButton icon="plus" label="Hinzufügen" bottom={insets.bottom + BOTTOM} onPress={add} />}
    >
      {requests.length > 0 && (
        <Col gap={8}>
          <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{plural(requests.length, 'Anfrage', 'Anfragen')}</Text>
          {requests.map((name) => <Slot key={name}><Request name={name} /></Slot>)}
        </Col>
      )}
      {friends.length > 0 ? (
        <Slot>
          <List title={plural(friends.length, 'Freund', 'Freunde')} inset={68}>
            {friends.map((name) => (
              <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={name} subtitle={`${cityOf(name)} · ${sharedCount(name)}`} onPress={() => router.push(`/friend/${name}`)} />
            ))}
          </List>
        </Slot>
      ) : (
        <Text color="muted" center style={{ padding: 24 }}>Noch keine Freunde. Frag jemanden nach dem Freundescode.</Text>
      )}
      {blocked.length > 0 && (
        <Slot>
          <List title="Blockiert" note="Ihr seht euch nicht im Feed. Freigeben macht euch nicht wieder zu Freunden." inset={68}>
            {blocked.map((name) => (
              <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={name} trailing={<Button size={36} variant="fill" label="Freigeben" onPress={() => unblockPerson(name)} />} />
            ))}
          </List>
        </Slot>
      )}
    </Screen>
  );
}
