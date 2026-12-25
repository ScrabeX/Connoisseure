import { router } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { haptic } from '@/components/button';
import { Badge, Banner } from '@/components/card';
import { Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Dialog, openOverlay, Sheet, showToast } from '@/components/overlay';
import { ME, memberSince, person, possessive } from '@/demo/data';
import { makeAdmin, removeAdmin, removeMember, useGroup, type Group } from '@/demo/store';

export const sinceWhen = (name: string, { founder }: Group) => (name === founder ? 'hat die Gruppe gegründet' : `dabei seit ${memberSince[name] ?? 'Dez. 2026'}`);

export function MakeAdminDialog({ name }: { name: string }) {
  return (
    <Dialog
      title={`${name} zum Admin machen?`}
      text={`${name} kann dann neue Einladungen anlegen, Regeln ändern, Runden verwalten und andere zu Admins machen. Die Gruppe bekommt eine Nachricht im Postfach.`}
      confirm={{
        label: 'Zum Admin machen',
        variant: 'primary',
        onPress: () => {
          haptic('success');
          makeAdmin(name);
          showToast(`${name} ist jetzt Admin.`, { icon: 'crown' });
        },
      }}
    />
  );
}

export function RemoveAdminDialog({ name }: { name: string }) {
  return (
    <Dialog
      icon="crown"
      tone="warning"
      title={`${name} als Admin entfernen?`}
      text={`${name} bleibt in der Gruppe und ist dann Mitglied. Das kannst du jederzeit wieder ändern.`}
      confirm={{
        label: 'Als Admin entfernen',
        variant: 'primary',
        onPress: () => {
          removeAdmin(name);
          showToast(`${name} ist jetzt Mitglied.`);
        },
      }}
    />
  );
}

export function RemoveMemberDialog({ name }: { name: string }) {
  return (
    <Dialog
      icon="trash"
      title={`${name} aus der Gruppe entfernen?`}
      text={`${possessive(name)} Los verlässt den Topf. Die Bewertungen bleiben in der Historie, dann als „Ehemaliges Mitglied“.`}
      confirm={{
        label: 'Entfernen',
        onPress: () => {
          removeMember(name);
          showToast(`${name} ist nicht mehr dabei.`, { icon: 'logout' });
        },
      }}
    />
  );
}

function StepDownDialog() {
  return (
    <Dialog
      icon="crown"
      tone="warning"
      title="Als Admin zurücktreten?"
      text="Du bleibst in der Gruppe und bist dann Mitglied. Wieder Admin wirst du nur, wenn dich jemand dazu macht."
      confirm={{
        label: 'Zurücktreten',
        variant: 'primary',
        onPress: () => {
          removeAdmin(ME);
          router.dismissTo('/');
          showToast('Du bist jetzt Mitglied.');
        },
      }}
    />
  );
}

/** Was ein Admin mit einem Mitglied tun kann, und mit sich selbst. */
export function MemberSheet({ name }: { name: string }) {
  const group = useGroup();
  const admin = group.admins.includes(name);
  const onlyAdmin = name === ME && group.admins.length === 1;
  const crown = <Row><Badge icon="crown" tone="primaryFull" label="Admin" /></Row>;
  return (
    <Sheet
      title={name === ME ? `${name} (du)` : name}
      subtitle={onlyAdmin ? 'Einziger Admin' : admin ? crown : `Mitglied · ${sinceWhen(name, group)}`}
      leading={<Avatar person={person(name)} size={48} />}
    >
      <List look="sunken">
        {name === ME ? (
          <ListRow
            icon="crown"
            title="Als Admin zurücktreten"
            subtitle={onlyAdmin ? 'Gesperrt: die Gruppe hätte sonst keinen Admin' : 'Du bleibst Mitglied'}
            disabled={onlyAdmin}
            onPress={() => openOverlay(<StepDownDialog />)}
          />
        ) : admin ? (
          <ListRow icon="crown" title="Als Admin entfernen" subtitle={`${name} bleibt Mitglied`} onPress={() => openOverlay(<RemoveAdminDialog name={name} />)} />
        ) : (
          <ListRow icon="crown" tone="primary" title="Zum Admin machen" subtitle={`${name} kann dann alles, was du auch kannst.`} trailing={null} onPress={() => openOverlay(<MakeAdminDialog name={name} />)} />
        )}
        {name !== ME && <ListRow icon="logout" danger title="Aus der Gruppe entfernen" onPress={() => openOverlay(<RemoveMemberDialog name={name} />)} />}
      </List>
      {onlyAdmin && <Banner tone="warning" icon="warning" title="Erst jemand anderen zum Admin machen" text="Mach zuerst ein anderes Mitglied zum Admin. Danach kannst du zurücktreten." />}
    </Sheet>
  );
}
