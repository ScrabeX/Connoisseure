import { useLocalSearchParams } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Badge } from '@/components/card';
import { List, ListRow } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { listNames, ME, person } from '@/demo/data';
import { acceptFriend, askFriend, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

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
    showToast(t('Du und {name} seid jetzt Freunde.', { name }), { bottom: 16 });
  };

  return (
    <Screen title={t('Aus „{groupName}“', { groupName })}>
      <List inset={68} note={already.length === 0 ? undefined : already.length === 1 ? t('Mit {v} bist du schon befreundet.', { v: already[0] }) : t('{names} sind schon deine Freunde.', { names: listNames(already) })}>
        {others.map((name) => (
          <ListRow
            key={name}
            strong
            leading={<Avatar person={person(name)} />}
            title={name}
            subtitle={admins.includes(name) ? 'Admin' : t('Mitglied')}
            trailing={
              asked.includes(name) ? (
                <Badge icon="clock" label={t('Angefragt')} />
              ) : requests.includes(name) ? (
                <Button size={36} variant="soft" label={t('Annehmen')} onPress={() => accept(name)} />
              ) : (
                <Button size={36} variant="soft" label={t('Anfragen|Knopf')} onPress={() => askFriend(name)} />
              )
            }
          />
        ))}
      </List>
    </Screen>
  );
}
