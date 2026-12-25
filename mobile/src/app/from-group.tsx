import { useLocalSearchParams } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Badge } from '@/components/card';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { listNames, ME, person } from '@/demo/data';
import { acceptFriend, askFriend, useDemo } from '@/demo/store';

/** Leute aus einer gemeinsamen Gruppe anfragen, ganz ohne Code. */
export default function FromGroupScreen() {
  const { group: id } = useLocalSearchParams<{ group?: string }>();
  const { groups, friends, requests, asked } = useDemo();
  const { name: groupName, members, admins } = groups.find((group) => group.id === id) ?? groups[0];
  const already = members.filter((name) => friends.includes(name));
  const others = members.filter((name) => name !== ME && !friends.includes(name));

  const accept = (name: string) => {
    haptic('success');
    acceptFriend(name);
    showToast(`Du und ${name} seid jetzt Freunde.`, { bottom: 16 });
  };

  return (
    <Screen title={`Aus „${groupName}“`}>
      <List inset={68} note={already.length === 0 ? undefined : already.length === 1 ? `Mit ${already[0]} bist du schon befreundet.` : `${listNames(already)} sind schon deine Freunde.`}>
        {others.map((name) => (
          <ListRow
            key={name}
            strong
            leading={<Avatar person={person(name)} />}
            title={name}
            subtitle={admins.includes(name) ? 'Admin' : 'Mitglied'}
            trailing={
              asked.includes(name) ? (
                <Badge icon="clock" label="Angefragt" />
              ) : requests.includes(name) ? (
                <Button size={36} variant="soft" label="Annehmen" onPress={() => accept(name)} />
              ) : (
                <Button size={36} variant="soft" label="Anfragen" onPress={() => askFriend(name)} />
              )
            }
          />
        ))}
      </List>
    </Screen>
  );
}
