import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { Badge, EmptyState, Tile } from '@/components/card';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { isFull, MAX_MEMBERS, useGroup } from '@/demo/store';
import { RevokeDialog } from '@/groups/revoke-dialog';

/** Alle Einladungen der Gruppe, auch die abgelaufenen. */
export default function InvitesScreen() {
  const router = useRouter();
  const group = useGroup();
  const { invites, oldInvites } = group;
  const full = isFull(group);
  const noRoom = `Die Gruppe ist voll, mehr als ${MAX_MEMBERS} gehen nicht.`;
  const add = () => router.push('/group/new-invite');
  return (
    <Screen
      title="Einladungen"
      gap={20}
      footer={invites.length > 0 && (
        <>
          {full && <Text v="bodyS" color="muted" center style={{ marginBottom: 4 }}>{noRoom}</Text>}
          <Button icon="plus" label="Neue Einladung" disabled={full} onPress={add} />
        </>
      )}
    >
      {invites.length > 0 ? (
        <List title="Aktiv" inset={68}>
          {invites.map(({ code, until, used, limit }) => (
            <ListRow
              key={code}
              strong
              leading={<Tile icon="link" tone="primary" size={40} />}
              title={code}
              subtitle={`Gilt bis ${until} · ${limit === 0 ? used : `${used} von ${limit}`} genutzt`}
              trailing={null}
              action={<Button size={36} variant="text" label="Widerrufen" onPress={() => openOverlay(<RevokeDialog code={code} />)} />}
              onPress={() => router.push(`/group/invite?code=${code}`)}
            />
          ))}
        </List>
      ) : (
        <EmptyState
          mood="curious"
          title="Keine aktive Einladung"
          text={full ? noRoom : 'Erstell eine Einladung mit Link, Code und QR. Du legst fest, wie lange sie gilt und wie oft sie genutzt werden kann.'}
          actions={[{ icon: 'plus', label: 'Neue Einladung', disabled: full, onPress: add }]}
        />
      )}
      {oldInvites.length > 0 && (
        <List title="Vorbei" inset={68}>
          {oldInvites.map(({ code, until, used, revoked }) => (
            <ListRow key={code} strong leading={<Tile icon="link" size={40} />} title={code} subtitle={`${revoked ? 'Widerrufen' : 'Abgelaufen'} am ${until} · ${used} genutzt`} trailing={<Badge label={revoked ? 'Widerrufen' : 'Abgelaufen'} />} />
          ))}
        </List>
      )}
    </Screen>
  );
}
