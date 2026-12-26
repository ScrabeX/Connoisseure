import { useRouter } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/card';
import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { called, person } from '@/demo/data';
import { shortDay } from '@/demo/dates';
import { isAdmin, useGroup } from '@/demo/store';
import { DateVote } from '@/home/current';
import { t } from '@/lib/i18n';

export default function DateStatusScreen() {
  const router = useRouter();
  const group = useGroup();
  const { members, yes, no } = group;
  const answers = [
    { title: t('Dabei'), names: members.filter((name) => yes.includes(name)) },
    { title: t('Kann nicht'), names: members.filter((name) => no.includes(name)) },
    { title: t('Offen'), names: members.filter((name) => !yes.includes(name) && !no.includes(name)), open: true },
  ];
  return (
    <Screen title={t('Termin · {day}', { day: shortDay(group.date) })} gap={20}>
      <DateVote group={group} onChange={isAdmin(group) ? () => router.push('/round/date') : undefined} />
      {answers.map(({ title, names, open }) => names.length > 0 && (
        <List key={title} title={`${title} · ${names.length}`} inset={68}>
          {names.map((name) => <ListRow key={name} strong leading={<Avatar person={person(name)} />} title={called(name)} trailing={open && <Badge label={t('Offen')} />} />)}
        </List>
      ))}
    </Screen>
  );
}
