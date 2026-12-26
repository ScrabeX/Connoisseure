import { useRouter } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useGroup } from '@/demo/store';
import { PlanningSheet } from '@/groups/planning-sheet';
import { inShort } from '@/groups/rules';
import { t } from '@/lib/i18n';

export default function RulesScreen() {
  const router = useRouter();
  const { planning, minimum, tickets, deadline, reminders, weights } = inShort(useGroup().rules);
  const toDeadlines = () => router.push('/group/deadlines');
  return (
    <Screen title={t('Regeln')} gap={20}>
      <Text color="muted">{t('Änderungen gelten sofort. Alle bekommen Bescheid.')}</Text>
      <List>
        <ListRow icon="calendar" title={t('Planung')} value={planning} onPress={() => openOverlay(<PlanningSheet />)} />
        <ListRow icon="people" title={t('Start ab')} value={minimum} onPress={toDeadlines} />
        <ListRow icon="ticket" title={t('Goldene Tickets')} value={t('{tickets} pro Runde', { tickets })} onPress={toDeadlines} />
        <ListRow icon="clock" title={t('Frist')} value={deadline} onPress={toDeadlines} />
        <ListRow icon="bell" title={t('Erinnerungen')} value={reminders} onPress={toDeadlines} />
        <ListRow icon="star" title={t('Gewichtung')} value={weights} onPress={() => router.push('/group/weights')} />
      </List>
    </Screen>
  );
}
