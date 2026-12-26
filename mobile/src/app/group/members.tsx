import { useRouter } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { Button, RoundButton } from '@/components/button';
import { Badge } from '@/components/card';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, person } from '@/demo/data';
import { useGroup } from '@/demo/store';
import { MemberSheet, sinceWhen } from '@/groups/member-sheet';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Wer dabei ist und welche Rolle alle haben. Admins stehen oben. */
export default function MembersScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const group = useGroup();
  const { members, admins } = group;
  const sorted = [...members].sort((a, b) => Number(admins.includes(b)) - Number(admins.includes(a)));
  return (
    <Screen title={t('Mitglieder')} top={0} gap={16}>
      <Text v="bodyS" color="muted" style={{ paddingHorizontal: 4 }}>{plural(members.length, t('Mitglied'), t('Mitglieder'))} · {plural(admins.length, 'Admin', 'Admins')}</Text>
      <List inset={68}>
        {sorted.map((name) => (
          <ListRow
            key={name}
            strong
            leading={<Avatar person={person(name)} />}
            title={name === ME ? name + t(' (du)') : name}
            subtitle={sinceWhen(name, group)}
            trailing={
              <Row gap={4} style={{ marginRight: -12 }}>
                {admins.includes(name) && <Badge tone="primary" label="Admin" />}
                <RoundButton icon="more" look="plain" iconSize={20} label={t('Aktionen für {name}', { name })} onPress={() => openOverlay(<MemberSheet name={name} />)} />
              </Row>
            }
          />
        ))}
      </List>
      <Row align="flex-start" gap={12} style={{ padding: 16, borderRadius: 20, backgroundColor: colors.primarySoft }}>
        <Icon name="info" size={22} color="onPrimarySoft" />
        <Text v="bodyS" color="onPrimarySoft" style={{ flex: 1 }}>{t('Einladen können alle. Admins legen neue Einladungen an, ändern Regeln und verwalten Runden. Geht der letzte Admin, übernimmt das Mitglied, das am längsten dabei ist.')}</Text>
      </Row>
      <Button icon="plus" label={t('Leute einladen')} onPress={() => router.push('/group/invite')} />
    </Screen>
  );
}
