import { router } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { haptic } from '@/components/button';
import { Badge, Banner } from '@/components/card';
import { Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Dialog, openOverlay, Sheet, showToast } from '@/components/overlay';
import { ME, memberSince, person, possessive } from '@/demo/data';
import { sampleText } from '@/demo/sample-text';
import { makeAdmin, removeAdmin, removeMember, useGroup, type Group } from '@/demo/store';
import { t } from '@/lib/i18n';

export const sinceWhen = (name: string, { founder }: Group) => (name === founder ? t('hat die Gruppe gegründet') : t('dabei seit {n}', { n: sampleText(memberSince[name] ?? 'Dez. 2026') }));

export function MakeAdminDialog({ name }: { name: string }) {
  return (
    <Dialog
      title={t('{name} zum Admin machen?', { name })}
      text={t('{name} kann dann neue Einladungen anlegen, Regeln ändern, Runden verwalten und andere zu Admins machen. Die Gruppe bekommt eine Nachricht im Postfach.', { name })}
      confirm={{
        label: t('Zum Admin machen'),
        variant: 'primary',
        onPress: () => {
          haptic('success');
          makeAdmin(name);
          showToast(t('{name} ist jetzt Admin.', { name }), { icon: 'crown' });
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
      title={t('{name} als Admin entfernen?', { name })}
      text={t('{name} bleibt in der Gruppe und ist dann Mitglied. Das kannst du jederzeit wieder ändern.', { name })}
      confirm={{
        label: t('Als Admin entfernen'),
        variant: 'primary',
        onPress: () => {
          removeAdmin(name);
          showToast(t('{name} ist jetzt Mitglied.', { name }));
        },
      }}
    />
  );
}

export function RemoveMemberDialog({ name }: { name: string }) {
  return (
    <Dialog
      icon="trash"
      title={t('{name} aus der Gruppe entfernen?', { name })}
      text={t('{whose} Los verlässt den Topf. Die Bewertungen bleiben in der Historie, dann als „Ehemaliges Mitglied“.', { whose: possessive(name) })}
      confirm={{
        label: t('Entfernen'),
        onPress: () => {
          removeMember(name);
          showToast(t('{name} ist nicht mehr dabei.', { name }), { icon: 'logout' });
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
      title={t('Als Admin zurücktreten?')}
      text={t('Du bleibst in der Gruppe und bist dann Mitglied. Wieder Admin wirst du nur, wenn dich jemand dazu macht.')}
      confirm={{
        label: t('Zurücktreten'),
        variant: 'primary',
        onPress: () => {
          removeAdmin(ME);
          router.dismissTo('/');
          showToast(t('Du bist jetzt Mitglied.'));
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
      title={name === ME ? name + t(' (du)') : name}
      subtitle={onlyAdmin ? t('Einziger Admin') : admin ? crown : t('Mitglied · {sinceWhen}', { sinceWhen: sinceWhen(name, group) })}
      leading={<Avatar person={person(name)} size={48} />}
    >
      <List look="sunken">
        {name === ME ? (
          <ListRow
            icon="crown"
            title={t('Als Admin zurücktreten')}
            subtitle={onlyAdmin ? t('Gesperrt: die Gruppe hätte sonst keinen Admin') : t('Du bleibst Mitglied')}
            disabled={onlyAdmin}
            onPress={() => openOverlay(<StepDownDialog />)}
          />
        ) : admin ? (
          <ListRow icon="crown" title={t('Als Admin entfernen')} subtitle={t('{name} bleibt Mitglied', { name })} onPress={() => openOverlay(<RemoveAdminDialog name={name} />)} />
        ) : (
          <ListRow icon="crown" tone="primary" title={t('Zum Admin machen')} subtitle={t('{name} kann dann alles, was du auch kannst.', { name })} trailing={null} onPress={() => openOverlay(<MakeAdminDialog name={name} />)} />
        )}
        {name !== ME && <ListRow icon="logout" danger title={t('Aus der Gruppe entfernen')} onPress={() => openOverlay(<RemoveMemberDialog name={name} />)} />}
      </List>
      {onlyAdmin && <Banner tone="warning" icon="warning" title={t('Erst jemand anderen zum Admin machen')} text={t('Mach zuerst ein anderes Mitglied zum Admin. Danach kannst du zurücktreten.')} />}
    </Sheet>
  );
}
